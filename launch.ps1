# Update State Scribe to the latest published release, then start it.
#
# Called by start-windows.bat. Lives in PowerShell rather than batch because it needs
# HTTPS, JSON and zip handling, and because a .bat that replaces itself mid-run
# misbehaves (batch files are read line-by-line as they execute) while PowerShell
# reads a script fully before running it.
#
# Update policy:
#   - Updates come from GitHub *Releases*, never from the main branch. Pushing to main
#     stays free; nothing reaches a curator until `gh release create` runs.
#   - A .git directory means this is a developer clone -> never self-update.
#   - Any update failure is non-fatal. A curator who cannot reach GitHub must still be
#     able to annotate against the mounted image drive.

$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot

$Repo           = "TAHPaul/constable-state-scribe"
$VersionFile    = ".installed-version"
$BackupDir      = ".backup-previous"
$CodeDirs       = @("server", "frontend", "tests")   # replaced wholesale so deletions propagate
$ExcludeFromNew = @("config.toml")                   # never overwrite machine-specific config
$Port           = 8000

function Write-Step($msg) { Write-Host "  $msg" }

# --- Update ------------------------------------------------------------------------

function Get-LatestRelease {
    # GitHub rejects TLS < 1.2; PowerShell 5.1 does not always negotiate it by default.
    try {
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    } catch { }

    Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/releases/latest" `
                      -Headers @{ "User-Agent" = "state-scribe-launcher" } `
                      -TimeoutSec 5
}

function Invoke-SelfUpdate {
    if (Test-Path ".git") {
        Write-Step "Developer clone detected (.git present) - skipping update check."
        return
    }

    $installed = if (Test-Path $VersionFile) { (Get-Content $VersionFile -Raw).Trim() } else { "" }

    try {
        $release = Get-LatestRelease
    } catch {
        # Distinguish "nothing published yet" (404) from a genuine network failure, so the
        # message is honest either way.
        $status = $null
        try { $status = [int]$_.Exception.Response.StatusCode } catch { }
        if ($status -eq 404) {
            Write-Step "No release has been published yet - starting the installed version."
        } else {
            Write-Step "Could not check for updates - starting the installed version."
        }
        return
    }

    $tag = $release.tag_name
    if (-not $tag) {
        Write-Step "No published release found - starting the installed version."
        return
    }
    if ($tag -eq $installed) {
        Write-Step "Up to date ($tag)."
        return
    }

    Write-Step "Updating to $tag (currently $(if ($installed) { $installed } else { 'unknown' }))..."

    $temp = Join-Path ([IO.Path]::GetTempPath()) "state-scribe-update-$([Guid]::NewGuid().ToString('N'))"
    try {
        New-Item -ItemType Directory -Path $temp -Force | Out-Null
        $zip = Join-Path $temp "release.zip"

        # -UseBasicParsing: PowerShell 5.1 otherwise routes through Internet Explorer's
        # parser, which can hang on machines where IE was never configured.
        Invoke-WebRequest -Uri $release.zipball_url -OutFile $zip -UseBasicParsing `
                          -Headers @{ "User-Agent" = "state-scribe-launcher" } `
                          -TimeoutSec 120
        Expand-Archive -LiteralPath $zip -DestinationPath $temp -Force

        # GitHub zipballs wrap everything in one directory named owner-repo-<sha>.
        $root = Get-ChildItem -LiteralPath $temp -Directory | Select-Object -First 1
        if (-not $root) { throw "archive contained no directory" }

        # Sanity-check before touching the install. Catches truncated downloads and
        # HTML error pages that happen to unzip.
        foreach ($required in @("server\main.py", "frontend\index.html")) {
            if (-not (Test-Path (Join-Path $root.FullName $required))) {
                throw "archive is missing $required"
            }
        }

        $oldReqHash = if (Test-Path "requirements.txt") {
            (Get-FileHash "requirements.txt" -Algorithm SHA256).Hash
        } else { "" }

        # Back up before mutating anything, so a failure part-way is recoverable.
        # .venv is excluded: it is large, and release archives never contain it.
        #
        # robocopy rather than Get-ChildItem | Copy-Item -Recurse: the pipeline form
        # merges directories unpredictably when the destination already exists, and
        # robocopy handles exclusions natively. It ships with every supported Windows.
        # Exit codes 0-7 are success; 8 and above are real failures.
        if (Test-Path $BackupDir) { Remove-Item $BackupDir -Recurse -Force }
        New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
        robocopy "." $BackupDir /E /XD ".venv" $BackupDir "__pycache__" `
                 /NFL /NDL /NJH /NJS /NP | Out-Null
        if ($LASTEXITCODE -ge 8) { throw "backup failed (robocopy $LASTEXITCODE)" }

        # Replace code directories wholesale so files deleted upstream disappear here too.
        foreach ($dir in $CodeDirs) {
            if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }
        }
        robocopy $root.FullName "." /E /XF $ExcludeFromNew `
                 /NFL /NDL /NJH /NJS /NP | Out-Null
        if ($LASTEXITCODE -ge 8) { throw "copy of new version failed (robocopy $LASTEXITCODE)" }

        # If the copy left the install broken, put it back rather than leaving a
        # curator with a dead tool.
        foreach ($required in @("server\main.py", "frontend\index.html")) {
            if (-not (Test-Path $required)) {
                Write-Step "Update looked wrong afterwards - restoring previous version."
                robocopy $BackupDir "." /E /NFL /NDL /NJH /NJS /NP | Out-Null
                return
            }
        }

        $newReqHash = if (Test-Path "requirements.txt") {
            (Get-FileHash "requirements.txt" -Algorithm SHA256).Hash
        } else { "" }
        if ($newReqHash -ne $oldReqHash) {
            Write-Step "Dependencies changed - installing..."
            & ".venv\Scripts\pip.exe" install --quiet -r requirements.txt
            if ($LASTEXITCODE -ne 0) {
                Write-Step "WARNING: dependency install failed. If the tool misbehaves, run install-windows.bat."
            }
        }

        Set-Content -LiteralPath $VersionFile -Value $tag -NoNewline
        Write-Step "Updated to $tag."
    } catch {
        Write-Step "Update failed ($($_.Exception.Message))."
        # A throw from the copy steps can land here with the code directories already
        # deleted, so check whether the install is actually intact before launching.
        # Without this, a robocopy failure would leave a curator with a dead tool.
        $broken = @("server\main.py", "frontend\index.html") | Where-Object { -not (Test-Path $_) }
        if ($broken -and (Test-Path "$BackupDir\server\main.py")) {
            Write-Step "Install is incomplete - restoring the previous version."
            robocopy $BackupDir "." /E /NFL /NDL /NJH /NJS /NP | Out-Null
        }
        Write-Step "Starting the installed version."
    } finally {
        if (Test-Path $temp) { Remove-Item $temp -Recurse -Force -ErrorAction SilentlyContinue }
    }
}

# --- Launch ------------------------------------------------------------------------

function Assert-Ready {
    if (-not (Test-Path "config.toml")) {
        Write-Host "ERROR: config.toml not found."
        Write-Host ""
        Write-Host "Copy config.toml.example to config.toml and set image_root to the"
        Write-Host "path of your HIROX images, then try again."
        Read-Host "Press Enter to close"
        exit 1
    }
    if (-not (Test-Path ".venv\Scripts\uvicorn.exe")) {
        Write-Host "ERROR: Virtual environment not found."
        Write-Host ""
        Write-Host "Please run install-windows.bat first."
        Read-Host "Press Enter to close"
        exit 1
    }
}

Write-Host "============================================"
Write-Host "  State Scribe is starting..."
Write-Host ""

Invoke-SelfUpdate
Assert-Ready

Write-Host ""
Write-Host "  Your browser will open automatically."
Write-Host ""
Write-Host "  Keep this window open while you work."
Write-Host "  Close this window to stop the server."
Write-Host "============================================"
Write-Host ""

# Open the browser once the server actually accepts connections. A fixed wait opened
# the browser too early on cold starts (slow venv import, SMB mount check), producing
# an empty tool until a manual refresh.
Start-Job -ScriptBlock {
    param($p)
    for ($i = 0; $i -lt 60; $i++) {
        try {
            Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 "http://127.0.0.1:$p/" | Out-Null
            Start-Process "http://localhost:$p"
            return
        } catch { Start-Sleep 1 }
    }
} -ArgumentList $Port | Out-Null

# Foreground: closing this window stops the server.
& ".venv\Scripts\uvicorn.exe" server.main:app --host 127.0.0.1 --port $Port
