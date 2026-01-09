#!/bin/bash

echo "🛑 Stopping LocalManager..."

# Stop all services
docker compose -f docker-compose.minimal.yml down

echo "✅ LocalManager stopped successfully!"
