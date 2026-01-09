from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
import os
from typing import Optional
from api.auth import verify_token
import logging

router = APIRouter(prefix="/api/documents", tags=["Documents"])
logger = logging.getLogger(__name__)

# Base path for documents (mapping to the data folder)
DATA_DIR = "/app/data"

class ReadDocumentRequest(BaseModel):
    path: str

@router.post("/read")
async def read_document(request: ReadDocumentRequest, user: dict = Depends(verify_token)):
    """
    Read a document or list files in a directory within the data folder.
    This allows giving the model specific context from local data.
    """
    try:
        # Resolve path - stay within DATA_DIR
        safe_path = os.path.normpath(request.path).lstrip("/")
        full_path = os.path.join(DATA_DIR, safe_path)
        
        if not os.path.exists(full_path):
            # Try prepending /app/data if not already there
            if not full_path.startswith(DATA_DIR):
                full_path = os.path.join(DATA_DIR, safe_path)
            
            if not os.path.exists(full_path):
                raise HTTPException(status_code=404, detail=f"Path not found: {request.path}")

        if os.path.isdir(full_path):
            # List files if it's a directory
            files = os.listdir(full_path)
            return {
                "path": request.path,
                "type": "directory",
                "files": files,
                "count": len(files)
            }
        
        # Read file if it's a file
        size = os.path.getsize(full_path)
        
        # Simple text reading for now
        try:
            with open(full_path, 'r', encoding='utf-8') as f:
                # Read first 100KB to avoid memory issues
                content = f.read(100 * 1024)
                truncated = size > 100 * 1024
        except UnicodeDecodeError:
            return {
                "path": request.path,
                "type": "file",
                "size": size,
                "is_binary": True,
                "message": "Cannot read binary file as text"
            }

        return {
            "path": request.path,
            "type": "file",
            "size": size,
            "content": content,
            "truncated": truncated,
            "is_binary": False
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error reading document: {e}")
        raise HTTPException(status_code=500, detail=str(e))

