#!/bin/bash
cd /Users/lukasbormann/Desktop/Prod2026/localManager

echo "=== STEP 1: RESTART ==="
./stop.sh
docker rm -f $(docker ps -aq --filter "label=lb.ai.gguf-model=true") 2>/dev/null
./start.sh
sleep 50

echo ""
echo "=== PROOF 1: AUTO-START ==="
docker logs localmanager-backend 2>&1 | grep "MODEL AUTO-STARTED"
docker ps | grep gguf-main-chat

echo ""
echo "=== PROOF 2: MANUAL LOAD ==="
curl -s -X POST http://localhost:8000/api/gguf-models/start \
  -H "Content-Type: application/json" \
  -d '{"filename":"qwen2.5-3b-instruct-q4_k_m.gguf","port":9101}'
sleep 10
docker logs localmanager-backend 2>&1 | grep "SUCCESS.*9101"
docker ps | grep gguf | grep 9101

echo ""
echo "=== BOTH WORKING? ==="
docker ps | grep gguf

