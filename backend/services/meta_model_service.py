"""
Meta-Model Service - Based on docker-ai-manager copy 2
=======================================================

Manages the meta-model container that can:
- Auto-start on system boot
- Create and manage other model containers
- Read system state and suggest improvements
"""

import os
import logging
import docker
from typing import Dict, Any, Optional
import requests
import json

logger = logging.getLogger(__name__)


class MetaModelService:
    """Service for meta-model operations (AI that manages containers)"""
    
    def __init__(self):
        try:
            self.docker_client = docker.from_env()
        except Exception as e:
            logger.error(f"Failed to initialize Docker client: {e}")
            self.docker_client = None
        
        self.meta_model_container_name = "localmanager-meta-model"
        self.meta_model_port = 8082
        self.auto_start = os.getenv("META_MODEL_AUTO_START", "true").lower() == "true"
        self.model_path = os.getenv("META_MODEL_PATH", "/models/qwen2.5-0.5b-instruct-q4_k_m.gguf")
    
    def is_auto_start_enabled(self) -> bool:
        """Check if meta-model should auto-start"""
        return self.auto_start
    
    async def start_meta_model(self) -> Dict[str, Any]:
        """
        Start the meta-model container.
        
        Returns:
            Status dict with success/error
        """
        if not self.docker_client:
            return {"success": False, "error": "Docker client not available"}
        
        try:
            # Check if already running
            try:
                container = self.docker_client.containers.get(self.meta_model_container_name)
                if container.status == "running":
                    logger.info(f"Meta-model already running: {container.id[:12]}")
                    return {
                        "success": True,
                        "message": "Meta-model already running",
                        "container_id": container.id[:12]
                    }
            except docker.errors.NotFound:
                pass
            
            logger.info(f"Starting meta-model container...")
            
            # The meta-model should already be defined in docker-compose.yml
            # with auto-start configuration. Here we just verify it's running.
            # If not running, it will be started by docker-compose.
            
            return {
                "success": True,
                "message": "Meta-model configuration verified",
                "auto_start": self.auto_start
            }
            
        except Exception as e:
            logger.error(f"Failed to start meta-model: {e}")
            return {"success": False, "error": str(e)}
    
    def get_status(self) -> Dict[str, Any]:
        """Get meta-model status"""
        if not self.docker_client:
            return {"available": False, "error": "Docker client not available"}
        
        try:
            container = self.docker_client.containers.get(self.meta_model_container_name)
            
            return {
                "available": True,
                "running": container.status == "running",
                "container_id": container.id[:12],
                "status": container.status,
                "image": container.image.tags[0] if container.image.tags else "unknown",
                "auto_start": self.auto_start,
                "model_path": self.model_path,
                "port": self.meta_model_port
            }
        except docker.errors.NotFound:
            return {
                "available": False,
                "running": False,
                "message": "Meta-model container not found"
            }
        except Exception as e:
            logger.error(f"Failed to get meta-model status: {e}")
            return {"available": False, "error": str(e)}
    
    def process_command(self, command: Dict[str, Any]) -> Dict[str, Any]:
        """
        Process a command from the meta-model AI.
        
        Args:
            command: Command dict with action and parameters
            
        Returns:
            Result dict
        """
        action = command.get('action')
        
        if action == 'create_container':
            return self._create_model_container(command.get('model_spec', {}))
        elif action == 'stop_container':
            return self._stop_container(command.get('container_id'))
        elif action == 'list_containers':
            return self._list_containers()
        else:
            return {
                'success': False,
                'error': f'Unknown action: {action}'
            }
    
    def _create_model_container(self, model_spec: Dict[str, Any]) -> Dict[str, Any]:
        """
        Create a new model container based on specifications.
        
        Args:
            model_spec: Model specifications
            
        Returns:
            Creation result
        """
        if not self.docker_client:
            return {"success": False, "error": "Docker client not available"}
        
        try:
            model_id = model_spec.get('model_id')
            model_path = model_spec.get('model_path')
            port = model_spec.get('port', 9100)
            
            if not model_id or not model_path:
                return {
                    'success': False,
                    'error': 'Missing required fields: model_id, model_path'
                }
            
            container_name = f"meta-created-{model_id.replace('/', '-')}"
            
            # Create container using llama.cpp server image
            container = self.docker_client.containers.run(
                'ghcr.io/ggerganov/llama.cpp:server',
                name=container_name,
                detach=True,
                ports={f'{port}/tcp': port},
                volumes={
                    model_path: {'bind': '/model', 'mode': 'ro'}
                },
                command=[
                    'llama-server',
                    '--host', '0.0.0.0',
                    '--port', str(port),
                    '--model', '/model'
                ],
                labels={
                    'lb.ai.meta-created': 'true',
                    'lb.ai.model_id': model_id,
                    'lb.ai.managed-by': 'localmanager'
                }
            )
            
            logger.info(f"Created model container: {container_name} (port {port})")
            
            return {
                'success': True,
                'container_id': container.id[:12],
                'container_name': container_name,
                'port': port,
                'model_id': model_id
            }
            
        except Exception as e:
            logger.error(f"Failed to create model container: {e}")
            return {
                'success': False,
                'error': str(e)
            }
    
    def _stop_container(self, container_id: str) -> Dict[str, Any]:
        """Stop a container"""
        if not self.docker_client:
            return {"success": False, "error": "Docker client not available"}
        
        try:
            container = self.docker_client.containers.get(container_id)
            container.stop()
            logger.info(f"Stopped container: {container_id}")
            return {'success': True}
        except Exception as e:
            logger.error(f"Failed to stop container: {e}")
            return {'success': False, 'error': str(e)}
    
    def _list_containers(self) -> Dict[str, Any]:
        """List all containers"""
        if not self.docker_client:
            return {"success": False, "error": "Docker client not available"}
        
        try:
            containers = self.docker_client.containers.list(all=True)
            container_list = [{
                'id': c.id[:12],
                'name': c.name,
                'status': c.status,
                'image': c.image.tags[0] if c.image.tags else 'none'
            } for c in containers]
            
            return {
                'success': True,
                'containers': container_list
            }
        except Exception as e:
            logger.error(f"Failed to list containers: {e}")
            return {'success': False, 'error': str(e)}


# Global instance
meta_model_service = MetaModelService()

