#!/bin/bash
# =================================================================
# Development Mode Startup
# Fitur: verbose logs, hot reload, port forwarding langsung
# =================================================================

set -e

GREEN='\033[0;32m'; CYAN='\033[0;36m'; NC='\033[0m'

echo -e "${CYAN}Starting in DEVELOPMENT mode...${NC}"

[ ! -f .env ] && echo "Run 'make setup' first" && exit 1

# Override production settings untuk development
export ENVIRONMENT=development
export LOG_LEVEL=debug

# Jalankan dengan override
docker compose \
  -f docker-compose.yml \
  -f docker-compose.dev.yml \
  up --build

