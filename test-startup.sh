#!/bin/bash

echo "======================================"
echo "LocalManager - Startup Test Script"
echo "======================================"
echo ""

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo "📍 Step 1: Stopping existing containers..."
cd /Users/lukasbormann/Desktop/Prod2026/localManager
./stop.sh
sleep 3

echo ""
echo "📍 Step 2: Starting localManager..."
./start.sh
echo ""
echo "⏳ Waiting 30 seconds for containers to initialize..."
sleep 30

echo ""
echo "📍 Step 3: Checking Docker containers..."
echo "---"
docker ps --filter "name=localmanager" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}" | head -10
echo "---"

echo ""
echo "📍 Step 4: Checking for GGUF model container..."
if docker ps | grep -q "gguf-main-chat"; then
    echo -e "${GREEN}✅ GGUF model container is running!${NC}"
    docker ps --filter "name=gguf-main-chat" --format "{{.Names}}\t{{.Status}}\t{{.Ports}}"
else
    echo -e "${RED}❌ GGUF model container NOT found!${NC}"
    echo "Checking backend logs..."
    docker logs localmanager-backend --tail 20 | grep -i "model\|critical\|error"
fi

echo ""
echo "📍 Step 5: Testing model API..."
if curl -s http://localhost:9100/health > /dev/null 2>&1; then
    echo -e "${GREEN}✅ Model API responding on port 9100${NC}"
else
    echo -e "${RED}❌ Model API NOT responding${NC}"
fi

echo ""
echo "📍 Step 6: Testing backend health..."
if curl -s http://localhost:8000/api/health > /dev/null 2>&1; then
    echo -e "${GREEN}✅ Backend API responding on port 8000${NC}"
else
    echo -e "${RED}❌ Backend API NOT responding${NC}"
fi

echo ""
echo "📍 Step 7: Checking available models..."
ls -lh /Users/lukasbormann/Desktop/Prod2026/localManager/models/files/*.gguf 2>/dev/null || echo "No .gguf files found"

echo ""
echo "======================================"
echo "Test Complete!"
echo "======================================"
echo ""
echo "Next steps:"
echo "1. Open browser: http://localhost:3000"
echo "2. Login: Admin00000001 / admin"
echo "3. Go to Chat"
echo "4. Toggle Developer mode (right sidebar)"
echo "5. Check 'API Status' section"
echo "6. Send a test message"
echo ""
echo "For detailed testing, see: STARTUP_TEST.md"
echo ""

