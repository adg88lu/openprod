"""
Admin API - Administrative endpoints
=====================================

Meta-model management, system configuration, audit access.
"""

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import Dict, Any
import logging

from api.auth import verify_token
from services.meta_model_service import meta_model_service
from audit.request_logger import request_logger
from audit.audit_service import audit_service
from services.security_service import security_service

logger = logging.getLogger(__name__)

router = APIRouter()


def require_admin(user: dict = Depends(verify_token)) -> dict:
    """Require admin access level"""
    if user.get("access_level") != "admin" and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return user


class MetaModelCommand(BaseModel):
    action: str
    model_spec: Dict[str, Any] = None
    container_id: str = None


@router.get("/meta-model/status")
async def get_meta_model_status(user: dict = Depends(require_admin)):
    """Get meta-model status"""
    return meta_model_service.get_status()


@router.post("/meta-model/command")
async def execute_meta_command(
    command: MetaModelCommand,
    user: dict = Depends(require_admin)
):
    """
    Execute a meta-model command.
    
    Request:
        {
            "action": "create_container",
            "model_spec": {
                "model_id": "qwen/qwen2.5-7b",
                "model_path": "/host/Models/qwen-7b.gguf",
                "port": 9100
            }
        }
    
    OR
    
        {
            "action": "stop_container",
            "container_id": "abc123"
        }
    """
    command_dict = command.dict()
    result = meta_model_service.process_command(command_dict)
    
    if not result.get("success"):
        raise HTTPException(status_code=500, detail=result.get("error", "Command failed"))
    
    return result


@router.get("/audit/stats")
async def get_audit_stats(user: dict = Depends(require_admin)):
    """Get audit statistics"""
    request_stats = request_logger.get_stats()
    audit_stats = audit_service.get_stats()
    
    return {
        "request_log": request_stats,
        "audit_log": audit_stats
    }


@router.get("/system/info")
async def get_system_info(user: dict = Depends(require_admin)):
    """Get system information"""
    import platform
    import sys
    
    return {
        "platform": platform.system(),
        "platform_version": platform.version(),
        "python_version": sys.version,
        "architecture": platform.machine()
    }

