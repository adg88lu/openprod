"""
LocalManager Backend - FastAPI Application
==========================================

Simplified, restructured backend with focus on:
- Clear request logging (every model request tracked)
- Observability-first design (all logs to backend container)
- Clean separation of concerns
- Frontend compatibility (matching expected API contract)
"""

from fastapi import FastAPI, Request, HTTPException, Depends, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager
import logging
import time
from typing import Optional, Dict, Any
import uuid

from api import auth, llm, models, services, admin, code_agent, audit, gguf_models, n8n_admin, logging as api_logging, metrics as api_metrics, documents as api_documents, tunnel as api_tunnel, chats as api_chats
from audit.request_logger import request_logger
from audit.audit_service import audit_service
from registry.model_registry import model_registry
from registry.data_registry import data_registry
from services.security_service import security_service
from services.meta_model_service import meta_model_service
from services.n8n_setup import setup_n8n
import os
import docker
import asyncio
from logging_db import init_db
from metrics_collector import metrics_collector
from fastapi.responses import Response

# Setup structured logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


async def auto_start_default_model():
    """
    AUTO-START FIRST AVAILABLE MODEL ON BOOT.
    
    CRITICAL: One model MUST ALWAYS run!
    Priority:
    1. qwen2.5-0.5b (small, fast, always available)
    2. qwen2.5-3b (larger model)
    3. Any other .gguf file
    
    Meta-model (port 8082) is separate - runs in docker-compose
    Main chat model (mapped port 9200+) - auto-started here
    """
    try:
        models_dir = "/app/models/files"
        
        if not os.path.exists(models_dir):
            logger.error("❌ CRITICAL: Models directory not found - NO MODEL WILL START!")
            return
        
        # Find ALL .gguf files
        gguf_files = sorted([f for f in os.listdir(models_dir) if f.endswith('.gguf')])
        
        if not gguf_files:
            logger.error("❌ CRITICAL: No .gguf models found - NO MODEL WILL START!")
            return
        
        # Pick the FIRST model (sorted alphabetically)
        # This ensures qwen2.5-0.5b comes before qwen2.5-3b
        main_model = gguf_files[0]
        
        # Use the dynamic port finding logic from our API module
        from api.gguf_models import _find_free_port
        port = _find_free_port(9200)
        
        logger.info(f"🔄 AUTO-STARTING MODEL (REQUIRED): {main_model} on port {port}")
        logger.info(f"📁 Available models: {gguf_files}")
        
        # Check if already running
        docker_client = docker.from_env()
        container_name = "gguf-main-chat"
        
        try:
            container = docker_client.containers.get(container_name)
            
            # Check existing port mapping
            existing_port = None
            if container.ports:
                port_info = container.ports.get('8080/tcp') # Internal port is now 8080 for health check compatibility
                if port_info and len(port_info) > 0:
                    existing_port = int(port_info[0].get('HostPort', 0))
            
            if container.status == "running" and existing_port == port:
                logger.info(f"✅ Main chat model already running correctly: {container_name}")
                return
            else:
                logger.info(f"🔄 Container exists but state is wrong (status={container.status}, port={existing_port}), removing...")
                container.remove(force=True)
        except docker.errors.NotFound:
            pass
        
        # Use absolute host path for volume mount
        host_models_dir = os.path.abspath(models_dir).replace('/app/', '/Users/lukasbormann/Desktop/Prod2026/localManager/')
        host_data_dir = "/Users/lukasbormann/Desktop/Prod2026/localManager/data"
        
        logger.info(f"📂 Mounting: {host_models_dir} -> /models")
        logger.info(f"📂 Mounting: {host_data_dir} -> /app/data")
        
        container = docker_client.containers.run(
            image="ghcr.io/ggerganov/llama.cpp:server",
            name=container_name,
            detach=True,
            ports={'8080/tcp': port},
            volumes={
                host_models_dir: {'bind': '/models', 'mode': 'ro'},
                host_data_dir: {'bind': '/app/data', 'mode': 'rw'}
            },
            # Optimized for M4/M5 chips: 8 threads for optimal P/E core balance
            command=["--host", "0.0.0.0", "--port", "8080", "--model", f"/models/{main_model}", "--ctx-size", "4096", "--threads", "8"],
            network="localmanager-network",
            restart_policy={"Name": "unless-stopped"},
            labels={
                "lb.ai.gguf-model": "true",
                "lb.ai.model-file": main_model,
                "lb.ai.managed-by": "localmanager",
                "lb.ai.auto-started": "true",
                "lb.ai.model-type": "main-chat",
                "lb.ai.port": str(port)
            }
        )
        
        logger.info(f"✅ MODEL AUTO-STARTED: {main_model} on port {port}")
        logger.info(f"💬 Main Chat API: http://localhost:{port}/v1/chat/completions")
        logger.info(f"🔍 Model Info: http://localhost:{port}/v1/models")
        logger.info(f"🛠️  Code Agent API: http://localhost:8082/v1/chat/completions")
        
    except Exception as e:
        logger.error(f"❌ CRITICAL: Failed to auto-start model: {e}")
        import traceback
        logger.error(traceback.format_exc())
        # Don't fail backend startup if model start fails


async def setup_n8n_background():
    """Setup n8n in background (async)"""
    await asyncio.sleep(10)  # Wait for n8n to start
    try:
        logger.info("🚀 Starting n8n auto-setup...")
        result = await asyncio.to_thread(setup_n8n)
        if result.get("success"):
            logger.info(f"✅ n8n setup complete! Credential: {result.get('credential_name')}, Workflow: {result.get('workflow_name')}")
        else:
            logger.warning(f"⚠️ n8n setup failed: {result.get('error')}")
    except Exception as e:
        logger.error(f"❌ n8n setup error: {str(e)}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Lifecycle manager for startup/shutdown tasks"""
    # Startup
    logger.info("🚀 LocalManager Backend starting up...")
    
    # Initialize Logging DB
    try:
        init_db()
        logger.info("✅ Logging DB initialized")
    except Exception as e:
        logger.error(f"❌ Failed to initialize Logging DB: {e}")

    # Initialize registries
    model_registry.load()
    data_registry.load()
    
    # Auto-start first GGUF model if available
    await auto_start_default_model()
    
    # Start meta-model if configured
    if meta_model_service.is_auto_start_enabled():
        logger.info("🤖 Starting meta-model...")
        await meta_model_service.start_meta_model()
    
    # Start n8n setup in background (non-blocking)
    asyncio.create_task(setup_n8n_background())
    
    logger.info("✅ LocalManager Backend ready")
    
    yield
    
    # Shutdown
    logger.info("🛑 LocalManager Backend shutting down...")
    audit_service.flush()
    logger.info("✅ Shutdown complete")


# Create FastAPI app
app = FastAPI(
    title="LocalManager API",
    description="Local-first AI model manager with comprehensive logging",
    version="1.0.0",
    lifespan=lifespan
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://host.docker.internal:3000"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def request_logging_middleware(request: Request, call_next):
    """
    Log every request going through the system.
    This is CRITICAL: every model request must be audited.
    """
    request_id = str(uuid.uuid4())
    request.state.request_id = request_id
    request.state.start_time = time.time()
    
    # Log request start
    logger.info(f"→ {request.method} {request.url.path}", extra={
        "request_id": request_id,
        "method": request.method,
        "path": request.url.path,
        "client": request.client.host if request.client else None,
        "user_agent": request.headers.get("user-agent")
    })
    
    try:
        response = await call_next(request)
        
        # Calculate request duration
        duration = time.time() - request.state.start_time
        
        # Log request completion
        logger.info(f"← {request.method} {request.url.path} {response.status_code}", extra={
            "request_id": request_id,
            "method": request.method,
            "path": request.url.path,
            "status_code": response.status_code,
            "duration_ms": round(duration * 1000, 2)
        })
        
        # Add request ID to response headers
        response.headers["X-Request-ID"] = request_id
        
        return response
        
    except Exception as e:
        duration = time.time() - request.state.start_time
        logger.error(f"✗ {request.method} {request.url.path} ERROR", extra={
            "request_id": request_id,
            "method": request.method,
            "path": request.url.path,
            "error": str(e),
            "duration_ms": round(duration * 1000, 2)
        })
        raise


# Include routers
# Auth router is included at both /api and /api/auth for frontend compatibility
app.include_router(auth.router, prefix="/api", tags=["Authentication"])
app.include_router(auth.router, prefix="/api/auth", tags=["Authentication"])
app.include_router(llm.router, prefix="/api/llm", tags=["LLM"])
app.include_router(models.router, prefix="/api/models", tags=["Models"])
app.include_router(services.router, prefix="/api/services", tags=["Services"])
app.include_router(admin.router, prefix="/api/admin", tags=["Admin"])
app.include_router(code_agent.router)  # Already has /api/code-agent prefix
app.include_router(audit.router)  # Already has /api/audit prefix (PUBLIC)
app.include_router(gguf_models.router)  # Already has /api/gguf-models prefix (PUBLIC)
app.include_router(n8n_admin.router)  # n8n setup and health endpoints
app.include_router(api_logging.router) # Already has /api/logging prefix
app.include_router(api_chats.router) # Already has /api/chats prefix
app.include_router(api_metrics.router) # Already has /api/metrics prefix
app.include_router(api_documents.router) # Already has /api/documents prefix
app.include_router(api_tunnel.router) # Already has /api/tunnel prefix


@app.get("/api/health")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "service": "localmanager-backend",
        "version": "1.0.0"
    }


@app.get("/metrics")
async def get_metrics():
    """Prometheus metrics endpoint"""
    return Response(
        content=metrics_collector.get_metrics(),
        media_type="text/plain"
    )


@app.get("/api/audit/stats")
async def audit_stats():
    """Get audit statistics"""
    return audit_service.get_stats()


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    """Handle HTTP exceptions with proper logging"""
    logger.warning(f"HTTP {exc.status_code}: {exc.detail}", extra={
        "request_id": getattr(request.state, "request_id", None),
        "path": request.url.path,
        "status_code": exc.status_code
    })
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail, "error": exc.detail} # Return both for compatibility
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app:app",
        host="0.0.0.0",
        port=5000,
        log_level="info",
        access_log=True
    )

