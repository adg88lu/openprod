"""
n8n Admin API - Setup and management endpoints
"""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
import logging
from typing import Dict, Any

from services.n8n_setup import setup_n8n
from api.auth import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/n8n", tags=["n8n"])


class N8nSetupResponse(BaseModel):
    success: bool
    message: str
    credential_id: str | None = None
    workflow_id: str | None = None
    credential_name: str | None = None
    workflow_name: str | None = None
    error: str | None = None


@router.post("/setup", response_model=N8nSetupResponse)
async def trigger_n8n_setup(current_user: Dict[str, Any] = Depends(get_current_user)):
    """
    Manually trigger n8n setup.
    
    Creates:
    - OpenAI Credential (if not exists)
    - AI Agent Workflow (if not exists)
    
    Requires: Admin role
    """
    # Check if user is admin
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    
    try:
        logger.info(f"Manual n8n setup triggered by {current_user.get('username')}")
        result = setup_n8n()
        
        if result.get("success"):
            return N8nSetupResponse(
                success=True,
                message="n8n setup complete",
                credential_id=result.get("credential_id"),
                workflow_id=result.get("workflow_id"),
                credential_name=result.get("credential_name"),
                workflow_name=result.get("workflow_name")
            )
        else:
            return N8nSetupResponse(
                success=False,
                message="n8n setup failed",
                error=result.get("error", "Unknown error")
            )
            
    except Exception as e:
        logger.error(f"Failed to setup n8n: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=f"n8n setup error: {str(e)}"
        )


@router.get("/health")
async def n8n_health():
    """
    Check if n8n is reachable.
    """
    try:
        import requests
        import os
        
        n8n_url = os.getenv('N8N_BASE_URL', 'http://n8n:5678')
        response = requests.get(f"{n8n_url}/healthz", timeout=5)
        
        if response.status_code == 200:
            return {"status": "ok", "n8n_url": n8n_url}
        else:
            return {"status": "error", "message": f"n8n returned {response.status_code}"}
            
    except Exception as e:
        return {"status": "error", "message": str(e)}

