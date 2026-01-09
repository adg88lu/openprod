"""
Centralized logging configuration for AI Manager Backend.

Supports:
- JSON structured logging (for log aggregation)
- Text logging (for development)
- Request ID tracking
- Configurable log levels
"""

import os
import json
import logging
import uuid
from datetime import datetime
from typing import Optional
from flask import request, g

from config import config


class JSONFormatter(logging.Formatter):
    """JSON formatter for structured logging."""
    
    def format(self, record: logging.LogRecord) -> str:
        log_data = {
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "module": record.module,
            "function": record.funcName,
            "line": record.lineno,
        }
        
        # Add request ID if available (check app context first)
        try:
            from flask import has_app_context
            if has_app_context():
                if hasattr(g, 'request_id'):
                    log_data["request_id"] = g.request_id
                
                # Add user if available
                if hasattr(g, 'user_id'):
                    log_data["user"] = g.user_id
        except:
            pass  # Outside app context, skip
        
        # Add workflow_id if in extra
        if hasattr(record, 'workflow_id'):
            log_data["workflow_id"] = record.workflow_id
        
        # Add exception info if present
        if record.exc_info:
            log_data["exception"] = self.formatException(record.exc_info)
        
        # Add any extra fields
        for key, value in record.__dict__.items():
            if key not in ['name', 'msg', 'args', 'created', 'filename', 'funcName',
                          'levelname', 'levelno', 'lineno', 'module', 'msecs',
                          'message', 'pathname', 'process', 'processName', 'relativeCreated',
                          'thread', 'threadName', 'exc_info', 'exc_text', 'stack_info']:
                log_data[key] = value
        
        return json.dumps(log_data)


class TextFormatter(logging.Formatter):
    """Human-readable text formatter for development."""
    
    def __init__(self):
        super().__init__(
            fmt='%(asctime)s [%(levelname)s] %(name)s:%(funcName)s:%(lineno)d - %(message)s',
            datefmt='%Y-%m-%d %H:%M:%S'
        )
    
    def format(self, record: logging.LogRecord) -> str:
        # Add request ID to message if available
        if hasattr(g, 'request_id'):
            record.msg = f"[{g.request_id}] {record.msg}"
        return super().format(record)


def setup_logging(app) -> None:
    """
    Configure logging for the Flask application.
    
    Args:
        app: Flask application instance
    """
    # Remove default handlers
    root_logger = logging.getLogger()
    for handler in root_logger.handlers[:]:
        root_logger.removeHandler(handler)
    
    # Set log level
    log_level = getattr(logging, config.LOG_LEVEL, logging.INFO)
    root_logger.setLevel(log_level)
    
    # Create console handler
    console_handler = logging.StreamHandler()
    console_handler.setLevel(log_level)
    
    # Choose formatter based on config
    if config.LOG_FORMAT == 'json':
        formatter = JSONFormatter()
    else:
        formatter = TextFormatter()
    
    console_handler.setFormatter(formatter)
    root_logger.addHandler(console_handler)
    
    # Set levels for noisy loggers
    logging.getLogger('urllib3').setLevel(logging.WARNING)
    logging.getLogger('requests').setLevel(logging.WARNING)
    logging.getLogger('docker').setLevel(logging.WARNING)
    logging.getLogger('werkzeug').setLevel(logging.INFO)
    
    logger = logging.getLogger(__name__)
    logger.info(f"Logging configured: level={config.LOG_LEVEL}, format={config.LOG_FORMAT}")


def add_request_id_middleware(app) -> None:
    """
    Add request ID middleware to track requests across logs.
    
    Args:
        app: Flask application instance
    """
    @app.before_request
    def before_request():
        """Generate request ID for each request."""
        if config.ENABLE_REQUEST_ID:
            # Try to get request ID from header, otherwise generate one
            request_id = request.headers.get('X-Request-ID') or str(uuid.uuid4())
            g.request_id = request_id
            g.user_id = None  # Will be set by auth middleware if available


def get_logger(name: str) -> logging.Logger:
    """
    Get a logger instance with proper configuration.
    
    Args:
        name: Logger name (typically __name__)
    
    Returns:
        Configured logger instance
    """
    return logging.getLogger(name)

