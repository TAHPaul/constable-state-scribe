#!/bin/bash
# Restore the previous version of State Scribe after a bad update.
# Run this if the tool stops working right after it updated itself.
cd "$(dirname "$0")" || exit 1

BACKUP_DIR=".backup-previous"
CODE_DIRS=("server" "frontend" "tests")

for required in "server/main.py" "frontend/index.html"; do
    if [ ! -f "$BACKUP_DIR/$required" ]; then
        echo "No usable previous version is available to restore."
        echo ""
        echo "$BACKUP_DIR is missing or incomplete (no $required). Run"
        echo "./install-mac.sh to reinstall from scratch."
        exit 1
    fi
done

echo "Restoring the previous version..."

# Keep the CURRENT version marker, not the backed-up one. The backup predates the bad
# update, so restoring its marker would make the launcher download the same broken
# release again on the next start. Holding the bad tag makes the launcher consider
# itself up to date until a genuinely newer release is published.
BAD_TAG=""
[ -f ".installed-version" ] && BAD_TAG=$(tr -d '[:space:]' < ".installed-version")

# Remove the code directories before restoring. Plain rsync would only add and overwrite,
# leaving behind any file the bad release introduced — a merge, not a restore. `--delete`
# is not usable here because .venv is deliberately excluded from the backup and would be
# destroyed along with it.
for dir in "${CODE_DIRS[@]}"; do
    [ -d "$dir" ] && rm -rf "$dir"
done

if ! rsync -a "$BACKUP_DIR/" ./; then
    echo "ERROR: restore failed. Run ./install-mac.sh to reinstall."
    exit 1
fi

[ -n "$BAD_TAG" ] && printf '%s' "$BAD_TAG" > ".installed-version"

chmod +x start-mac.sh launch.sh rollback-mac.sh 2>/dev/null

echo ""
echo "Previous version restored. Start the app as usual."
echo "It will update again once a newer version is published."
