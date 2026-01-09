"""
Audit Service - EU AI Act Compliance
=====================================

Based on docker-ai-manager copy 2 audit_logger.py
Logs all AI interactions for compliance and traceability.
"""

import json
import logging
from datetime import datetime
from pathlib import Path
from typing import Dict, Any, Optional, List

logger = logging.getLogger(__name__)


class AuditService:
    """
    Centralized audit logger for compliance and data flow tracking.
    Writes structured JSON logs to JSONL format.
    """
    
    def __init__(self, log_file: str = "/app/data/audit/audit.log"):
        self.log_file = Path(log_file)
        self.log_file.parent.mkdir(parents=True, exist_ok=True)
        self._ensure_log_file()
    
    def _ensure_log_file(self):
        """Ensure audit log file exists"""
        if not self.log_file.exists():
            self.log_file.touch()
    
    def log_chat_interaction(
        self,
        request_id: str,
        user_id: str,
        model: Optional[str],
        input_messages: list,
        output_content: Optional[str],
        output_reasoning: Optional[str],
        tokens_input: int,
        tokens_output: int,
        latency_ms: float,
        source_ids: Optional[list] = None,
        workflow_id: Optional[str] = None,
        consent_id: Optional[str] = None,
        legal_basis: Optional[str] = None,
        error: Optional[str] = None,
        **kwargs
    ):
        """
        Log a chat interaction to audit log.
        
        Args:
            request_id: Unique request identifier
            user_id: User who made the request
            model: Model used for generation
            input_messages: List of input messages
            output_content: Generated content
            output_reasoning: Generated reasoning (if any)
            tokens_input: Input tokens used
            tokens_output: Output tokens generated
            latency_ms: Request latency in milliseconds
            source_ids: List of source document IDs
            workflow_id: Workflow ID if triggered from workflow
            consent_id: GDPR consent identifier
            legal_basis: Legal basis for processing
            error: Error message if request failed
            **kwargs: Additional fields
        """
        entry = {
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "type": "chat",
            "request_id": request_id,
            "user_id": user_id,
            "model": model,
            "workflow_id": workflow_id,
            "input": {
                "messages": input_messages,
                "message_count": len(input_messages)
            },
            "output": {
                "content": output_content,
                "reasoning": output_reasoning,
                "has_reasoning": bool(output_reasoning)
            },
            "metrics": {
                "tokens_input": tokens_input,
                "tokens_output": tokens_output,
                "tokens_total": tokens_input + tokens_output,
                "latency_ms": round(latency_ms, 2)
            },
            "provenance": {
                "source_ids": source_ids or [],
                "workflow_id": workflow_id
            },
            "compliance": {
                "consent_id": consent_id,
                "legal_basis": legal_basis
            },
            "error": error,
            **kwargs
        }
        
        self._write_entry(entry)
    
    def log_workflow_execution(
        self,
        request_id: str,
        user_id: str,
        workflow_id: str,
        input_payload: Dict[str, Any],
        output_response: Optional[Dict[str, Any]],
        duration_seconds: float,
        success: bool,
        error: Optional[str] = None,
        **kwargs
    ):
        """Log workflow execution"""
        entry = {
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "type": "workflow",
            "request_id": request_id,
            "user_id": user_id,
            "workflow_id": workflow_id,
            "input": input_payload,
            "output": output_response,
            "metrics": {
                "duration_seconds": round(duration_seconds, 2)
            },
            "success": success,
            "error": error,
            **kwargs
        }
        
        self._write_entry(entry)
    
    def _write_entry(self, entry: Dict[str, Any]):
        """Write entry to JSONL audit log"""
        try:
            with open(self.log_file, "a") as f:
                f.write(json.dumps(entry) + "\n")
        except Exception as e:
            logger.error(f"Failed to write audit entry: {e}")
    
    def flush(self):
        """Flush any pending writes"""
        pass  # JSONL writes are atomic, no buffering needed
    
    def get_stats(self) -> Dict[str, Any]:
        """Get audit statistics"""
        try:
            if not self.log_file.exists():
                return {"total_entries": 0}
            
            line_count = sum(1 for _ in open(self.log_file))
            return {
                "total_entries": line_count,
                "log_file": str(self.log_file),
                "log_size_bytes": self.log_file.stat().st_size
            }
        except Exception as e:
            logger.error(f"Failed to get stats: {e}")
            return {"error": str(e)}


# Global instance
audit_service = AuditService()

