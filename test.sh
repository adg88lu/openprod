#!/bin/bash
cd /Users/lukasbormann/Desktop/Prod2026/localManager
./stop.sh
sleep 3
docker rm -f $(docker ps -aq --filter "label=lb.ai.gguf-model=true") 2>/dev/null
./start.sh
echo "Waiting 50 seconds..."
sleep 50
echo ""
echo "=== AUTO-START CHECK ==="
docker logs localmanager-backend 2>&1 | grep "AUTO-START"
echo ""
echo "=== CONTAINERS ==="
docker ps | grep gguf
echo ""
echo "=== TEST MANUAL LOAD ==="
curl -X POST http://localhost:8000/api/gguf-models/start -H "Content-Type: application/json" -d '{"filename":"qwen2.5-3b-instruct-q4_k_m.gguf","port":9101}'
sleep 10
echo ""
echo "=== START LOGS ==="
docker logs localmanager-backend 2>&1 | grep "START MODEL" | tail -5
echo ""
echo "=== FINAL CONTAINERS ==="
docker ps | grep gguf

