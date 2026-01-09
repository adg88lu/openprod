"""
Request Logger - Logs every model request with full context
============================================================

CRITICAL: Every request through any model MUST be logged here.
This is the central audit point for all AI interactions.
"""

import json
import logging
import time
from datetime import datetime
from typing import Optional, List, Dict, Any
import uuid
from pathlib import Path

logger = logging.getLogger(__name__)


class RequestLogger:
    """
    Centralized request logger that captures every model interaction.
    
    Logs are structured with:
    - request_id: Unique identifier
    - user_id: Who made the request
    - model_id: Which model processed it
    - source_id: What data sources were accessed
    - timestamp: When it happened
    - input/output: What was sent/received
    - metrics: Tokens, latency, etc.
    - tags: Custom metadata for filtering
    """
    
    def __init__(self, log_dir: str = "/app/data/audit"):
        self.log_dir = Path(log_dir)
        self.log_dir.mkdir(parents=True, exist_ok=True)
        self.requests_log = self.log_dir / "requests.jsonl"
        self._ensure_log_file()
    
    def _ensure_log_file(self):
        """Ensure log file exists"""
        if not self.requests_log.exists():
            self.requests_log.touch()
    
    def log_request(
        self,
        request_id: str,
        user_id: str,
        model_id: Optional[str],
        input_text: str,
        scopes: List[str] = None,
        access_level: str = "user",
        input_type: str = "text",
        conversation_id: Optional[str] = None,
        workflow_id: Optional[str] = None,
        tags: Dict[str, Any] = None
    ) -> str:
        """
        Log a request before processing.
        
        Args:
            request_id: Unique request identifier
            user_id: User making the request
            model_id: Model to process request
            input_text: Input content (truncated for storage)
            scopes: Data scopes accessed
            access_level: User access level
            input_type: Type of input (text, image, file, workflow)
            conversation_id: Conversation context
            workflow_id: Workflow context
            tags: Additional metadata
        
        Returns:
            request_id for tracking
        """
        entry = {
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "type": "request",
            "request_id": request_id,
            "user_id": user_id,
            "model_id": model_id,
            "conversation_id": conversation_id,
            "workflow_id": workflow_id,
            "input": {
                "preview": input_text[:500] if input_text else None,
                "length": len(input_text) if input_text else 0,
                "type": input_type
            },
            "scopes": scopes or [],
            "access_level": access_level,
            "tags": tags or {},
            "status": "pending"
        }
        
        self._write_entry(entry)
        logger.info(f"📝 Request logged: {request_id} (user={user_id}, model={model_id})")
        
        return request_id
    
    def log_response(
        self,
        request_id: str,
        output_text: str,
        status: str = "ok",
        token_usage: Optional[Dict[str, int]] = None,
        latency_ms: Optional[float] = None,
        output_type: str = "text",
        error: Optional[str] = None,
        model_metadata: Dict[str, Any] = None
    ):
        """
        Log response after processing.
        
        Args:
            request_id: Original request ID
            output_text: Generated output
            status: Status (ok, error, timeout)
            token_usage: Token counts
            latency_ms: Processing time
            output_type: Type of output
            error: Error message if failed
            model_metadata: Additional model info
        """
        entry = {
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "type": "response",
            "request_id": request_id,
            "output": {
                "preview": output_text[:500] if output_text else None,
                "length": len(output_text) if output_text else 0,
                "type": output_type
            },
            "status": status,
            "metrics": {
                "latency_ms": latency_ms,
                "tokens": token_usage or {}
            },
            "error": error,
            "model_metadata": model_metadata or {}
        }
        
        self._write_entry(entry)
        logger.info(f"📥 Response logged: {request_id} (status={status}, latency={latency_ms}ms)")
    
    def log_data_access(
        self,
        request_id: str,
        source_ids: List[str],
        files_accessed: List[str] = None,
        access_type: str = "read"
    ):
        """
        Log data source access.
        
        Args:
            request_id: Request identifier
            source_ids: Data source IDs accessed
            files_accessed: Specific files accessed
            access_type: Type of access (read, write)
        """
        entry = {
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "type": "data_access",
            "request_id": request_id,
            "source_ids": source_ids,
            "files_accessed": files_accessed or [],
            "access_type": access_type
        }
        
        self._write_entry(entry)
        logger.info(f"📁 Data access logged: {request_id} (sources={len(source_ids)})")
    
    def _write_entry(self, entry: Dict[str, Any]):
        """Write entry to JSONL log file"""
        try:
            with open(self.requests_log, "a") as f:
                f.write(json.dumps(entry) + "\n")
        except Exception as e:
            logger.error(f"Failed to write log entry: {e}")
    
    def get_stats(self) -> Dict[str, Any]:
        """Get logging statistics"""
        try:
            line_count = sum(1 for _ in open(self.requests_log))
            return {
                "total_entries": line_count,
                "log_file": str(self.requests_log),
                "log_size_bytes": self.requests_log.stat().st_size
            }
        except Exception as e:
            logger.error(f"Failed to get stats: {e}")
            return {"error": str(e)}


# Global instance
request_logger = RequestLogger()

