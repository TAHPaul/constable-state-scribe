#!/bin/bash
# Tests the self-update logic in launch.sh against a locally served fake GitHub API and
# release zipball. Run from anywhere:  ./tests/test_updater.sh
#
# macOS/Linux only — it exercises launch.sh, not launch.ps1. The Windows launcher has no
# automated coverage; see the Updating section of README.md for what to check by hand.
#
# No production code is modified. The API URL, port and browser-poll length are rewritten
# with sed into a throwaway copy of launch.sh inside a temp install.
set -u

REPO_SRC=$(cd "$(dirname "$0")/.." && pwd)
BASE=$(mktemp -d "${TMPDIR:-/tmp}/scribe-updater-test.XXXXXX")
SERVE="$BASE/serve"
INSTALL="$BASE/install"
TEST_PORT=59998
APP_PORT=59999
FAIL=0

pass() { echo "  PASS: $1"; }
fail() { echo "  FAIL: $1"; FAIL=1; }

cleanup() {
    [ -n "${HTTP_PID:-}" ] && kill "$HTTP_PID" 2>/dev/null
    # Killing the subshell alone can leave the python child alive, which then serves a
    # deleted temp dir and 404s the next run.
    pkill -f "http.server $TEST_PORT" 2>/dev/null
    rm -rf "$BASE"
}
trap cleanup EXIT

# Copy the repo as a release archive would contain it: no .git, no .venv, no local config.
copy_tree() {
    rsync -a --exclude ".git" --exclude ".venv" --exclude "config.toml" \
             --exclude ".planning" --exclude ".claude" --exclude "__pycache__" \
             --exclude ".backup-previous" --exclude ".installed-version" \
             "$REPO_SRC/" "$1/"
}

# Point the launcher at the fake API, and shorten the browser poll from 60s to 2s so the
# suite finishes in seconds rather than minutes. Must be re-applied after every update,
# because the updater legitimately replaces launch.sh with the release version — that
# replacement is correct (the launcher has to be updatable), so the test works around it.
patch_launcher() {
    sed -e "s|https://api.github.com/repos/\$REPO/releases/latest|http://127.0.0.1:$TEST_PORT/latest|" \
        -e "s|^PORT=8000|PORT=$APP_PORT|" \
        -e "s|seq 1 60|seq 1 2|" \
        "$REPO_SRC/launch.sh" > "$INSTALL/launch.sh"
    chmod +x "$INSTALL/launch.sh"
}

echo "=== Setup ==="
mkdir -p "$SERVE"
NEWVER="$BASE/staging/TAHPaul-constable-state-scribe-deadbeef"
mkdir -p "$NEWVER"
copy_tree "$NEWVER"
echo "sentinel-from-new-release" > "$NEWVER/server/SENTINEL.txt"
( cd "$BASE/staging" && zip -qr "$SERVE/release.zip" . )

cat > "$SERVE/latest" <<EOF
{"tag_name": "v9.9.9", "zipball_url": "http://127.0.0.1:$TEST_PORT/release.zip"}
EOF

# `exec` so $! is the python process itself, not a subshell whose child outlives it.
( cd "$SERVE" && exec python3 -m http.server "$TEST_PORT" >/dev/null 2>&1 ) &
HTTP_PID=$!
sleep 2
curl -sf --max-time 3 "http://127.0.0.1:$TEST_PORT/latest" >/dev/null \
    || { echo "ABORT: fake API did not start on port $TEST_PORT"; exit 1; }

mkdir -p "$INSTALL"
copy_tree "$INSTALL"
echo 'image_root = "/curator/specific/path"' > "$INSTALL/config.toml"
echo "v0.0.1" > "$INSTALL/.installed-version"
echo "stale" > "$INSTALL/server/STALE_FILE.txt"   # absent from the release; must be removed

# Stub the venv so the readiness check passes and the "server" exits immediately.
mkdir -p "$INSTALL/.venv/bin"
printf '#!/bin/bash\necho "UVICORN-STUB-STARTED"\n' > "$INSTALL/.venv/bin/uvicorn"
printf '#!/bin/bash\necho "PIP-STUB $*"\n' > "$INSTALL/.venv/bin/pip"
chmod +x "$INSTALL/.venv/bin/uvicorn" "$INSTALL/.venv/bin/pip"
patch_launcher

echo "=== Test 1: a published update is applied ==="
( cd "$INSTALL" && ./launch.sh < /dev/null 2>&1 ) | grep -E "Updating|Updated" | sed 's/^/    /'
[ -f "$INSTALL/server/SENTINEL.txt" ] && pass "new release files copied in" \
                                      || fail "new release files NOT copied"
[ ! -f "$INSTALL/server/STALE_FILE.txt" ] && pass "upstream-deleted file removed" \
                                          || fail "stale file survived the update"
grep -q "/curator/specific/path" "$INSTALL/config.toml" && pass "config.toml preserved" \
                                                        || fail "config.toml was clobbered"
[ "$(cat "$INSTALL/.installed-version")" = "v9.9.9" ] && pass "version marker written" \
    || fail "version marker wrong: $(cat "$INSTALL/.installed-version")"
[ -f "$INSTALL/.backup-previous/server/main.py" ] && pass "backup created" || fail "backup missing"
[ ! -d "$INSTALL/.backup-previous/.venv" ] && pass ".venv excluded from backup" \
                                           || fail ".venv was copied into the backup"
grep -q "state-scribe-launcher" "$INSTALL/launch.sh" && pass "launcher itself was updated" \
                                                     || fail "launcher was not replaced"

echo "=== Test 2: running again is a no-op ==="
patch_launcher
( cd "$INSTALL" && ./launch.sh < /dev/null 2>&1 ) | grep -q "Up to date (v9.9.9)" \
    && pass "reports up to date" || fail "did not report up to date"

echo "=== Test 3: bad downloads must leave the install untouched ==="
echo "known-good" > "$INSTALL/server/GUARD.txt"
run_bad_release() {
    local label="$1" body="$2" tag="$3"
    cat > "$SERVE/latest" <<EOF
{"tag_name": "$tag", "zipball_url": "http://127.0.0.1:$TEST_PORT/$body"}
EOF
    patch_launcher
    ( cd "$INSTALL" && ./launch.sh < /dev/null 2>&1 ) | grep -E "Update failed|Updated to" \
        | sed "s/^/    [$label] /"
    if [ -f "$INSTALL/server/GUARD.txt" ] && [ -f "$INSTALL/server/main.py" ] \
       && [ -f "$INSTALL/frontend/index.html" ] \
       && [ "$(cat "$INSTALL/.installed-version")" = "v9.9.9" ]; then
        pass "$label: install left untouched"
    else
        fail "$label: install was damaged"
    fi
}
# An HTML error page served with a 200 status.
printf '<html><body>504 Gateway Timeout</body></html>' > "$SERVE/notazip.zip"
run_bad_release "non-zip" "notazip.zip" "v9.9.10"
# A valid zip that unpacks but lacks the required files.
mkdir -p "$BASE/bogus/some-repo-1234/docs" && echo hi > "$BASE/bogus/some-repo-1234/docs/r.txt"
( cd "$BASE/bogus" && zip -qr "$SERVE/incomplete.zip" . )
run_bad_release "incomplete-archive" "incomplete.zip" "v9.9.11"

echo "=== Test 4: rollback restores the previous version ==="
( cd "$INSTALL" && ./rollback-mac.sh 2>&1 ) | grep -E "Restoring|restored|ERROR" | sed 's/^/    /'
[ ! -f "$INSTALL/server/SENTINEL.txt" ] && pass "new-release file removed by rollback" \
                                        || fail "rollback merged instead of restoring"
[ -f "$INSTALL/server/main.py" ] && pass "previous version present" || fail "restore incomplete"
[ "$(cat "$INSTALL/.installed-version")" = "v9.9.9" ] \
    && pass "keeps current tag so the bad release is not re-downloaded" \
    || fail "version marker after rollback: $(cat "$INSTALL/.installed-version")"

echo "=== Test 5: API unreachable still launches ==="
kill "$HTTP_PID" 2>/dev/null; HTTP_PID=""
pkill -f "http.server $TEST_PORT" 2>/dev/null
sleep 1
patch_launcher
OUT=$( cd "$INSTALL" && ./launch.sh < /dev/null 2>&1 )
echo "$OUT" | grep -q "Could not check for updates" && pass "reports the check failed" \
                                                    || fail "no failure message"
echo "$OUT" | grep -q "UVICORN-STUB-STARTED" && pass "still starts the server offline" \
                                             || fail "did not start the server when offline"

echo "=== Test 6: a developer clone never self-updates ==="
mkdir -p "$INSTALL/.git"
patch_launcher
( cd "$INSTALL" && ./launch.sh < /dev/null 2>&1 ) | grep -q "Developer clone detected" \
    && pass "skips updating in a git clone" || fail "did not skip in a git clone"

echo ""
[ "$FAIL" -eq 0 ] && echo "ALL TESTS PASSED" || echo "SOME TESTS FAILED"
exit "$FAIL"
