"""
Port Manager
==========

Manages port assignment for model containers.
Finds free ports automatically to avoid conflicts.
"""

import socket
import logging
from typing import List, Optional
import docker

logger = logging.getLogger(__name__)


class PortManager:
    """Manages port assignment for containers."""
    
    def __init__(self, docker_client=None):
        self.client = docker_client or docker.from_env()
        # Base ports for different service types
        self.base_ports = {
            'llm': 8000,
            'image': 9000,
            'custom': 10000
        }
        # Port range per type
        self.port_range = 1000  # 1000 ports per type
    
    def is_port_free(self, port: int) -> bool:
        """Check if a port is free."""
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                s.settimeout(1)
                result = s.connect_ex(('localhost', port))
                return result != 0  # Port is free if connection fails
        except Exception:
            return False
    
    def get_used_ports(self) -> List[int]:
        """Get all ports used by running containers."""
        used_ports = set()
        try:
            containers = self.client.containers.list(all=True)
            for container in containers:
                # Get port mappings
                ports = container.attrs.get('NetworkSettings', {}).get('Ports', {})
                for container_port, host_mappings in ports.items():
                    if host_mappings:
                        for mapping in host_mappings if isinstance(host_mappings, list) else [host_mappings]:
                            host_port = mapping.get('HostPort')
                            if host_port:
                                try:
                                    used_ports.add(int(host_port))
                                except ValueError:
                                    pass
        except Exception as e:
            logger.warning(f"Failed to get used ports: {e}")
        
        return list(used_ports)
    
    def find_free_port(self, service_type: str = 'custom', preferred_port: Optional[int] = None) -> int:
        """
        Find a free port for a service.
        
        Args:
            service_type: llm, image, or custom
            preferred_port: Preferred port (if free, use it)
        
        Returns:
            Free port number
        """
        # Check preferred port first
        if preferred_port and self.is_port_free(preferred_port):
            used_ports = self.get_used_ports()
            if preferred_port not in used_ports:
                logger.info(f"Using preferred port: {preferred_port}")
                return preferred_port
        
        # Find free port in range
        base_port = self.base_ports.get(service_type, 10000)
        used_ports = self.get_used_ports()
        
        for offset in range(self.port_range):
            port = base_port + offset
            if port not in used_ports and self.is_port_free(port):
                logger.info(f"Found free port: {port} for {service_type}")
                return port
        
        # Fallback: try any port
        for port in range(20000, 30000):
            if port not in used_ports and self.is_port_free(port):
                logger.warning(f"Using fallback port: {port}")
                return port
        
        raise Exception("No free port found")
    
    def assign_port_for_model(self, model_config: dict) -> int:
        """
        Assign a port for a model container.
        
        Uses preferred port from config if available, otherwise finds free port.
        """
        service_type = model_config.get('category', 'custom')
        preferred_port = model_config.get('default_port')
        
        # If ports are specified, use first host port
        if 'ports' in model_config and model_config['ports']:
            first_port = model_config['ports'][0]
            if ':' in first_port:
                preferred_port = int(first_port.split(':')[0])
        
        return self.find_free_port(service_type, preferred_port)

