#!/bin/bash
cd /Users/lukasbormann/Desktop/Prod2026/localManager

echo "=== CLEAN START ==="
./stop.sh
docker rm -f $(docker ps -aq --filter "label=lb.ai.gguf-model=true") 2>/dev/null
./start.sh
sleep 50

echo ""
echo "=== 1. AUTO-START CHECK ==="
docker logs localmanager-backend 2>&1 | grep "MODEL AUTO-STARTED"
docker ps | grep gguf

echo ""
echo "=== 2. SCAN MODELS ==="
curl -s http://localhost:8000/api/gguf-models/scan | python3 -m json.tool | grep -E "filename|status|port" | head -10

echo ""
echo "=== 3. MANUAL LOAD (AUTO-PORT) ==="
curl -s -X POST http://localhost:8000/api/gguf-models/start \
  -H "Content-Type: application/json" \
  -d '{"filename":"qwen2.5-3b-instruct-q4_k_m.gguf"}'
sleep 10

echo ""
echo "=== 4. BACKEND LOGS ==="
docker logs localmanager-backend 2>&1 | grep -E "Auto-assigned port|SUCCESS.*started" | tail -5

echo ""
echo "=== 5. ALL CONTAINERS ==="
docker ps | grep gguf

echo ""
echo "=== 6. TEST CHAT ==="
TOKEN=$(curl -s -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"Admin00000001","password":"admin"}' | grep -o '"access_token":"[^"]*"' | cut -d'"' -f4)

echo "Got token: ${TOKEN:0:20}..."

CHAT_RESPONSE=$(curl -s -X POST http://localhost:8000/api/llm/chat \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"messages":[{"role":"user","content":"Hi"}],"model":"qwen2.5-0.5b-instruct-q4_k_m","stream":false}')

echo "$CHAT_RESPONSE" | head -50

echo ""
echo "=== 7. CHAT LOGS ==="
docker logs localmanager-backend 2>&1 | grep -E "Chat request|response" | tail -10

