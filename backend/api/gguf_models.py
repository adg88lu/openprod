"""
GGUF Models API - Scan and manage GGUF models
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Dict, Any, Optional
import os
import docker
import logging
from pathlib import Path

router = APIRouter(prefix="/api/gguf-models", tags=["gguf-models"])
logger = logging.getLogger(__name__)

MODELS_DIR = "/app/models/files"
# Host path for Docker volume mounts (containers creating other containers)
HOST_MODELS_DIR = "/Users/lukasbormann/Desktop/Prod2026/localManager/models/files"
HOST_DATA_DIR = "/Users/lukasbormann/Desktop/Prod2026/localManager/data"
DOCKER_CLIENT = docker.from_env()


class GGUFModel(BaseModel):
    filename: str
    path: str
    size_mb: float
    container_name: Optional[str] = None
    port: Optional[int] = None
    status: str  # "available", "starting", "running", "stopped"


class StartModelRequest(BaseModel):
    filename: str
    port: Optional[int] = None  # Auto-find if not specified


@router.get("/scan")
async def scan_gguf_models():
    """
    Scan models directory for GGUF files.
    PUBLIC endpoint - no authentication required.
    
    Returns:
        List of GGUF models found
    """
    try:
        models = []
        
        if not os.path.exists(MODELS_DIR):
            return {"models": [], "count": 0}
        
        # Scan for .gguf files
        for filename in os.listdir(MODELS_DIR):
            if filename.endswith('.gguf'):
                filepath = os.path.join(MODELS_DIR, filename)
                size_bytes = os.path.getsize(filepath)
                size_mb = round(size_bytes / (1024 * 1024), 2)
                
                # Check if container exists for this model
                # Try both container name patterns:
                # 1. gguf-main-chat (auto-started first model)
                # 2. gguf-{modelname} (manually started models)
                container_name = f"gguf-{filename.replace('.gguf', '').replace('_', '-').replace('.', '-').lower()}"
                status = "available"
                port = None
                
                # Check for running containers with this model file
                try:
                    # First check specific container name
                    container = DOCKER_CLIENT.containers.get(container_name)
                    status = container.status
                    if container.ports:
                        port_info = container.ports.get('8080/tcp')
                        if port_info and len(port_info) > 0:
                            port = int(port_info[0].get('HostPort', 0))
                except docker.errors.NotFound:
                    # Check if it's running as gguf-main-chat (auto-started)
                    try:
                        main_container = DOCKER_CLIENT.containers.get("gguf-main-chat")
                        # Check if this container is running this model file
                        model_label = main_container.labels.get("lb.ai.model-file")
                        if model_label == filename:
                            container_name = "gguf-main-chat"
                            status = main_container.status
                            if main_container.ports:
                                port_info = main_container.ports.get('8080/tcp')
                                if port_info and len(port_info) > 0:
                                    port = int(port_info[0].get('HostPort', 0))
                    except docker.errors.NotFound:
                        status = "available"
                except Exception as e:
                    logger.warning(f"Error checking container for {filename}: {e}")
                
                models.append({
                    "filename": filename,
                    "path": filepath,
                    "size_mb": size_mb,
                    "container_name": container_name,
                    "port": port,
                    "status": status
                })
        
        # Sort by filename
        models.sort(key=lambda x: x['filename'])
        
        return {
            "models": models,
            "count": len(models),
            "models_dir": MODELS_DIR
        }
        
    except Exception as e:
        logger.error(f"Error scanning GGUF models: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


def _find_free_port(start_port: int = 9200) -> int:
    """
    Find next free port starting from start_port.
    Avoids conflicts by checking both Docker port mappings and local socket availability.
    """
    import socket
    try:
        # Get all used ports from existing containers
        used_ports = set()
        # Reserved system/app ports
        used_ports.add(9100) # code-agent
        used_ports.add(8082) # meta-model
        used_ports.add(5001) # backend
        used_ports.add(3000) # frontend
        
        # Scan all Docker containers for host port bindings
        for container in DOCKER_CLIENT.containers.list(all=True):
            if container.ports:
                for port_mappings in container.ports.values():
                    if port_mappings:
                        for mapping in port_mappings:
                            if 'HostPort' in mapping:
                                try:
                                    used_ports.add(int(mapping['HostPort']))
                                except:
                                    pass
        
        # Find first free port in range
        port = start_port
        # Search up to 1000 ports
        while port < start_port + 1000:
            if port not in used_ports:
                # Double-check with socket to ensure host OS hasn't allocated it elsewhere
                sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
                sock.settimeout(0.1)
                result = sock.connect_ex(('localhost', port))
                sock.close()
                if result != 0:  # Port is free (connect failed)
                    return port
            port += 1
        raise Exception("No free ports available in range 9200-10200")
    except Exception as e:
        logger.error(f"Error finding free port: {e}")
        # Return a safe fallback if everything else fails, 
        # though ideally we want to avoid collisions
        return start_port + 10 # Random-ish offset

@router.post("/start")
async def start_gguf_model(request: StartModelRequest):
    """
    Start a GGUF model in its own container.
    PUBLIC endpoint - no authentication required.
    
    Args:
        request: Model filename and optional port (auto-finds if not specified)
        
    Returns:
        Container info
    """
    try:
        # Auto-find port if not specified
        if request.port is None:
            request.port = _find_free_port()
            logger.info(f"🔍 Auto-assigned port: {request.port}")
        
        logger.info(f"🚀 START MODEL REQUEST: filename={request.filename}, port={request.port}")
        filepath = os.path.join(MODELS_DIR, request.filename)
        
        # Check if file exists
        if not os.path.exists(filepath):
            logger.error(f"❌ Model file not found: {filepath}")
            raise HTTPException(status_code=404, detail=f"Model not found: {request.filename}")
        
        logger.info(f"✅ Model file exists: {filepath}")
        
        # Generate container name
        model_name = request.filename.replace('.gguf', '').replace('_', '-').replace('.', '-').lower()
        container_name = f"gguf-{model_name}"
        
        logger.info(f"📦 Container name: {container_name}")
        
        # Check if container already exists
        try:
            existing = DOCKER_CLIENT.containers.get(container_name)
            
            # Check existing port binding
            existing_port = None
            if existing.ports:
                port_info = existing.ports.get('8080/tcp')
                if port_info and len(port_info) > 0:
                    existing_port = int(port_info[0].get('HostPort', 0))
            
            # If port matches and it's running, we're good
            if existing.status == "running" and existing_port == request.port:
                logger.info(f"ℹ️ Container already running on correct port {request.port}")
                return {
                    "status": "already_running",
                    "container_name": container_name,
                    "port": request.port,
                    "model": request.filename,
                    "url": f"http://localhost:{request.port}"
                }
            
            # If port is different or container is not running, recreate it to ensure correct port mapping
            logger.info(f"🔄 Recreating container {container_name} (status={existing.status}, port={existing_port} vs requested={request.port})")
            try:
                existing.stop(timeout=2)
            except:
                pass
            existing.remove(force=True)
            
        except docker.errors.NotFound:
            logger.info(f"📝 Container doesn't exist, creating new one")
            pass  # Container doesn't exist, create it
        
        # Create new container using llama-server image
        logger.info(f"🔨 Creating NEW container for {request.filename} on port {request.port}")
        
        # Use HOST path for volume mount (since backend container creates model containers)
        logger.info(f"📂 Mounting: {HOST_MODELS_DIR} -> /models")
        logger.info(f"📂 Mounting: {HOST_DATA_DIR} -> /app/data")
        
        container = DOCKER_CLIENT.containers.run(
            image="ghcr.io/ggerganov/llama.cpp:server",
            name=container_name,
            detach=True,
            ports={f'8080/tcp': request.port},
            volumes={
                HOST_MODELS_DIR: {'bind': '/models', 'mode': 'ro'},
                HOST_DATA_DIR: {'bind': '/app/data', 'mode': 'rw'}
            },
            # Optimized for M4/M5 chips: 8 threads for optimal P/E core balance
            command=["--host", "0.0.0.0", "--port", "8080", "--model", f"/models/{request.filename}", "--ctx-size", "8192", "--threads", "8"],
            network="localmanager-network",
            restart_policy={"Name": "unless-stopped"},
            labels={
                "lb.ai.gguf-model": "true",
                "lb.ai.model-file": request.filename,
                "lb.ai.managed-by": "localmanager",
                "lb.ai.port": str(request.port)
            }
        )
        
        logger.info(f"✅ SUCCESS! Container {container_name} started on port {request.port}")
        
        return {
            "status": "created",
            "container_id": container.id,
            "container_name": container_name,
            "port": request.port,
            "model": request.filename,
            "url": f"http://localhost:{request.port}",
            "api_endpoint": f"http://localhost:{request.port}/v1/chat/completions"
        }
        
    except docker.errors.ImageNotFound:
        raise HTTPException(
            status_code=500,
            detail="llama.cpp server image not found. Pull it with: docker pull ghcr.io/ggerganov/llama.cpp:server"
        )
    except docker.errors.APIError as e:
        logger.error(f"Docker API error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Docker error: {str(e)}")
    except Exception as e:
        logger.error(f"Error starting model: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/stop/{container_name}")
async def stop_gguf_model(container_name: str):
    """
    Stop a GGUF model container.
    PUBLIC endpoint - no authentication required.
    
    Args:
        container_name: Name of container to stop
        
    Returns:
        Status
    """
    try:
        container = DOCKER_CLIENT.containers.get(container_name)
        container.stop()
        
        logger.info(f"Stopped container {container_name}")
        
        return {
            "status": "stopped",
            "container_name": container_name
        }
        
    except docker.errors.NotFound:
        raise HTTPException(status_code=404, detail=f"Container not found: {container_name}")
    except Exception as e:
        logger.error(f"Error stopping container: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/{container_name}")
async def delete_gguf_model_container(container_name: str):
    """
    Delete a GGUF model container (stop and remove).
    PUBLIC endpoint - no authentication required.
    
    Args:
        container_name: Name of container to delete
        
    Returns:
        Status
    """
    try:
        container = DOCKER_CLIENT.containers.get(container_name)
        container.stop()
        container.remove()
        
        logger.info(f"Deleted container {container_name}")
        
        return {
            "status": "deleted",
            "container_name": container_name
        }
        
    except docker.errors.NotFound:
        raise HTTPException(status_code=404, detail=f"Container not found: {container_name}")
    except Exception as e:
        logger.error(f"Error deleting container: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/blueprint")
async def get_gguf_blueprint():
    """
    Get the blueprint/template for GGUF model containers.
    Shows how containers are created.
    
    Returns:
        Blueprint information
    """
    return {
        "name": "GGUF Model Container Blueprint",
        "description": "Template for running GGUF models with llama.cpp server",
        "image": "ghcr.io/ggerganov/llama.cpp:server",
        "volumes": {
            "/models": "Mount point for model files (read-only)"
        },
        "ports": {
            "8080": "Internal port (mapped to host port dynamically)"
        },
        "command_template": [
            "--host", "0.0.0.0",
            "--port", "8080",
            "--model", "/models/{MODEL_FILENAME}",
            "--ctx-size", "8192",
            "--threads", "8"
        ],
        "labels": {
            "lb.ai.gguf-model": "true",
            "lb.ai.model-file": "{MODEL_FILENAME}",
            "lb.ai.managed-by": "localmanager"
        },
        "network": "localmanager-network",
        "restart_policy": "unless-stopped",
        "naming": "gguf-{model-name-sanitized}",
        "api_format": "OpenAI-compatible",
        "endpoints": {
            "chat": "/v1/chat/completions",
            "completions": "/v1/completions",
            "health": "/health"
        },
        "example": {
            "model_file": "qwen2.5-0.5b-instruct-q4_k_m.gguf",
            "container_name": "gguf-qwen2-5-0-5b-instruct-q4-k-m",
            "host_port": 9200,
            "url": "http://localhost:9200",
            "api_url": "http://localhost:9200/v1/chat/completions"
        }
    }

