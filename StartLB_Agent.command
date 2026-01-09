#!/bin/bash
# LocalManager - Start Script
# Double-click to start the entire system

# Get the directory where this script is located
cd "$(dirname "$0")"

# Show logo in terminal
echo "╔═══════════════════════════════════════════════════════════╗"
echo "║                                                           ║"
echo "║              🚀 LocalManager - Starting...               ║"
echo "║                                                           ║"
echo "║          Local-First AI Model Orchestration               ║"
echo "║                                                           ║"
echo "╚═══════════════════════════════════════════════════════════╝"
echo ""

# Run the start script
./start.sh

# Keep terminal open to show logs
echo ""
echo "═══════════════════════════════════════════════════════════"
echo "  System is running! Press Ctrl+C to stop."
echo "═══════════════════════════════════════════════════════════"
echo ""

# Wait for user input before closing
read -p "Press Enter to stop and close..."
./stop.sh

