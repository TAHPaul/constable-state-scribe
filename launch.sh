#!/bin/bash
# Update State Scribe to the latest published release, then start it.
#
# Called by start-mac.sh. See launch.ps1 for the Windows equivalent.
#
# Update policy:
#   - Updates come from GitHub *Releases*, never from the main branch. Pushing to main
#     stays free; nothing reaches a curator until `gh release create` runs.
#   - A .git directory means this is a developer clone -> never self-update.
#   - Any update failure is non-fatal. A curator who cannot reach GitHub must still be
#     able to annotate against the mounted image drive.
#
# Deliberately no `set -e`: an update failure must fall through to launching the
# installed version, not abort the script.

cd "$(dirname "$0")" || exit 1

REPO="TAHPaul/constable-state-scribe"
VERSION_FILE=".installed-version"
BACKUP_DIR=".backup-previous"
CODE_DIRS=("server" "frontend" "tests")   # replaced wholesale so deletions propagate
PORT=8000

step() { echo "  $1"; }

req_hash() {
    if [ -f "requirements.txt" ]; then
        shasum -a 256 requirements.txt | awk '{print $1}'
    fi
}

# Restore from backup. Clears the code directories first so a partially-copied update
# cannot leave stray files behind — rsync without --delete merges rather than restores,
# and --delete is unusable here because .venv is deliberately absent from the backup.
restore_backup() {
    local dir
    for dir in "${CODE_DIRS[@]}"; do
        [ -d "$dir" ] && rm -rf "$dir"
    done
    rsync -a "$BACKUP_DIR/" ./
}

self_update() {
    if [ -d ".git" ]; then
        step "Developer clone detected (.git present) — skipping update check."
        return
    fi

    local installed=""
    [ -f "$VERSION_FILE" ] && installed=$(tr -d '[:space:]' < "$VERSION_FILE")

    # Capture the status code alongside the body so "nothing published yet" (404) can be
    # reported honestly rather than as a network failure.
    local response http_code api_json
    response=$(curl -s --max-time 5 -w '\n%{http_code}' \
               -H "User-Agent: state-scribe-launcher" \
               "https://api.github.com/repos/$REPO/releases/latest" 2>/dev/null)
    http_code=$(printf '%s' "$response" | tail -1)
    api_json=$(printf '%s' "$response" | sed '$d')

    if [ "$http_code" = "404" ]; then
        step "No release has been published yet — starting the installed version."
        return
    fi
    if [ "$http_code" != "200" ]; then
        step "Could not check for updates — starting the installed version."
        return
    fi

    # python3 is already a documented prerequisite, so this needs no extra dependency
    # (and avoids requiring jq).
    local tag zipball
    tag=$(printf '%s' "$api_json" | python3 -c \
        "import json,sys; print(json.load(sys.stdin).get('tag_name',''))" 2>/dev/null)
    zipball=$(printf '%s' "$api_json" | python3 -c \
        "import json,sys; print(json.load(sys.stdin).get('zipball_url',''))" 2>/dev/null)

    if [ -z "$tag" ] || [ -z "$zipball" ]; then
        step "No published release found — starting the installed version."
        return
    fi
    if [ "$tag" = "$installed" ]; then
        step "Up to date ($tag)."
        return
    fi

    step "Updating to $tag (currently ${installed:-unknown})..."

    local temp
    temp=$(mktemp -d "${TMPDIR:-/tmp}/state-scribe-update.XXXXXX") || {
        step "Update failed (could not create temp dir) — starting the installed version."
        return
    }
    # shellcheck disable=SC2064
    trap "rm -rf '$temp'" RETURN

    if ! curl -sSfL --max-time 120 -H "User-Agent: state-scribe-launcher" \
              -o "$temp/release.zip" "$zipball"; then
        step "Update failed (download error) — starting the installed version."
        return
    fi
    if ! unzip -q "$temp/release.zip" -d "$temp/extracted"; then
        step "Update failed (could not unpack) — starting the installed version."
        return
    fi

    # GitHub zipballs wrap everything in one directory named owner-repo-<sha>.
    local root
    root=$(find "$temp/extracted" -mindepth 1 -maxdepth 1 -type d | head -1)
    if [ -z "$root" ]; then
        step "Update failed (archive contained no directory) — starting the installed version."
        return
    fi

    # Sanity-check before touching the install. Catches truncated downloads and HTML
    # error pages that happen to unzip.
    for required in "server/main.py" "frontend/index.html"; do
        if [ ! -f "$root/$required" ]; then
            step "Update failed (archive is missing $required) — starting the installed version."
            return
        fi
    done

    local old_req new_req
    old_req=$(req_hash)

    # Back up before mutating anything, so a failure part-way is recoverable.
    # .venv is excluded: it is large, and release archives never contain it.
    rm -rf "$BACKUP_DIR"
    mkdir -p "$BACKUP_DIR"
    rsync -a --exclude "$BACKUP_DIR" --exclude ".venv" --exclude "__pycache__" \
          ./ "$BACKUP_DIR/"

    # Replace code directories wholesale so files deleted upstream disappear here too.
    for dir in "${CODE_DIRS[@]}"; do
        [ -d "$dir" ] && rm -rf "$dir"
    done
    rsync -a --exclude "config.toml" "$root/" ./

    # If the copy left the install broken, put it back rather than leaving a curator
    # with a dead tool.
    for required in "server/main.py" "frontend/index.html"; do
        if [ ! -f "$required" ]; then
            step "Update looked wrong afterwards — restoring previous version."
            restore_backup
            return
        fi
    done

    new_req=$(req_hash)
    if [ "$new_req" != "$old_req" ]; then
        step "Dependencies changed — installing..."
        if ! .venv/bin/pip install --quiet -r requirements.txt; then
            step "WARNING: dependency install failed. If the tool misbehaves, run ./install-mac.sh."
        fi
    fi

    chmod +x start-mac.sh launch.sh rollback-mac.sh 2>/dev/null
    printf '%s' "$tag" > "$VERSION_FILE"
    step "Updated to $tag."
}

assert_ready() {
    if [ ! -f "config.toml" ]; then
        echo "ERROR: config.toml not found."
        echo ""
        echo "Copy config.toml.example to config.toml and set image_root to the"
        echo "path of your HIROX images, then try again."
        read -r -p "Press Enter to close..."
        exit 1
    fi
    if [ ! -f ".venv/bin/uvicorn" ]; then
        echo "ERROR: Virtual environment not found."
        echo ""
        echo "Please run ./install-mac.sh first."
        read -r -p "Press Enter to close..."
        exit 1
    fi
}

echo "============================================"
echo "  State Scribe is starting..."
echo ""

self_update
assert_ready

echo ""
echo "  Your browser will open automatically."
echo ""
echo "  Keep this window open while you work."
echo "  Close this window to stop the server."
echo "============================================"
echo ""

# Open the browser once the server actually accepts connections. A fixed sleep opened
# the browser too early on cold starts (slow venv import, SMB mount check), producing
# an empty tool until a manual refresh.
(
    for _ in $(seq 1 60); do
        if curl -s -o /dev/null --max-time 2 "http://127.0.0.1:$PORT/"; then
            open "http://localhost:$PORT"
            exit 0
        fi
        sleep 1
    done
    echo "Server did not respond after 60s — open http://localhost:$PORT manually once it is ready."
) &

# Foreground: closing this window stops the server.
.venv/bin/uvicorn server.main:app --host 127.0.0.1 --port "$PORT"
