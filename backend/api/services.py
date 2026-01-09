"""
Services API - Docker container and service management
=======================================================

Manages running services, containers, and health checks.
"""

from fastapi import APIRouter, HTTPException, Depends
import logging
import docker

from api.auth import verify_token

logger = logging.getLogger(__name__)

router = APIRouter()

# Initialize Docker client
try:
    docker_client = docker.from_env()
except Exception as e:
    logger.error(f"Failed to initialize Docker client: {e}")
    docker_client = None


@router.get("")
async def get_services(user: dict = Depends(verify_token)):
    """
    Get all running services (Docker containers) with health status.
    """
    if not docker_client:
        raise HTTPException(status_code=503, detail="Docker not available")
    
    try:
        containers = docker_client.containers.list(all=True) # Get all to show stopped ones too
        
        services = []
        for container in containers:
            # Extract labels
            labels = container.labels
            service_type = labels.get("lb.ai.type", "unknown")
            model_id = labels.get("lb.ai.model_id") or labels.get("lb.ai.model-file")
            provider = labels.get("lb.ai.managed-by", "docker")
            
            # Identify GGUF models specifically
            if labels.get("lb.ai.gguf-model") == "true":
                service_type = "llm"
                provider = "llama-server"

            # Get port mappings
            ports = {}
            host_port = None
            if container.attrs.get("NetworkSettings", {}).get("Ports"):
                for container_port, host_bindings in container.attrs["NetworkSettings"]["Ports"].items():
                    if host_bindings:
                        p = int(host_bindings[0]["HostPort"])
                        ports[container_port] = p
                        if not host_port: # Take first available port for base_url
                            host_port = p
            
            # If no port in bindings, try labels
            if not host_port and labels.get("lb.ai.port"):
                host_port = int(labels.get("lb.ai.port"))

            # Determine healthy status
            # For simplicity, if it's running, we consider it healthy for now
            # In a real app, we'd check the Docker health status
            is_healthy = container.status == "running"
            
            services.append({
                "service_id": container.id[:12],
                "model_id": model_id or container.name,
                "name": container.name,
                "status": "healthy" if is_healthy else "stopped",
                "container_status": container.status,
                "image": container.image.tags[0] if container.image.tags else "unknown",
                "type": service_type,
                "provider": provider,
                "port": str(host_port) if host_port else None,
                "base_url": f"http://localhost:{host_port}" if host_port else None,
                "api_base": "/v1",
                "health": {
                    "healthy": is_healthy,
                    "status_code": 200 if is_healthy else None
                },
                "discovered_at": container.attrs.get("Created", ""),
                "container_id": container.id[:12],
                "container_name": container.name,
                "ports": ports,
                "labels": labels
            })
        
        # Filter LLM services for summary
        llm_services = [s for s in services if s["type"] == "llm"]
        
        return {
            "services": services,
            "summary": {
                "total": len(services),
                "llm": len(llm_services),
                "running": len([s for s in services if s["container_status"] == "running"])
            }
        }
        
    except Exception as e:
        logger.error(f"Failed to list services: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/apis")
async def get_all_apis(user: dict = Depends(verify_token)):
    """
    Get ALL running APIs (GGUF models, n8n, etc).
    
    Returns list of all accessible APIs with their URLs and status.
    """
    if not docker_client:
        raise HTTPException(status_code=503, detail="Docker not available")
    
    try:
        containers = docker_client.containers.list()
        
        apis = []
        for container in containers:
            labels = container.labels
            
            # Check if it's a GGUF model
            if labels.get("lb.ai.gguf-model") == "true":
                port = labels.get("lb.ai.port", "unknown")
                model_file = labels.get("lb.ai.model-file", "unknown")
                
                apis.append({
                    "name": f"GGUF: {model_file}",
                    "type": "llm",
                    "url": f"http://localhost:{port}/v1/chat/completions",
                    "port": int(port) if port.isdigit() else None,
                    "status": container.status,
                    "container": container.name,
                    "model_file": model_file
                })
            
            # Check if it's the meta-model
            elif labels.get("lb.ai.meta-model") == "true":
                apis.append({
                    "name": "Code Agent (Meta-Model)",
                    "type": "llm",
                    "url": "http://localhost:8082/v1/chat/completions",
                    "port": 8082,
                    "status": container.status,
                    "container": container.name
                })
            
            # Check if it's n8n
            elif "n8n" in container.name.lower():
                apis.append({
                    "name": "n8n Workflows",
                    "type": "workflow",
                    "url": "http://localhost:5678",
                    "port": 5678,
                    "status": container.status,
                    "container": container.name
                })
            
            # Check if it's the backend itself
            elif "backend" in container.name.lower():
                apis.append({
                    "name": "LocalManager Backend",
                    "type": "api",
                    "url": "http://localhost:8000",
                    "port": 8000,
                    "status": container.status,
                    "container": container.name
                })
        
        return {
            "apis": apis,
            "count": len(apis)
        }
        
    except Exception as e:
        logger.error(f"Failed to list APIs: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/stats")
async def get_stats(user: dict = Depends(verify_token)):
    """
    Get Docker stats for all running containers.
    
    Returns CPU, memory, and network usage.
    """
    if not docker_client:
        raise HTTPException(status_code=503, detail="Docker not available")
    
    try:
        containers = docker_client.containers.list()
        
        stats = []
        for container in containers:
            # Get stats (non-streaming, single snapshot)
            container_stats = container.stats(stream=False)
            
            # Calculate CPU percentage
            cpu_delta = container_stats["cpu_stats"]["cpu_usage"]["total_usage"] - \
                       container_stats["precpu_stats"]["cpu_usage"]["total_usage"]
            system_delta = container_stats["cpu_stats"]["system_cpu_usage"] - \
                          container_stats["precpu_stats"]["system_cpu_usage"]
            cpu_percent = 0.0
            if system_delta > 0:
                cpu_percent = (cpu_delta / system_delta) * 100.0
            
            # Calculate memory usage
            memory_usage = container_stats["memory_stats"].get("usage", 0)
            memory_limit = container_stats["memory_stats"].get("limit", 1)
            memory_percent = (memory_usage / memory_limit) * 100 if memory_limit > 0 else 0
            
            stats.append({
                "container_id": container.id[:12],
                "name": container.name,
                "cpu_percent": round(cpu_percent, 2),
                "memory_usage_mb": round(memory_usage / 1024 / 1024, 2),
                "memory_percent": round(memory_percent, 2)
            })
        
        return {"stats": stats}
        
    except Exception as e:
        logger.error(f"Failed to get stats: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/start/{model_id}")
async def start_service(model_id: str, user: dict = Depends(verify_token)):
    """
    Start a service for a specific model.
    Bridges to GGUF model start logic.
    """
    from api.gguf_models import start_gguf_model, StartModelRequest
    
    # We assume it's a GGUF model for now as requested by user
    try:
        # Check if model_id is a filename
        if not model_id.endswith(".gguf"):
            # Try to find the first .gguf file matching the model_id
            import os
            MODELS_DIR = "/app/models/files"
            if os.path.exists(MODELS_DIR):
                for f in os.listdir(MODELS_DIR):
                    if f.startswith(model_id) and f.endswith(".gguf"):
                        model_id = f
                        break
        
        request = StartModelRequest(filename=model_id)
        result = await start_gguf_model(request)
        return result
    except Exception as e:
        logger.error(f"Failed to start service: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/stop/{service_id}")
async def stop_service(service_id: str, user: dict = Depends(verify_token)):
    """
    Stop a running service.
    """
    if not docker_client:
        raise HTTPException(status_code=503, detail="Docker not available")
        
    try:
        # Try finding by container ID or name
        try:
            container = docker_client.containers.get(service_id)
        except docker.errors.NotFound:
            # Maybe it's a model ID - find container with that label
            containers = docker_client.containers.list(filters={"label": f"lb.ai.model-file={service_id}"})
            if not containers:
                containers = docker_client.containers.list(filters={"label": f"lb.ai.model_id={service_id}"})
            
            if containers:
                container = containers[0]
            else:
                raise HTTPException(status_code=404, detail="Service not found")
        
        container.stop()
        return {"status": "stopped", "id": service_id}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to stop service: {e}")
        raise HTTPException(status_code=500, detail=str(e))

