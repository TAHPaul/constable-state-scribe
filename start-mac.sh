#!/bin/bash
# Launch State Scribe. Double-click this (or run from Terminal) to start the app.
cd "$(dirname "$0")"

# Check prerequisites
if [ ! -f "config.toml" ]; then
    echo "ERROR: config.toml not found."
    echo ""
    echo "Copy config.toml.example to config.toml and set image_root to the"
    echo "path of your HIROX images, then try again."
    read -p "Press Enter to close..."
    exit 1
fi

if [ ! -f ".venv/bin/uvicorn" ]; then
    echo "ERROR: Virtual environment not found."
    echo ""
    echo "Please run ./install-mac.sh first."
    read -p "Press Enter to close..."
    exit 1
fi

echo "============================================"
echo "  State Scribe is starting..."
echo "  Your browser will open automatically."
echo ""
echo "  Keep this window open while you work."
echo "  Close this window to stop the server."
echo "============================================"
echo ""

# Open browser after the server has had time to start
(sleep 3 && open http://localhost:8000) &

# Run server in foreground (closing this window stops it)
.venv/bin/uvicorn server.main:app --host 127.0.0.1 --port 8000
