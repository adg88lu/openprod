"""
Logging Service - log_request/response/access_event

Only previews/hashes, no blobs. Encrypted via logging_db connection.
"""
import uuid
import json
import hashlib
import logging
from datetime import datetime
from typing import Optional, Dict, Any, List
from logging_db import get_connection

logger = logging.getLogger(__name__)

MAX_PREVIEW_LEN = 512

def _truncate(text: str, max_len: int = MAX_PREVIEW_LEN) -> str:
    """Truncate text to preview length."""
    if not text:
        return ""
    return text[:max_len] + ("..." if len(text) > max_len else "")

def _hash_content(text: str) -> str:
    """SHA256 hash for integrity."""
    return hashlib.sha256(text.encode('utf-8')).hexdigest()[:16]

def log_request(user_id: str, model_id: Optional[str], input_text: str, 
                scopes: List[str], access_level: str = "user",
                input_type: str = "text", conversation_id: Optional[str] = None) -> str:
    """
    Log request, return request_id.
    
    Args:
        user_id: User identifier
        model_id: Model ID (nullable)
        input_text: Raw input (will be truncated)
        scopes: List of data scope keys (e.g. ["code:backend", "docs:compliance"])
        access_level: "user" | "admin"
        input_type: "text" | "image" | "file" | "workflow"
        conversation_id: Unique conversation identifier
    
    Returns:
        request_id (UUID)
    """
    conn = get_connection()
    cursor = conn.cursor()
    request_id = str(uuid.uuid4())
    input_preview = _truncate(input_text)
    scopes_json = json.dumps(scopes)
    
    # Simple logic to generate a title for new conversations
    title = None
    if not conversation_id:
        conversation_id = str(uuid.uuid4())
        title = _truncate(input_text, 50)
    
    cursor.execute('''
        INSERT INTO requests (id, user_id, model_id, conversation_id, title, input_preview, scopes_json, 
                             access_level, input_type, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ''', (request_id, user_id, model_id, conversation_id, title, input_preview, scopes_json,
          access_level, input_type, 'pending', datetime.utcnow().isoformat()))
    conn.commit()
    conn.close()
    
    logger.debug(f"📝 Logged request {request_id} (user={user_id}, model={model_id}, conv={conversation_id})")
    return request_id

def log_response(request_id: str, output_text: str, status: str = "ok",
                 token_usage: Optional[Dict[str, int]] = None, 
                 latency_ms: Optional[float] = None,
                 output_type: str = "text",
                 artefact_refs: Optional[List[str]] = None):
    """
    Log response for a request_id.
    
    Args:
        request_id: Request ID to link
        output_text: Raw output (will be truncated)
        status: "ok" | "error" | "timeout"
        token_usage: {"prompt_tokens": X, "completion_tokens": Y, "total_tokens": Z}
        latency_ms: Response latency in milliseconds
        output_type: "text" | "image_ref" | "video_ref" | "diff" | "pdf"
        artefact_refs: List of file paths/URLs for generated artefacts
    """
    conn = get_connection()
    cursor = conn.cursor()
    output_preview = _truncate(output_text)
    token_usage_json = json.dumps(token_usage) if token_usage else None
    artefact_refs_json = json.dumps(artefact_refs) if artefact_refs else None
    
    # Update request status
    cursor.execute('UPDATE requests SET status=? WHERE id=?', (status, request_id))
    
    # Insert response
    cursor.execute('''
        INSERT OR REPLACE INTO responses 
        (request_id, output_preview, output_type, token_usage_json, 
         latency_ms, status, artefact_refs_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ''', (request_id, output_preview, output_type, token_usage_json,
          latency_ms, status, artefact_refs_json, datetime.utcnow().isoformat()))
    conn.commit()
    conn.close()
    
    logger.debug(f"📤 Logged response for {request_id} (status={status}, tokens={token_usage})")

def log_access_event(user_id: str, model_id: Optional[str], scope_id: Optional[str],
                     action: str, reason: Optional[str] = None):
    """
    Log access event (granted/denied).
    
    Args:
        user_id: User identifier
        model_id: Model ID (nullable)
        scope_id: Scope ID (nullable)
        action: "granted" | "denied"
        reason: Optional reason for denial
    """
    conn = get_connection()
    cursor = conn.cursor()
    event_id = str(uuid.uuid4())
    
    cursor.execute('''
        INSERT INTO access_events (id, user_id, model_id, scope_id, action, reason, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    ''', (event_id, user_id, model_id, scope_id, action, reason, datetime.utcnow().isoformat()))
    conn.commit()
    conn.close()
    
    logger.debug(f"🔒 Access event: user={user_id}, model={model_id}, scope={scope_id}, action={action}")

