#!/bin/bash
cd "$(dirname "$0")"

# Kill any existing instance on port 3002
lsof -ti:3002 | xargs kill -9 2>/dev/null
sleep 1

# Start FundFlow v2.0.0
echo "Starting FundFlow v2.0.0..."
NODE_ENV=development node server.js
