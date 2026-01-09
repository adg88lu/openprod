#!/bin/bash
cd /Users/lukasbormann/Desktop/Prod2026/localManager
echo "1. Stop"
./stop.sh
sleep 2
docker rm -f $(docker ps -aq --filter "label=lb.ai.gguf-model=true") 2>/dev/null
echo "2. Start"
./start.sh
echo "3. Wait 45s"
sleep 45
echo "4. Check logs"
docker logs localmanager-backend 2>&1 | grep -E "AUTO-START|MODEL AUTO-STARTED" | head -5
echo "5. Check containers"
docker ps | grep -E "gguf|meta-model"
echo "6. Test load"
curl -s -X POST http://localhost:8000/api/gguf-models/start -H "Content-Type: application/json" -d '{"filename":"qwen2.5-3b-instruct-q4_k_m.gguf","port":9101}'
sleep 10
echo "7. Final check"
docker ps | grep gguf

