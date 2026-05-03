#!/bin/bash
echo ""
echo "🚀 Starting Rota — Shift Management System"
echo "─────────────────────────────────────────"
echo ""

# Check Node is installed
if ! command -v node &> /dev/null; then
  echo "❌ Node.js not found. Install from https://nodejs.org (LTS version)"
  exit 1
fi

# Install server deps
echo "📦 Installing server dependencies..."
cd "$(dirname "$0")/server" && npm install --silent
echo "✓ Server dependencies ready"

# Install client deps
echo "📦 Installing client dependencies..."
cd "$(dirname "$0")/client" && npm install --silent
echo "✓ Client dependencies ready"
echo ""
echo "─────────────────────────────────────────"
echo "  Backend  →  http://localhost:3001"
echo "  Frontend →  http://localhost:5173"
echo "─────────────────────────────────────────"
echo ""

# Start both
cd "$(dirname "$0")/server" && node index.js &
SERVER_PID=$!

cd "$(dirname "$0")/client" && npm run dev &
CLIENT_PID=$!

# On Ctrl+C, kill both
trap "echo ''; echo 'Shutting down...'; kill $SERVER_PID $CLIENT_PID 2>/dev/null; exit" INT
wait
