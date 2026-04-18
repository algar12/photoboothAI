#!/bin/bash
# =============================================================================
# AI Photobooth - System Status / Health Check Script
# Usage: bash scripts/status.sh
# =============================================================================

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
BLUE='\033[0;34m'; CYAN='\033[0;36m'; BOLD='\033[1m'; NC='\033[0m'

OK()   { echo -e "  ${GREEN}●${NC} $1"; }
FAIL() { echo -e "  ${RED}●${NC} $1"; }
WARN() { echo -e "  ${YELLOW}●${NC} $1"; }
HEAD() { echo -e "\n${BOLD}${CYAN}── $1 ────────────────────────${NC}"; }

echo ""
echo -e "${BOLD}AI Photobooth System Status${NC} — $(date '+%Y-%m-%d %H:%M:%S')"
echo -e "────────────────────────────────────────────"

HEAD "Docker Services"
docker compose ps --format "table {{.Service}}\t{{.Status}}\t{{.Ports}}" 2>/dev/null || echo "  docker compose not available"

HEAD "Health Endpoints"
check_http() {
  local name=$1
  local url=$2
  local result
  local http_code
  http_code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 "$url" 2>/dev/null)
  if [ "$http_code" = "200" ]; then
    OK "$name ($url) — HTTP $http_code"
  else
    FAIL "$name ($url) — HTTP ${http_code:-timeout}"
  fi
}

check_http "Web Dashboard" "http://localhost:3000/health"
check_http "AI Processor"  "http://localhost:8000/health"
check_http "n8n"           "http://localhost:5678/healthz"

HEAD "Queue & Metrics"
DASH_HEALTH=$(curl -s --max-time 5 http://localhost:3000/api/stats 2>/dev/null)
if [ -n "$DASH_HEALTH" ]; then
  echo "$DASH_HEALTH" | python3 -c "
import json,sys
d=json.load(sys.stdin)
print(f'  Total:      {d.get(\"total\",0)} photos')
print(f'  Completed:  {d.get(\"completed\",0)}')
print(f'  Failed:     {d.get(\"failed\",0)}')
print(f'  Success:    {d.get(\"successRate\",100)}%')
print(f'  Avg time:   {d.get(\"avgProcessingMs\",0)} ms')
print(f'  Last hour:  {d.get(\"photosLastHour\",0)} photos')
print(f'  WS clients: {d.get(\"activeClients\",0)}')
" 2>/dev/null || echo "$DASH_HEALTH"
else
  WARN "Dashboard not responding"
fi

HEAD "Camera Agent Health"
AGENT_HEALTH=$(curl -s --max-time 5 http://localhost:3001/health 2>/dev/null)
if [ -n "$AGENT_HEALTH" ]; then
  echo "$AGENT_HEALTH" | python3 -c "
import json,sys
d=json.load(sys.stdin)
print(f'  Status:    {d.get(\"status\",\"unknown\")}')
q=d.get('queue',{})
print(f'  Queue:     {q.get(\"pending\",0)} pending / {q.get(\"running\",0)} running')
print(f'  Watch dir: {d.get(\"watching\",\"unknown\")}')
m=d.get('metrics',{}).get('counters',{})
print(f'  Processed: {m.get(\"photos_processed\",0)} photos')
print(f'  Failed:    {m.get(\"photos_failed\",0)} photos')
" 2>/dev/null
else
  WARN "Camera agent not responding (port 3001)"
fi

HEAD "System Resources"
echo "  CPU: $(top -bn1 | grep 'Cpu(s)' | awk '{print $2}')% used"
echo "  RAM: $(free -h | awk '/^Mem/{print $3 "/" $2}')"
echo "  Disk: $(df -h / | awk 'NR==2{print $3 "/" $2 " (" $5 " used)"}')"

HEAD "Recent Logs (last 10 lines)"
echo ""
docker compose logs --tail=10 2>/dev/null | head -40

echo ""
echo -e "${BOLD}Dashboard:${NC} http://localhost:3000"
echo ""
