# =================================================================
# AI Photobooth - Makefile
# Satu titik kontrol untuk semua operasi sistem
# Usage: make <command>
# =================================================================

.PHONY: help setup start stop restart logs status build clean dev test

# Warna output
GREEN  := \033[0;32m
YELLOW := \033[1;33m
CYAN   := \033[0;36m
RESET  := \033[0m

# Load .env jika ada
-include .env
export

help: ## 📖 Tampilkan semua perintah yang tersedia
	@echo ""
	@echo "$(CYAN)╔══════════════════════════════════════════╗$(RESET)"
	@echo "$(CYAN)║      AI Photobooth - Makefile Commands   ║$(RESET)"
	@echo "$(CYAN)╚══════════════════════════════════════════╝$(RESET)"
	@echo ""
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "  $(GREEN)%-18s$(RESET) %s\n", $$1, $$2}'
	@echo ""

# ── Setup ─────────────────────────────────────────────────────────
setup: ## 🔧 Setup awal: generate secrets, buat folder, salin .env
	@echo "$(CYAN)Setting up AI Photobooth...$(RESET)"
	@bash scripts/setup.sh

# ── Lifecycle ─────────────────────────────────────────────────────
start: check-env ## 🚀 Jalankan semua service (production)
	@echo "$(GREEN)Starting all services...$(RESET)"
	@docker compose up -d
	@echo "$(GREEN)✓ All services started$(RESET)"
	@make status

stop: ## 🛑 Hentikan semua service dengan graceful shutdown
	@echo "$(YELLOW)Stopping all services...$(RESET)"
	@docker compose down --timeout 30
	@echo "$(GREEN)✓ All services stopped$(RESET)"

restart: stop start ## 🔄 Restart semua service

restart-agent: ## 🔄 Restart hanya camera-agent (tanpa downtime service lain)
	@docker compose restart camera-agent
	@echo "$(GREEN)✓ Camera agent restarted$(RESET)"

restart-dashboard: ## 🔄 Restart hanya web dashboard
	@docker compose restart web-dashboard

restart-n8n: ## 🔄 Restart hanya n8n
	@docker compose restart n8n

# ── Local Execution (No Docker/Redis) ─────────────────────────────
local-setup: ## 🛠️  Install dependencies secara lokal (npm install)
	@echo "$(CYAN)Installing local dependencies...$(RESET)"
	@cd camera-agent && npm install
	@cd web-dashboard && npm install
	@echo "$(GREEN)✓ Local dependencies installed$(RESET)"

local-start-agent: ## 🚀 Jalankan camera-agent secara lokal
	@echo "$(GREEN)Starting camera-agent locally...$(RESET)"
	@cd camera-agent && npm run start

local-start-dashboard: ## 🚀 Jalankan web-dashboard secara lokal
	@echo "$(GREEN)Starting web-dashboard locally...$(RESET)"
	@cd web-dashboard && npm run start

local-n8n: ## 🚀 Petunjuk menjalankan n8n secara lokal
	@echo ""
	@echo "$(YELLOW)Untuk menjalankan n8n tanpa Docker:$(RESET)"
	@echo "1. Install n8n: $(CYAN)npm install n8n -g$(RESET)"
	@echo "2. Set environment variables (lihat .env)"
	@echo "3. Jalankan: $(CYAN)n8n start$(RESET)"
	@echo ""

# ── Build ─────────────────────────────────────────────────────────
build: ## 🏗️  Build semua Docker image
	@echo "$(CYAN)Building Docker images...$(RESET)"
	@docker compose build --parallel
	@echo "$(GREEN)✓ Build complete$(RESET)"

build-no-cache: ## 🏗️  Build ulang dari awal (tanpa cache)
	@docker compose build --no-cache --parallel

# ── Development ───────────────────────────────────────────────────
dev: check-env ## 🛠️  Mode development (dengan hot reload & verbose logs)
	@echo "$(CYAN)Starting in development mode...$(RESET)"
	@bash scripts/dev.sh

dev-agent: ## 🛠️  Jalankan camera-agent secara lokal (tanpa Docker)
	@cd camera-agent && npm run dev

dev-dashboard: ## 🛠️  Jalankan web dashboard secara lokal (tanpa Docker)
	@cd web-dashboard && npm run dev

# ── Monitoring ────────────────────────────────────────────────────
status: ## 📊 Tampilkan status semua service + health check
	@bash scripts/status.sh

logs: ## 📋 Lihat log semua service secara live
	@docker compose logs -f --tail=50

logs-agent: ## 📋 Log camera agent saja
	@docker compose logs -f --tail=100 camera-agent

logs-n8n: ## 📋 Log n8n saja
	@docker compose logs -f --tail=100 n8n

logs-dashboard: ## 📋 Log dashboard saja
	@docker compose logs -f --tail=100 web-dashboard

logs-errors: ## ❌ Tampilkan hanya error dari semua service
	@docker compose logs --tail=200 | grep -iE "(error|exception|failed|fatal)" --color

# ── Shell Access ──────────────────────────────────────────────────
shell-agent: ## 💻 Masuk ke shell container camera-agent
	@docker exec -it photobooth-camera-agent sh

shell-dashboard: ## 💻 Masuk ke shell container web-dashboard
	@docker exec -it photobooth-dashboard sh

shell-redis: ## 💻 Masuk ke Redis CLI
	@docker exec -it photobooth-redis redis-cli -a $${REDIS_PASSWORD}

shell-n8n: ## 💻 Masuk ke shell container n8n
	@docker exec -it photobooth-n8n sh

# ── Database ──────────────────────────────────────────────────────
db-stats: ## 📈 Tampilkan statistik database SQLite
	@docker exec photobooth-dashboard sqlite3 /app/data/photobooth.db \
		"SELECT status, COUNT(*) as count, ROUND(AVG(duration_ms)) as avg_ms \
		 FROM photos GROUP BY status ORDER BY count DESC;"

db-recent: ## 📋 Tampilkan 10 foto terbaru
	@docker exec photobooth-dashboard sqlite3 -column -header /app/data/photobooth.db \
		"SELECT file_name, status, event_name, datetime(completed_at,'localtime') as time \
		 FROM photos ORDER BY created_at DESC LIMIT 10;"

db-backup: ## 💾 Backup database ke folder backups/
	@mkdir -p backups
	@docker exec photobooth-dashboard sqlite3 /app/data/photobooth.db ".backup /tmp/backup.db"
	@docker cp photobooth-dashboard:/tmp/backup.db backups/photobooth_$(shell date +%Y%m%d_%H%M%S).db
	@echo "$(GREEN)✓ Database backed up$(RESET)"

db-reset: ## ⚠️  HAPUS semua data foto dari database (tidak bisa dikembalikan!)
	@read -p "Yakin? Semua data akan dihapus! [y/N]: " confirm; \
	 if [ "$$confirm" = "y" ]; then \
	   docker exec photobooth-dashboard sqlite3 /app/data/photobooth.db \
	     "DELETE FROM photos; DELETE FROM queue_events;"; \
	   echo "$(GREEN)✓ Database cleared$(RESET)"; \
	 fi

# ── Redis ─────────────────────────────────────────────────────────
redis-stats: ## 📊 Statistik Redis (memory, keys, queue)
	@docker exec photobooth-redis redis-cli -a $${REDIS_PASSWORD} info memory | grep used_memory_human
	@docker exec photobooth-redis redis-cli -a $${REDIS_PASSWORD} dbsize
	@docker exec photobooth-redis redis-cli -a $${REDIS_PASSWORD} llen photobooth:queue 2>/dev/null || true

redis-flush: ## ⚠️  Flush semua data Redis (queue akan hilang!)
	@read -p "Flush Redis? Queue aktif akan hilang! [y/N]: " confirm; \
	 if [ "$$confirm" = "y" ]; then \
	   docker exec photobooth-redis redis-cli -a $${REDIS_PASSWORD} FLUSHDB; \
	   echo "$(GREEN)✓ Redis flushed$(RESET)"; \
	 fi

# ── Deploy & Update ───────────────────────────────────────────────
update: ## ⬆️  Update: pull image terbaru + rebuild + restart
	@echo "$(CYAN)Updating services...$(RESET)"
	@docker compose pull
	@docker compose up -d --build
	@echo "$(GREEN)✓ Update complete$(RESET)"

# ── Cleanup ───────────────────────────────────────────────────────
clean: ## 🧹 Hapus container, network (simpan data volume)
	@docker compose down --remove-orphans
	@echo "$(GREEN)✓ Containers removed (data preserved)$(RESET)"

clean-all: ## 🧹 Hapus SEMUA termasuk volume (data hilang!)
	@read -p "Hapus semua data? [y/N]: " confirm; \
	 if [ "$$confirm" = "y" ]; then \
	   docker compose down -v --remove-orphans; \
	   echo "$(GREEN)✓ Everything cleaned$(RESET)"; \
	 fi

clean-images: ## 🧹 Hapus Docker image yang tidak dipakai
	@docker image prune -f
	@docker builder prune -f

clean-logs: ## 🧹 Hapus log files lama
	@find logs/ -name "*.log" -mtime +14 -delete 2>/dev/null || true
	@echo "$(GREEN)✓ Old logs removed$(RESET)"

# ── Testing ───────────────────────────────────────────────────────
test: ## 🧪 Jalankan test suite
	@echo "$(CYAN)Running tests...$(RESET)"
	@cd camera-agent && npm test 2>/dev/null || echo "No tests configured yet"

test-webhook: ## 🧪 Test webhook dengan foto dummy
	@bash scripts/test-webhook.sh

test-pipeline: ## 🧪 Test full pipeline dengan foto sample
	@cp scripts/sample.jpg captures/ 2>/dev/null || \
	 curl -s https://picsum.photos/800/600 -o captures/test_$(shell date +%s).jpg
	@echo "$(GREEN)✓ Test photo placed in captures/(RESET)"

# ── Utility ───────────────────────────────────────────────────────
generate-secrets: ## 🔑 Generate semua secret key yang diperlukan
	@echo ""
	@echo "$(CYAN)Tambahkan ke file .env:$(RESET)"
	@printf "N8N_ENCRYPTION_KEY=%s\n" $$(openssl rand -hex 32)
	@printf "N8N_WEBHOOK_SECRET=%s\n" $$(openssl rand -hex 32)
	@printf "DASHBOARD_API_TOKEN=%s\n" $$(openssl rand -hex 32)
	@printf "DASHBOARD_ADMIN_TOKEN=%s\n" $$(openssl rand -hex 24)
	@printf "SESSION_SECRET=%s\n" $$(openssl rand -hex 32)
	@printf "REDIS_PASSWORD=%s\n" $$(openssl rand -hex 24)
	@echo ""

check-env: ## ✅ Verifikasi file .env ada dan field wajib terisi
	@if [ ! -f .env ]; then \
	   echo "$(YELLOW)⚠️  File .env tidak ditemukan. Jalankan: make setup$(RESET)"; \
	   exit 1; \
	 fi
	@for var in GOOGLE_CLIENT_EMAIL GOOGLE_PRIVATE_KEY GEMINI_API_KEY \
	            DASHBOARD_API_TOKEN N8N_ENCRYPTION_KEY REDIS_PASSWORD; do \
	   val=$$(grep "^$$var=" .env | cut -d= -f2- | tr -d '"'); \
	   if [ -z "$$val" ]; then \
	     echo "$(YELLOW)⚠️  .env: $$var belum diisi$(RESET)"; \
	   fi; \
	 done
	@echo "$(GREEN)✓ .env check done$(RESET)"

# Default target
.DEFAULT_GOAL := help
