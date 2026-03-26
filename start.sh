#!/bin/bash
# ═══════════════════════════════════════════════
#  TailorWala — One-Command Startup Script
#  Usage: bash start.sh
# ═══════════════════════════════════════════════

echo ""
echo "🧵  TailorWala v3.0 — Starting up..."
echo ""

# Check Node.js
if ! command -v node &> /dev/null; then
  echo "❌  Node.js not found. Install from https://nodejs.org"
  exit 1
fi

# Install dependencies if needed
if [ ! -d "node_modules" ]; then
  echo "📦  Installing dependencies..."
  npm install
fi

# Copy .env if not exists
if [ ! -f ".env" ]; then
  if [ -f ".env.example" ]; then
    cp .env.example .env
    echo "📝  Created .env from .env.example"
    echo "    Add your GEMINI_API_KEY to .env for AI suggestions"
  fi
fi

echo ""
echo "╔═══════════════════════════════════════════╗"
echo "║  Starting TailorWala server...            ║"
echo "║                                           ║"
echo "║  🌐 App:       http://localhost:3000      ║"
echo "║  📊 Dashboard: http://localhost:3000      ║"
echo "║              /tailor-dashboard.html       ║"
echo "║                                           ║"
echo "║  Firebase runs as LOCAL EMULATOR          ║"
echo "║  No config needed — works immediately!    ║"
echo "╚═══════════════════════════════════════════╝"
echo ""

node server.js
