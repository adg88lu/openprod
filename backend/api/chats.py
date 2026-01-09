from fastapi import APIRouter, HTTPException, Depends, Query
from typing import Optional, List, Dict, Any
import logging
from api.auth import verify_token
from logging_db import get_connection

router = APIRouter(prefix="/api/chats", tags=["chats"])
logger = logging.getLogger(__name__)

@router.get("/list")
async def list_conversations(
    limit: int = Query(20, ge=1, le=100),
    user_id: Optional[str] = None,
    user: dict = Depends(verify_token)
):
    """
    List conversations with access control.
    """
    try:
        is_admin = user.get("access_level") == "admin" or user.get("role") == "admin"
        username = user.get("username")
        
        # Access control: non-admins can only see their own conversations
        if not is_admin:
            user_id = username
        
        conn = get_connection()
        cursor = conn.cursor()
        
        # We group requests by conversation_id to get the list of conversations
        query = """
            SELECT 
                conversation_id, 
                user_id, 
                MAX(created_at) as updated_at, 
                MIN(created_at) as created_at,
                MAX(title) as title,
                MAX(model_id) as model
            FROM requests
            WHERE conversation_id IS NOT NULL
        """
        params = []
        
        if user_id:
            query += " AND user_id = ?"
            params.append(user_id)
            
        query += """
            GROUP BY conversation_id
            ORDER BY updated_at DESC
            LIMIT ?
        """
        params.append(limit)
        
        cursor.execute(query, params)
        rows = cursor.fetchall()
        conn.close()
        
        conversations = []
        for row in rows:
            conversations.append({
                "conversation_id": row["conversation_id"],
                "user_id": row["user_id"],
                "updated_at": row["updated_at"],
                "created_at": row["created_at"],
                "title": row["title"] or "New Conversation",
                "model": row["model"]
            })
            
        return {
            "conversations": conversations,
            "count": len(conversations),
            "access_level": user.get("access_level", "user")
        }
    except Exception as e:
        logger.error(f"Error listing conversations: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("")
async def get_conversation(
    conversation_id: Optional[str] = None,
    user: dict = Depends(verify_token)
):
    """
    Retrieve a conversation with all messages.
    If no conversation_id, return the latest one for the user.
    """
    try:
        username = user.get("username")
        is_admin = user.get("access_level") == "admin" or user.get("role") == "admin"
        
        conn = get_connection()
        cursor = conn.cursor()
        
        if not conversation_id:
            # Get latest conversation_id for this user
            cursor.execute("""
                SELECT conversation_id 
                FROM requests 
                WHERE user_id = ? AND conversation_id IS NOT NULL
                ORDER BY created_at DESC 
                LIMIT 1
            """, (username,))
            row = cursor.fetchone()
            if not row:
                conn.close()
                return {"messages": [], "conversation_id": None}
            conversation_id = row["conversation_id"]
            
        # Get all messages for this conversation
        # We join requests and responses
        cursor.execute("""
            SELECT 
                r.id as request_id,
                r.user_id,
                r.created_at as timestamp,
                r.input_preview as user_content,
                res.output_preview as assistant_content,
                res.latency_ms,
                res.token_usage_json,
                r.model_id as model
            FROM requests r
            LEFT JOIN responses res ON r.id = res.request_id
            WHERE r.conversation_id = ?
            ORDER BY r.created_at ASC
        """, (conversation_id,))
        
        rows = cursor.fetchall()
        conn.close()
        
        messages = []
        for row in rows:
            # Add user message
            messages.append({
                "role": "user",
                "content": row["user_content"],
                "timestamp": row["timestamp"]
            })
            
            # Add assistant message if response exists
            if row["assistant_content"]:
                import json
                usage = {}
                try:
                    if row["token_usage_json"]:
                        usage = json.loads(row["token_usage_json"])
                except:
                    pass
                    
                messages.append({
                    "role": "assistant",
                    "content": row["assistant_content"],
                    "timestamp": row["timestamp"],
                    "latency_ms": row["latency_ms"],
                    "tokens_input": usage.get("prompt_tokens"),
                    "tokens_output": usage.get("completion_tokens"),
                })
        
        return {
            "conversation_id": conversation_id,
            "messages": messages
        }
        
    except Exception as e:
        logger.error(f"Error getting conversation: {e}")
        raise HTTPException(status_code=500, detail=str(e))

