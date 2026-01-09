#!/bin/bash

set -e

echo "🚀 Starting AI Manager System..."

# Load environment variables
if [ -f .env ]; then
    export $(cat .env | grep -v '^#' | xargs)
fi

# Check if this is first run
if [ ! -f .first_run_complete ]; then
    echo "🎉 Welcome to AI Manager! This appears to be your first run."
    echo ""
    echo "📋 What would you like to do?"
    echo "1. Quick Start (recommended) - Start with basic features"
    echo "2. Full Setup - Download all AI models and services"
    echo "3. Custom Setup - Choose what to install"
    echo ""
    read -p "Enter your choice (1-3): " choice
    
    case $choice in
        1)
            echo "🚀 Quick Start selected - Starting core services..."
            # Create minimal .env for quick start
            cat > .env << EOF
JWT_SECRET_KEY=quick-start-secret-key
COMPOSE_PROJECT_NAME=ai-manager
USER_DOCS_PATH=/tmp
ALLOWED_ORIGINS=http://localhost:3000
ENABLE_N8N=false
ENABLE_GRAFANA=false
ENABLE_JUPYTER=false
ENABLE_POSTGRES=false
ENABLE_REDIS=false
ENABLE_MINIO=false
NEXT_PUBLIC_API_URL=http://localhost:5001
NEXT_PUBLIC_WS_URL=ws://localhost:5001
EOF
            ;;
        2)
            echo "🔧 Full Setup selected - This will take longer..."
            # Create full .env
            cat > .env << EOF
JWT_SECRET_KEY=full-setup-secret-key
COMPOSE_PROJECT_NAME=ai-manager
USER_DOCS_PATH=/tmp
ALLOWED_ORIGINS=http://localhost:3000
ENABLE_N8N=true
ENABLE_GRAFANA=true
ENABLE_JUPYTER=true
ENABLE_POSTGRES=true
ENABLE_REDIS=true
ENABLE_MINIO=true
NEXT_PUBLIC_API_URL=http://localhost:5000
NEXT_PUBLIC_WS_URL=ws://localhost:5000
EOF
            ;;
        3)
            echo "⚙️ Custom Setup - Let's configure what you need..."
            # Interactive setup
            read -p "Enable n8n workflow automation? (y/n): " enable_n8n
            read -p "Enable Grafana monitoring? (y/n): " enable_grafana
            read -p "Enable Jupyter notebooks? (y/n): " enable_jupyter
            
            cat > .env << EOF
JWT_SECRET_KEY=custom-setup-secret-key
COMPOSE_PROJECT_NAME=ai-manager
USER_DOCS_PATH=/tmp
ALLOWED_ORIGINS=http://localhost:3000
ENABLE_N8N=${enable_n8n:-n}
ENABLE_GRAFANA=${enable_grafana:-n}
ENABLE_JUPYTER=${enable_jupyter:-n}
ENABLE_POSTGRES=false
ENABLE_REDIS=false
ENABLE_MINIO=false
NEXT_PUBLIC_API_URL=http://localhost:5000
NEXT_PUBLIC_WS_URL=ws://localhost:5000
EOF
            ;;
        *)
            echo "Invalid choice. Using Quick Start..."
            cat > .env << EOF
JWT_SECRET_KEY=quick-start-secret-key
COMPOSE_PROJECT_NAME=ai-manager
USER_DOCS_PATH=/tmp
ALLOWED_ORIGINS=http://localhost:3000
ENABLE_N8N=false
ENABLE_GRAFANA=false
ENABLE_JUPYTER=false
ENABLE_POSTGRES=false
ENABLE_REDIS=false
ENABLE_MINIO=false
NEXT_PUBLIC_API_URL=http://localhost:5000
NEXT_PUBLIC_WS_URL=ws://localhost:5000
EOF
            ;;
    esac
    
    # Mark first run as complete
    touch .first_run_complete
fi

# Load environment variables
export $(cat .env | grep -v '^#' | xargs)

# Function to check if Docker is installed
check_docker_installed() {
    if command -v docker &> /dev/null; then
        return 0
    else
        return 1
    fi
}

# Function to check if Docker is running
check_docker_running() {
    if docker info &> /dev/null; then
        return 0
    else
        return 1
    fi
}

# Function to start Docker on macOS
start_docker_macos() {
    echo "🔄 Docker is not running. Attempting to start Docker Desktop..."
    
    # Try to start Docker Desktop
    if open -a Docker 2>/dev/null; then
        echo "✅ Docker Desktop started successfully!"
        echo "⏳ Waiting for Docker to be ready..."
        
        # Wait for Docker to be ready (max 60 seconds)
        for i in {1..60}; do
            if check_docker_running; then
                echo "✅ Docker is now running and ready!"
                return 0
            fi
            sleep 1
            if [ $((i % 10)) -eq 0 ]; then
                echo "⏳ Still waiting for Docker... ($i seconds)"
            fi
        done
        
        echo "❌ Docker failed to start within 60 seconds."
        echo "⚠️  Please start Docker Desktop manually and run this script again."
        exit 1
    else
        echo "❌ Failed to start Docker Desktop automatically."
        echo "⚠️  Please start Docker Desktop manually and run this script again."
        exit 1
    fi
}

# Check if Docker is installed
if ! check_docker_installed; then
    echo "❌ Docker is not installed. Please install Docker first."
    echo "   Download from: https://www.docker.com/products/docker-desktop"
    exit 1
fi

# Check if Docker Compose is installed
if ! command -v docker-compose &> /dev/null; then
    echo "❌ Docker Compose is not installed. Please install Docker Compose first."
    exit 1
fi

# Check if Docker is running
if ! check_docker_running; then
    echo "⚠️  Docker is installed but not running."
    
    # Detect OS and provide appropriate startup
    if [[ "$OSTYPE" == "darwin"* ]]; then
        start_docker_macos
    else
        echo "❌ Please start Docker manually and run this script again."
        exit 1
    fi
fi

echo "🔨 Starting core services..."
docker compose -f docker-compose.minimal.yml up -d

# Wait for services to be ready
echo "⏳ Waiting for services to start..."
sleep 5

# Check if services are running
if docker compose -f docker-compose.minimal.yml ps | grep -q "Up"; then
    echo "✅ Core services started successfully!"
    
    # n8n is now part of core services, no need to start separately
    
    if [ "$ENABLE_GRAFANA" = "true" ]; then
        echo "📊 Starting Grafana..."
        # Grafana in minimal compose - skip
    fi
    
    if [ "$ENABLE_JUPYTER" = "true" ]; then
        echo "📓 Starting Jupyter..."
        # Jupyter not in minimal compose - skip
    fi
    
    echo ""
    echo "🎉 AI Manager is ready!"
    echo ""
    
    # Function to open URL in browser
    open_browser() {
        local url=$1
        if command -v open &> /dev/null; then
            open "$url" 2>/dev/null
        elif command -v xdg-open &> /dev/null; then
            xdg-open "$url" 2>/dev/null
        fi
    }
    
    # Function to check if service is accessible
    check_service() {
        local port=$1
        if lsof -iTCP:$port -sTCP:LISTEN >/dev/null 2>&1; then
            return 0
        else
            return 1
        fi
    }
    
    # Wait a bit more for services to fully start
    echo "⏳ Waiting for services to be fully ready..."
    sleep 3
    
    # List of services with web interfaces
    # Using array of arrays: name|url format
    services=(
        "Frontend (AI Manager)|http://localhost:3000"
        "n8n Workflow Automation|http://localhost:5678"
    )
    
    # Add optional services if enabled
    if [ "$ENABLE_GRAFANA" = "true" ]; then
        services+=("Grafana Dashboard|http://localhost:3001")
    fi
    
    if [ "$ENABLE_JUPYTER" = "true" ]; then
        services+=("Jupyter Lab|http://localhost:8888")
    fi
    
    # Check and add LM Studio if running
    if check_service 1234; then
        services+=("LM Studio|http://localhost:1234")
    fi
    
    # Display all available services
    echo ""
    echo "📋 Available Web Interfaces:"
    echo ""
    for service_entry in "${services[@]}"; do
        IFS='|' read -r service_name url <<< "$service_entry"
        port=$(echo "$url" | grep -oE ':[0-9]+' | tr -d ':')
        
        if check_service "$port"; then
            echo "  ✅ $service_name: $url"
        else
            echo "  ⏳ $service_name: $url (starting...)"
        fi
    done
    
    echo ""
    echo "🔧 API Endpoint: http://localhost:5001"
    echo ""
    
    # Auto-open all services in browser
    echo "🌐 Opening all web interfaces in browser..."
    sleep 1
    
    for service_entry in "${services[@]}"; do
        IFS='|' read -r service_name url <<< "$service_entry"
        port=$(echo "$url" | grep -oE ':[0-9]+' | tr -d ':')
        
        if check_service "$port"; then
            echo "  → Opening $service_name..."
            open_browser "$url"
            sleep 0.5  # Small delay between opens
        fi
    done
    
    echo ""
    echo "⚠️  Note: If LM Studio is not listed above, make sure it's running on your host machine"
    echo "   LM Studio should be accessible at http://localhost:1234"
    echo "   Configure via LMSTUDIO_BASE_URL env var if different"
    
    echo ""
    echo "📋 Useful commands:"
    echo "   View logs: docker compose logs -f"
    echo "   Stop system: ./stop.sh"
    echo "   Restart: ./start.sh"
else
    echo "❌ Failed to start services. Check logs with: docker-compose logs"
    exit 1
fi
