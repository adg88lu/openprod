#!/bin/bash
cd /Users/lukasbormann/Desktop/Prod2026/localManager
./stop.sh
docker rm -f $(docker ps -aq --filter "label=lb.ai.gguf-model=true") 2>/dev/null
./start.sh
sleep 45
echo "=== CONTAINERS ==="
docker ps | grep gguf
echo ""
echo "=== AUTO-START ==="
docker logs localmanager-backend 2>&1 | grep "MODEL AUTO-STARTED"
echo ""
echo "=== TEST CHAT ==="
TOKEN=$(curl -s -X POST http://localhost:8000/api/auth/login -H "Content-Type: application/json" -d '{"username":"Admin00000001","password":"admin"}' | python3 -c "import sys,json; print(json.load(sys.stdin).get('access_token',''))")
echo "Token: ${TOKEN:0:30}..."
RESP=$(curl -s -X POST http://localhost:8000/api/llm/chat -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" -d '{"messages":[{"role":"user","content":"Say hi"}],"stream":false}')
echo "$RESP" | python3 -m json.tool | head -30
echo ""
echo "=== CHAT LOGS ==="
docker logs localmanager-backend 2>&1 | grep -E "Chat request|Using.*model|response" | tail -5


