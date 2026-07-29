#!/bin/bash
# Launch State Scribe. Double-click this (or run from Terminal) to start the app.
#
# Deliberately a thin stub: all real work lives in launch.sh, which updates the tool to
# the latest published release and then starts the server. `exec` replaces this process,
# so this file being rewritten by an update cannot affect the running session.
cd "$(dirname "$0")" || exit 1
exec ./launch.sh
