#!/bin/bash
# One-time setup. Run this once on each Mac before using State Scribe.
set -e
cd "$(dirname "$0")"

echo "============================================"
echo "  State Scribe — Mac Installation"
echo "============================================"
echo ""

# Check Python 3
if ! command -v python3 &>/dev/null; then
    echo "ERROR: python3 not found."
    echo ""
    echo "Please install Python 3.11 or later from:"
    echo "  https://www.python.org/downloads/"
    echo ""
    echo "After installing Python, run this script again."
    exit 1
fi

PY_VER=$(python3 -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')")
echo "Python $PY_VER found."

# Create virtual environment (skip if already present)
if [ ! -f ".venv/bin/python" ]; then
    echo "Creating virtual environment..."
    python3 -m venv .venv
else
    echo "Virtual environment already exists — skipping."
fi

# Install / upgrade dependencies
echo "Installing dependencies (requires internet)..."
.venv/bin/pip install --quiet --upgrade pip
.venv/bin/pip install --quiet -r requirements.txt

# Remind user to set up config.toml
if [ ! -f "config.toml" ]; then
    echo ""
    echo "--------------------------------------------"
    echo "  ACTION REQUIRED: create config.toml"
    echo "--------------------------------------------"
    echo "  Copy config.toml.example to config.toml"
    echo "  and set image_root to the path of your"
    echo "  HIROX images before starting the app."
    echo ""
fi

# Make the launcher scripts executable
chmod +x start-mac.sh launch.sh rollback-mac.sh

echo ""
echo "============================================"
echo "  Installation complete."
echo "  Run ./start-mac.sh to launch State Scribe."
echo ""
echo "  From now on the app updates itself when"
echo "  you start it — no need to reinstall."
echo "============================================"
