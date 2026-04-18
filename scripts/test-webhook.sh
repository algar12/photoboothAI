#!/bin/bash
# =================================================================
# Test Webhook - kirim payload dummy ke n8n untuk testing pipeline
# Usage: bash scripts/test-webhook.sh [event_name]
# =================================================================

set -e

EVENT=${1:-photobooth-test}
WEBHOOK_URL=${N8N_WEBHOOK_URL:-http://localhost:5678/webhook/photobooth-trigger}
SECRET=${N8N_WEBHOOK_SECRET:-}

# Load .env jika ada
[ -f .env ] && source .env

TIMESTAMP=$(date -u +%Y%m%d%H%M%S)
UUID=$(cat /proc/sys/kernel/random/uuid 2>/dev/null | tr -d '-' | head -c 12 || date +%s)
FILE_NAME="${EVENT}_${TIMESTAMP}_${UUID}.jpg"

PAYLOAD=$(cat <<EOF
{
  "event": "photo_ready",
  "fileId": "FAKE_DRIVE_ID_FOR_TESTING_${UUID}",
  "fileName": "${FILE_NAME}",
  "originalName": "test_photo.jpg",
  "directUrl": "https://picsum.photos/800/600",
  "uploadedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "metadata": {
    "size": 245678,
    "extension": "jpg",
    "eventName": "${EVENT}"
  }
}
EOF
)

# Generate HMAC signature jika ada secret
if [ -n "$SECRET" ]; then
  SIGNATURE="sha256=$(echo -n "$PAYLOAD" | openssl dgst -sha256 -hmac "$SECRET" | awk '{print $2}')"
else
  SIGNATURE="unsigned"
fi

echo "🧪 Sending test webhook to: $WEBHOOK_URL"
echo "📦 Payload: $FILE_NAME"
echo ""

HTTP_CODE=$(curl -s -o /tmp/webhook-response.json -w "%{http_code}" \
  -X POST "$WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -H "X-Photobooth-Signature: $SIGNATURE" \
  -H "X-Photobooth-Event: photo_ready" \
  --data "$PAYLOAD" \
  --max-time 10)

echo "Response HTTP: $HTTP_CODE"
echo "Response Body:"
cat /tmp/webhook-response.json 2>/dev/null | python3 -m json.tool 2>/dev/null || cat /tmp/webhook-response.json

if [ "$HTTP_CODE" = "202" ]; then
  echo ""
  echo "✅ Webhook diterima! Cek dashboard di http://localhost:3000"
else
  echo ""
  echo "⚠️  HTTP $HTTP_CODE — cek apakah n8n berjalan dan workflow aktif"
fi
