"""
Models API - Model registry and management
==========================================

Lists, installs, and manages AI models.
"""

from fastapi import APIRouter, HTTPException, Depends
from typing import List, Dict, Any
import logging

from api.auth import verify_token
from registry.model_registry import model_registry

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("")
async def get_models(user: dict = Depends(verify_token)):
    """
    Get all available models from registry.
    
    Returns:
        {
            "models": [
                {
                    "id": "model-id",
                    "name": "Model Name",
                    "type": "llm",
                    "status": "approved",
                    "manifest_path": "...",
                    "data_sources": ["source-1"],
                    "tags": ["tag1", "tag2"]
                }
            ],
            "summary": {
                "total": 10,
                "approved": 8,
                "generated": 2
            }
        }
    """
    models = model_registry.list_models()
    
    # Count by status
    approved = sum(1 for m in models if m.get("status") == "approved")
    generated = sum(1 for m in models if m.get("status") == "generated")
    
    return {
        "models": models,
        "summary": {
            "total": len(models),
            "approved": approved,
            "generated": generated
        }
    }


@router.get("/{model_id}")
async def get_model(model_id: str, user: dict = Depends(verify_token)):
    """Get specific model details"""
    model = model_registry.get_model(model_id)
    
    if not model:
        raise HTTPException(status_code=404, detail=f"Model not found: {model_id}")
    
    return model


@router.get("/{model_id}/manifest")
async def get_model_manifest(model_id: str, user: dict = Depends(verify_token)):
    """Get model manifest with full metadata"""
    manifest = model_registry.get_model_manifest(model_id)
    
    if not manifest:
        raise HTTPException(status_code=404, detail=f"Model manifest not found: {model_id}")
    
    return manifest

