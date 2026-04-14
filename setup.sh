#!/usr/bin/env bash
# ShardLoop — macOS Dev Environment Bootstrap
# Usage: bash setup.sh
set -euo pipefail

# ── Helpers ──────────────────────────────────────────────────
info()  { printf "\033[1;35m▸\033[0m %s\n" "$*"; }
ok()    { printf "\033[1;32m✓\033[0m %s\n" "$*"; }
warn()  { printf "\033[1;33m⚠\033[0m %s\n" "$*"; }
fail()  { printf "\033[1;31m✗\033[0m %s\n" "$*"; exit 1; }

# ── Preflight ────────────────────────────────────────────────
[[ "$(uname)" == "Darwin" ]] || fail "This script targets macOS. For Linux, adapt the Homebrew/mise install steps."

# ── 1. Homebrew ──────────────────────────────────────────────
if command -v brew &>/dev/null; then
  ok "Homebrew found"
else
  info "Installing Homebrew..."
  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  eval "$(/opt/homebrew/bin/brew shellenv)"
  ok "Homebrew installed"
fi

# ── 2. mise ──────────────────────────────────────────────────
if command -v mise &>/dev/null; then
  ok "mise found ($(mise --version | head -1))"
else
  info "Installing mise via Homebrew..."
  brew install mise
  ok "mise installed"
  warn "Add mise to your shell profile if you haven't already:"
  echo '  eval "$(mise activate zsh)"   # for ~/.zshrc'
fi

# ── 3. Project tools (bun + ollama) ──────────────────────────
info "Installing project tools via mise..."
mise install
ok "bun $(mise exec -- bun --version) installed"
ok "ollama installed"

# ── 4. Trust the project config ──────────────────────────────
info "Trusting project .mise.toml..."
mise trust 2>/dev/null || true
ok "Project config trusted"

# ── 5. Pull default Ollama model ─────────────────────────────
MODEL="${SHARDLOOP_MODEL:-dolphin-mistral}"

# Ollama needs to be running to pull models
if ! curl -sf http://localhost:11434/api/tags &>/dev/null; then
  info "Starting Ollama server in the background..."
  mise exec -- ollama serve &>/dev/null &
  OLLAMA_PID=$!
  sleep 2
  STARTED_OLLAMA=true
else
  STARTED_OLLAMA=false
fi

if mise exec -- ollama list 2>/dev/null | grep -q "$MODEL"; then
  ok "Model '$MODEL' already pulled"
else
  info "Pulling model '$MODEL' (this may take a while on first run)..."
  mise exec -- ollama pull "$MODEL"
  ok "Model '$MODEL' ready"
fi

if [[ "$STARTED_OLLAMA" == "true" ]]; then
  kill "$OLLAMA_PID" 2>/dev/null || true
fi

# ── Done ─────────────────────────────────────────────────────
echo ""
echo "  ╔══════════════════════════════════════════════╗"
echo "  ║  🔮 ShardLoop dev environment ready!         ║"
echo "  ╠══════════════════════════════════════════════╣"
echo "  ║                                              ║"
echo "  ║  Quick start:                                ║"
echo "  ║    mise run dev          # start server      ║"
echo "  ║    mise run build        # compile binary    ║"
echo "  ║    mise run health       # check status      ║"
echo "  ║    mise run ollama:serve # start Ollama      ║"
echo "  ║                                              ║"
echo "  ╚══════════════════════════════════════════════╝"
echo ""
