#!/bin/bash
# =================================================================
# AI Photobooth - First-time Setup Script
# Menggantikan deploy.sh untuk setup awal yang lebih interaktif
# Usage: bash scripts/setup.sh
# =================================================================

set -euo pipefail

# ── Warna ─────────────────────────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; NC='\033[0m'

info()  { echo -e "${CYAN}[i]${NC} $1"; }
ok()    { echo -e "${GREEN}[✓]${NC} $1"; }
warn()  { echo -e "${YELLOW}[!]${NC} $1"; }
error() { echo -e "${RED}[✗]${NC} $1"; exit 1; }
ask()   { echo -e "${BOLD}[?]${NC} $1"; }

# ── Banner ────────────────────────────────────────────────────────
echo ""
echo -e "${BOLD}${CYAN}╔═══════════════════════════════════════════╗${NC}"
echo -e "${BOLD}${CYAN}║   AI Photobooth - First-time Setup v1.0  ║${NC}"
echo -e "${BOLD}${CYAN}╚═══════════════════════════════════════════╝${NC}"
echo ""

# ── Step 1: Dependency Check ──────────────────────────────────────
info "Checking dependencies..."

check_cmd() {
  if ! command -v "$1" &>/dev/null; then
    error "$1 tidak ditemukan. Install dulu: $2"
  fi
  ok "$1 found: $($1 --version 2>&1 | head -1)"
}

check_cmd "docker"        "https://docs.docker.com/engine/install/"
check_cmd "docker"        "compose check"
docker compose version &>/dev/null || error "Docker Compose tidak tersedia"
ok "Docker Compose ready"
check_cmd "openssl"       "apt install openssl"
check_cmd "curl"          "apt install curl"

# ── Step 2: Setup .env ────────────────────────────────────────────
echo ""
info "Setting up environment configuration..."

if [ -f ".env" ]; then
  warn ".env sudah ada."
  read -r -p "  Timpa dengan generate ulang? [y/N]: " overwrite
  if [[ "$overwrite" != "y" && "$overwrite" != "Y" ]]; then
    info "Melewati generate .env"
    ENV_EXISTS=true
  else
    ENV_EXISTS=false
  fi
else
  ENV_EXISTS=false
fi

if [ "$ENV_EXISTS" = "false" ]; then
  cp .env.example .env
  ok ".env dibuat dari template"

  # Generate semua secrets otomatis
  N8N_ENC_KEY=$(openssl rand -hex 32)
  N8N_WEBHOOK_SECRET=$(openssl rand -hex 32)
  DASHBOARD_TOKEN=$(openssl rand -hex 32)
  ADMIN_TOKEN=$(openssl rand -hex 24)
  SESSION_SECRET=$(openssl rand -hex 32)
  REDIS_PASSWORD=$(openssl rand -hex 24)
  N8N_PASSWORD="Photobooth$(openssl rand -hex 4)!"

  # Replace placeholder values
  sed -i "s|N8N_ENCRYPTION_KEY=.*|N8N_ENCRYPTION_KEY=$N8N_ENC_KEY|" .env
  sed -i "s|N8N_WEBHOOK_SECRET=.*|N8N_WEBHOOK_SECRET=$N8N_WEBHOOK_SECRET|" .env
  sed -i "s|DASHBOARD_API_TOKEN=.*|DASHBOARD_API_TOKEN=$DASHBOARD_TOKEN|" .env
  sed -i "s|DASHBOARD_ADMIN_TOKEN=.*|DASHBOARD_ADMIN_TOKEN=$ADMIN_TOKEN|" .env
  sed -i "s|SESSION_SECRET=.*|SESSION_SECRET=$SESSION_SECRET|" .env
  sed -i "s|REDIS_PASSWORD=.*|REDIS_PASSWORD=$REDIS_PASSWORD|" .env
  sed -i "s|N8N_PASSWORD=GantiPasswordIni!|N8N_PASSWORD=$N8N_PASSWORD|" .env

  ok "Secrets di-generate otomatis"

  # Simpan secrets ke file terpisah (aman)
  cat > .secrets.generated <<EOF
# Secrets yang di-generate otomatis pada: $(date)
# SIMPAN INI DI TEMPAT AMAN - TIDAK PERLU DI-COMMIT
N8N_PASSWORD=$N8N_PASSWORD
DASHBOARD_API_TOKEN=$DASHBOARD_TOKEN
DASHBOARD_ADMIN_TOKEN=$ADMIN_TOKEN
REDIS_PASSWORD=$REDIS_PASSWORD
EOF
  chmod 600 .secrets.generated
  ok "Secrets tersimpan di .secrets.generated (chmod 600)"
fi

# ── Step 3: Manual Config Prompt ─────────────────────────────────
echo ""
warn "Anda perlu mengisi beberapa nilai secara manual di file .env:"
echo ""
echo -e "  ${BOLD}1. Google Drive Service Account:${NC}"
echo "     GOOGLE_CLIENT_EMAIL     = email service account"
echo "     GOOGLE_PRIVATE_KEY      = private key dari file JSON"
echo "     GOOGLE_DRIVE_INPUT_FOLDER_ID     = ID folder INPUT Drive"
echo "     GOOGLE_DRIVE_PROCESSED_FOLDER_ID = ID folder PROCESSED Drive"
echo ""
echo -e "  ${BOLD}2. Replicate API (untuk AI):${NC}"
echo "     REPLICATE_API_TOKEN = token dari https://replicate.com/account"
echo ""
echo -e "  ${BOLD}3. Telegram (opsional):${NC}"
echo "     TELEGRAM_BOT_TOKEN = token dari @BotFather"
echo "     TELEGRAM_CHAT_ID   = chat ID target"
echo ""

read -r -p "Buka .env di editor sekarang? [Y/n]: " open_env
if [[ "$open_env" != "n" && "$open_env" != "N" ]]; then
  ${EDITOR:-nano} .env
fi

# ── Step 4: Create Required Directories ──────────────────────────
echo ""
info "Creating directories..."
dirs=("captures" "logs" "backups" "docker/ssl")
for dir in "${dirs[@]}"; do
  mkdir -p "$dir"
  ok "Created: $dir/"
done
# Placeholder agar git track folder captures/
touch captures/.gitkeep

# ── Step 5: Copy & Configure Sub-service .env files ──────────────
info "Configuring sub-service environments..."

# Load root .env
set -a; source .env; set +a

# Camera Agent .env
cat > camera-agent/.env <<AGENT_ENV
# Auto-generated dari root .env — jangan edit manual
NODE_ENV=${ENVIRONMENT:-production}
GOOGLE_CLIENT_EMAIL=${GOOGLE_CLIENT_EMAIL}
GOOGLE_PRIVATE_KEY=${GOOGLE_PRIVATE_KEY}
GOOGLE_DRIVE_FOLDER_ID=${GOOGLE_DRIVE_INPUT_FOLDER_ID}
N8N_WEBHOOK_URL=http://n8n:5678/webhook/photobooth-trigger
N8N_WEBHOOK_SECRET=${N8N_WEBHOOK_SECRET}
WATCH_DIR=/app/captures
SUPPORTED_EXTENSIONS=${SUPPORTED_EXTENSIONS:-jpg,jpeg,png}
QUEUE_CONCURRENCY=${QUEUE_CONCURRENCY:-2}
QUEUE_RETRY_ATTEMPTS=${QUEUE_RETRY_ATTEMPTS:-3}
QUEUE_RETRY_DELAY=${QUEUE_RETRY_DELAY:-5000}
FILE_NAMING_PATTERN=${FILE_NAMING_PATTERN:-{event}_{date}_{time}_{uuid}}
DEFAULT_EVENT_NAME=${DEFAULT_EVENT_NAME:-photobooth}
AUTO_RESIZE=${AUTO_RESIZE:-true}
RESIZE_MAX_WIDTH=${RESIZE_MAX_WIDTH:-2048}
JPEG_QUALITY=${JPEG_QUALITY:-90}
ARCHIVE_ORIGINALS=${ARCHIVE_ORIGINALS:-false}
HEALTH_CHECK_PORT=${AGENT_HEALTH_PORT:-3001}
REDIS_HOST=${REDIS_HOST:-redis}
REDIS_PORT=${REDIS_PORT:-6379}
REDIS_PASSWORD=${REDIS_PASSWORD}
LOG_LEVEL=${LOG_LEVEL:-info}
LOG_DIR=/app/logs
AGENT_ENV

chmod 600 camera-agent/.env
ok "camera-agent/.env created"

# Web Dashboard .env
cat > web-dashboard/.env <<DASH_ENV
# Auto-generated dari root .env — jangan edit manual
NODE_ENV=${ENVIRONMENT:-production}
PORT=${DASHBOARD_PORT:-3000}
DB_PATH=/app/data/photobooth.db
DASHBOARD_API_TOKEN=${DASHBOARD_API_TOKEN}
ADMIN_TOKEN=${DASHBOARD_ADMIN_TOKEN}
SESSION_SECRET=${SESSION_SECRET}
CORS_ORIGIN=${DASHBOARD_CORS_ORIGIN:-*}
REDIS_HOST=${REDIS_HOST:-redis}
REDIS_PORT=${REDIS_PORT:-6379}
REDIS_PASSWORD=${REDIS_PASSWORD}
LOG_LEVEL=${LOG_LEVEL:-info}
DASH_ENV

chmod 600 web-dashboard/.env
ok "web-dashboard/.env created"

ok "Sub-service environments configured"

# ── Step 6: Validate .env ─────────────────────────────────────────
echo ""
info "Validating required configuration..."
MISSING=0
for var in GOOGLE_CLIENT_EMAIL GOOGLE_PRIVATE_KEY GOOGLE_DRIVE_INPUT_FOLDER_ID \
           GOOGLE_DRIVE_PROCESSED_FOLDER_ID REPLICATE_API_TOKEN DASHBOARD_API_TOKEN; do
  val=$(grep "^${var}=" .env 2>/dev/null | cut -d= -f2- | tr -d '"' | xargs)
  if [ -z "$val" ] || [[ "$val" == *"your-"* ]] || [[ "$val" == *"xxx"* ]]; then
    warn "⚠️  Belum diisi: $var"
    MISSING=$((MISSING+1))
  else
    ok "$var ✓"
  fi
done

if [ "$MISSING" -gt 0 ]; then
  warn "$MISSING variable belum diisi. Edit .env sebelum menjalankan: make start"
fi

# ── Step 7: Optional Build & Start ───────────────────────────────
echo ""
if [ "$MISSING" -eq 0 ]; then
  read -r -p "Build dan jalankan semua service sekarang? [Y/n]: " start_now
  if [[ "$start_now" != "n" && "$start_now" != "N" ]]; then
    echo ""
    info "Building Docker images (pertama kali bisa 5-10 menit)..."
    docker compose build --parallel
    docker compose up -d
    sleep 15
    echo ""
    bash scripts/status.sh
  fi
fi

# ── Done ─────────────────────────────────────────────────────────
echo ""
echo -e "${BOLD}${GREEN}╔═══════════════════════════════════════════╗${NC}"
echo -e "${BOLD}${GREEN}║           Setup Selesai! ✅                ║${NC}"
echo -e "${BOLD}${GREEN}╚═══════════════════════════════════════════╝${NC}"
echo ""
echo -e "${BOLD}URL Service:${NC}"
HOST=$(hostname -I 2>/dev/null | awk '{print $1}' || echo "localhost")
echo -e "  📊 Dashboard: ${GREEN}http://$HOST:3000${NC}"
echo -e "  ⚙️  n8n:       ${GREEN}http://$HOST:5678${NC}"
echo ""
echo -e "${BOLD}Perintah berguna:${NC}"
echo -e "  make start       — Jalankan semua service"
echo -e "  make status      — Cek status semua service"
echo -e "  make logs        — Lihat log live"
echo -e "  make help        — Semua perintah tersedia"
echo ""
if [ "$MISSING" -gt 0 ]; then
  warn "INGAT: Edit .env dan isi $MISSING variable yang belum terisi!"
fi
echo ""
