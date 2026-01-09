"""
Audit API - Endpoints for viewing audit logs
"""

from fastapi import APIRouter, Query
from typing import List, Optional
import json
import os
from datetime import datetime

router = APIRouter(prefix="/api/audit", tags=["audit"])

AUDIT_LOG_PATH = "/app/data/audit/requests.jsonl"


@router.get("/logs")
async def get_audit_logs(
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    model_id: Optional[str] = None,
    user_id: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None
):
    """
    Get audit logs.
    PUBLIC endpoint - no authentication required.
    
    Args:
        limit: Maximum number of logs to return
        offset: Number of logs to skip
        model_id: Filter by model ID
        user_id: Filter by user ID
        start_date: Filter by start date (ISO format)
        end_date: Filter by end date (ISO format)
        
    Returns:
        List of audit logs
    """
    logs = []
    
    # Check if audit log file exists
    if not os.path.exists(AUDIT_LOG_PATH):
        return {"logs": [], "total": 0, "limit": limit, "offset": offset}
    
    try:
        # Read all logs
        with open(AUDIT_LOG_PATH, 'r') as f:
            for line in f:
                if line.strip():
                    try:
                        log = json.loads(line)
                        
                        # Apply filters
                        if model_id and log.get("model_id") != model_id:
                            continue
                        if user_id and log.get("user_id") != user_id:
                            continue
                        if start_date:
                            log_time = datetime.fromisoformat(log.get("timestamp", ""))
                            if log_time < datetime.fromisoformat(start_date):
                                continue
                        if end_date:
                            log_time = datetime.fromisoformat(log.get("timestamp", ""))
                            if log_time > datetime.fromisoformat(end_date):
                                continue
                        
                        logs.append(log)
                    except json.JSONDecodeError:
                        continue
        
        # Sort by timestamp (newest first)
        logs.sort(key=lambda x: x.get("timestamp", ""), reverse=True)
        
        # Apply pagination
        total = len(logs)
        paginated_logs = logs[offset:offset + limit]
        
        return {
            "logs": paginated_logs,
            "total": total,
            "limit": limit,
            "offset": offset
        }
        
    except Exception as e:
        return {
            "logs": [],
            "total": 0,
            "limit": limit,
            "offset": offset,
            "error": str(e)
        }


@router.get("/stats")
async def get_audit_stats():
    """
    Get audit statistics.
    PUBLIC endpoint - no authentication required.
    
    Returns:
        Statistics about audit logs
    """
    if not os.path.exists(AUDIT_LOG_PATH):
        return {
            "total_requests": 0,
            "unique_models": 0,
            "unique_users": 0,
            "total_tokens": 0,
            "avg_latency_ms": 0
        }
    
    try:
        logs = []
        with open(AUDIT_LOG_PATH, 'r') as f:
            for line in f:
                if line.strip():
                    try:
                        logs.append(json.loads(line))
                    except json.JSONDecodeError:
                        continue
        
        if not logs:
            return {
                "total_requests": 0,
                "unique_models": 0,
                "unique_users": 0,
                "total_tokens": 0,
                "avg_latency_ms": 0
            }
        
        models = set(log.get("model_id") for log in logs if log.get("model_id"))
        users = set(log.get("user_id") for log in logs if log.get("user_id"))
        total_tokens = sum(log.get("total_tokens", 0) for log in logs)
        latencies = [log.get("latency_ms", 0) for log in logs if log.get("latency_ms")]
        avg_latency = sum(latencies) / len(latencies) if latencies else 0
        
        return {
            "total_requests": len(logs),
            "unique_models": len(models),
            "unique_users": len(users),
            "total_tokens": total_tokens,
            "avg_latency_ms": round(avg_latency, 2)
        }
        
    except Exception as e:
        return {
            "total_requests": 0,
            "unique_models": 0,
            "unique_users": 0,
            "total_tokens": 0,
            "avg_latency_ms": 0,
            "error": str(e)
        }

