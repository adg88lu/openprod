"""
Central configuration management for AI Manager Backend.

Loads configuration from environment variables with sensible defaults.
Supports .env file via python-dotenv.
"""

import os
from typing import Optional
from dotenv import load_dotenv

# Load .env file if it exists
load_dotenv()


class Config:
    """Central configuration class for all backend settings."""
    
    # Flask/JWT
    JWT_SECRET_KEY: str = os.getenv('JWT_SECRET_KEY', 'your-secret-key-change-this')
    JWT_ACCESS_TOKEN_EXPIRES_HOURS: int = int(os.getenv('JWT_ACCESS_TOKEN_EXPIRES_HOURS', '24'))
    # CORS: Allow both localhost and 127.0.0.1, and support comma-separated list
    _allowed_origins_env = os.getenv('ALLOWED_ORIGINS', 'http://localhost:3000,http://127.0.0.1:3000')
    ALLOWED_ORIGINS: str = _allowed_origins_env if ',' in _allowed_origins_env else _allowed_origins_env
    
    # Logging
    LOG_LEVEL: str = os.getenv('LOG_LEVEL', 'INFO').upper()
    LOG_FORMAT: str = os.getenv('LOG_FORMAT', 'json')  # 'json' or 'text'
    ENABLE_REQUEST_ID: bool = os.getenv('ENABLE_REQUEST_ID', 'true').lower() == 'true'
    
    # n8n Configuration
    N8N_BASE_URL: Optional[str] = os.getenv('N8N_BASE_URL')
    N8N_AUTH_MODE: str = os.getenv('N8N_AUTH_MODE', 'basic')  # 'basic' or 'apikey'
    N8N_USERNAME: str = os.getenv('N8N_USERNAME', 'admin')
    N8N_PASSWORD: str = os.getenv('N8N_PASSWORD', 'admin')
    N8N_API_KEY: Optional[str] = os.getenv('N8N_API_KEY')
    N8N_TIMEOUT: int = int(os.getenv('N8N_TIMEOUT', '10'))
    N8N_RETRIES: int = int(os.getenv('N8N_RETRIES', os.getenv('N8N_RETRY_ATTEMPTS', '3')))  # Support both names
    N8N_RETRY_ATTEMPTS: int = N8N_RETRIES  # Alias for consistency
    N8N_RETRY_BACKOFF: float = float(os.getenv('N8N_RETRY_BACKOFF', '0.3'))
    N8N_WORKFLOW_CACHE_TTL: int = int(os.getenv('N8N_WORKFLOW_CACHE_TTL', '60'))  # seconds
    
    # LM Studio
    # LM Studio / llama.cpp Configuration
    # Can point to LM Studio (default) or local llama-server
    LMSTUDIO_BASE_URL: str = os.getenv('LMSTUDIO_BASE_URL', 'http://host.docker.internal:1234/v1')
    LMSTUDIO_TIMEOUT: int = int(os.getenv('LMSTUDIO_TIMEOUT', '300'))  # Increased to 5 minutes for large models
    
    # Optional: Auto-switch to llama-server if enabled
    LLAMA_SERVER_ENABLED: bool = os.getenv('LLAMA_SERVER_ENABLED', 'false').lower() == 'true'
    LLAMA_SERVER_URL: str = os.getenv('LLAMA_SERVER_URL', 'http://host.docker.internal:8081/v1')
    
    @classmethod
    def get_lmstudio_base_url(cls) -> str:
        """Get LM Studio base URL, with optional llama-server override."""
        if cls.LLAMA_SERVER_ENABLED:
            return cls.LLAMA_SERVER_URL
        return cls.LMSTUDIO_BASE_URL
    
    # System Metrics
    METRICS_ENABLED: bool = os.getenv('METRICS_ENABLED', 'true').lower() == 'true'
    METRICS_CACHE_TTL: int = int(os.getenv('METRICS_CACHE_TTL', '30'))  # seconds (increased to 30s to reduce CPU load)
    METRICS_PORT: int = int(os.getenv('METRICS_PORT', '9090'))
    
    # Data paths
    DATA_DIR: str = os.getenv('DATA_DIR', '/app/data')
    LICENSES_DIR: str = os.getenv('LICENSES_DIR', '/app/licenses')
    
    # Docker
    DOCKER_HOST: str = os.getenv('DOCKER_HOST', 'unix:///var/run/docker.sock')
    
    # Database Encryption (optional)
    DB_ENCRYPT: bool = os.getenv('DB_ENCRYPT', 'false').lower() == 'true'
    DB_ENCRYPT_KEY: Optional[str] = os.getenv('DB_ENCRYPT_KEY')  # Required if DB_ENCRYPT=true
    
    @classmethod
    def get_n8n_base_url(cls) -> str:
        """Auto-detect n8n base URL if not explicitly set."""
        if cls.N8N_BASE_URL:
            return cls.N8N_BASE_URL
        
        # Auto-detect: Docker vs Host
        if os.path.exists('/.dockerenv'):
            return 'http://n8n:5678'
        else:
            return 'http://localhost:5678'
    
    @classmethod
    def get_n8n_auth_headers(cls) -> dict:
        """Get n8n authentication headers based on auth mode."""
        if cls.N8N_AUTH_MODE == 'apikey' and cls.N8N_API_KEY:
            return {'X-N8N-API-KEY': cls.N8N_API_KEY}
        return {}
    
    @classmethod
    def get_n8n_auth_tuple(cls) -> Optional[tuple]:
        """Get n8n basic auth tuple if using basic auth."""
        if cls.N8N_AUTH_MODE == 'basic':
            return (cls.N8N_USERNAME, cls.N8N_PASSWORD)
        return None


# Global config instance
config = Config()

