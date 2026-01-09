"""
LLM API - Chat and model interaction endpoints
===============================================

Based on existing projects, with comprehensive request logging.
Every request through this API is logged for audit and compliance.
"""

from fastapi import APIRouter, HTTPException, Depends, Request
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
import logging
import time
import uuid
import requests

from api.auth import verify_token
from audit.request_logger import request_logger
from audit.audit_service import audit_service
from registry.model_registry import model_registry
from logging_service import log_request, log_response
from metrics_collector import metrics_collector

logger = logging.getLogger(__name__)

router = APIRouter()


class Message(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    messages: List[Message]
    model: Optional[str] = None
    model_port: Optional[int] = None  # Port of selected GGUF model
    temperature: float = 0.7
    max_tokens: int = -1
    stream: bool = False
    conversation_id: Optional[str] = None
    document_path: Optional[str] = None
    system_prompt: Optional[str] = None
    source: Optional[str] = "chat" # identifying the source (chat, n8n, api, etc.)


class ChatResponse(BaseModel):
    id: str
    object: str
    created: int
    model: str
    choices: List[Dict[str, Any]]
    usage: Dict[str, int]
    request_id: str


@router.post("/chat", response_model=ChatResponse)
async def chat(
    request_data: ChatRequest,
    request: Request,
    user: dict = Depends(verify_token)
):
    """
    Chat with a model.
    
    CRITICAL: This endpoint logs every request for audit compliance.
    
    Request matches OpenAI format for n8n compatibility:
        {
            "messages": [{"role": "user", "content": "Hello"}],
            "model": "model-id",
            "temperature": 0.7,
            "max_tokens": -1
        }
    
    Response in OpenAI format:
        {
            "id": "chatcmpl-...",
            "object": "chat.completion",
            "created": 1234567890,
            "model": "model-id",
            "choices": [{
                "index": 0,
                "message": {"role": "assistant", "content": "..."},
                "finish_reason": "stop"
            }],
            "usage": {
                "prompt_tokens": 10,
                "completion_tokens": 20,
                "total_tokens": 30
            }
        }
    """
    start_time = time.time()
    request_id = getattr(request.state, "request_id", str(uuid.uuid4()))
    user_id = user.get("username", "unknown")
    
    # Validate messages
    if not request_data.messages:
        raise HTTPException(status_code=400, detail="messages array required")
    
    # Get model info
    model_id = request_data.model or "default"
    model_info = model_registry.get_model(model_id)
    
    if not model_info:
        logger.warning(f"Model not found in registry: {model_id}")
        model_info = {"id": model_id, "url": None}
    
    # Log request (CRITICAL: every model request must be logged)
    input_text = "\n".join([f"{m.role}: {m.content}" for m in request_data.messages])
    scopes = []
    if request_data.document_path:
        scopes.append(f"document:{request_data.document_path}")
    
    # Detect source from user-agent or other headers
    request_source = request_data.source or "api"
    user_agent = request.headers.get("user-agent", "").lower()
    if "n8n" in user_agent:
        request_source = "n8n"
    elif "mozilla" in user_agent: # Browser
        if not request_data.source:
            request_source = "chat-interface"

    # New logging service
    log_id = log_request(
        user_id=user_id,
        model_id=model_id,
        input_text=input_text,
        scopes=scopes,
        access_level=user.get("access_level", "user"),
        input_type=request_source,
        conversation_id=request_data.conversation_id
    )
    
    # Existing request_logger (for compatibility)
    request_logger.log_request(
        request_id=request_id,
        user_id=user_id,
        model_id=model_id,
        input_text=input_text,
        scopes=scopes,
        access_level=user.get("access_level", "user"),
        input_type="text",
        conversation_id=request_data.conversation_id,
        tags={
            "temperature": request_data.temperature,
            "max_tokens": request_data.max_tokens,
            "has_system_prompt": bool(request_data.system_prompt)
        }
    )
    
    # Prepare messages for the model
    messages = [{"role": m.role, "content": m.content} for m in request_data.messages]
    
    # Handle document context if path is provided
    if request_data.document_path:
        try:
            from api.documents import DATA_DIR
            safe_path = os.path.normpath(request_data.document_path).lstrip("/")
            full_path = os.path.join(DATA_DIR, safe_path)
            
            if os.path.exists(full_path) and os.path.isfile(full_path):
                with open(full_path, 'r', encoding='utf-8') as f:
                    doc_content = f.read(50 * 1024) # Limit to 50KB for context
                    context_msg = f"CONTEXT FROM FILE ({request_data.document_path}):\n\n{doc_content}\n\nEND OF CONTEXT."
                    
                    # Insert at the beginning (after system prompt if exists)
                    if messages and messages[0]["role"] == "system":
                        messages[0]["content"] += f"\n\n{context_msg}"
                    else:
                        messages.insert(0, {"role": "system", "content": context_msg})
                    logger.info(f"Inserted document context from {request_data.document_path}")
        except Exception as e:
            logger.warning(f"Failed to load document context: {e}")

    try:
        # Use model port if provided, otherwise find first running container
        if request_data.model_port:
            model_url = f"http://host.docker.internal:{request_data.model_port}/v1"
            logger.info(f"Using selected GGUF model on port {request_data.model_port}")
        else:
            # Find first running GGUF container
            import docker
            docker_client = docker.from_env()
            
            try:
                containers = docker_client.containers.list(filters={"label": "lb.ai.gguf-model=true"})
                if containers:
                    # Use first running container
                    container = containers[0]
                    # Get port mapping
                    ports = container.ports.get('8080/tcp', [])
                    if ports:
                        host_port = ports[0].get('HostPort')
                        model_url = f"http://host.docker.internal:{host_port}/v1"
                        running_model = container.labels.get('lb.ai.model-file', 'unknown')
                        logger.info(f"Using running GGUF model: {running_model} at {model_url}")
                    else:
                        raise Exception("Container found but no port mapping")
                else:
                    raise Exception("No running GGUF models found. Select a model from the dropdown to start it.")
            except docker.errors.DockerException as e:
                raise Exception(f"Docker error: {str(e)}")
        
        # Prepare request for OpenAI-compatible endpoint
        llm_request = {
            "messages": messages,
            "temperature": request_data.temperature,
            "max_tokens": request_data.max_tokens,
            "stream": False
        }
        
        # Call LLM service
        logger.info(f"Calling GGUF model: {model_url}/chat/completions")
        response = requests.post(
            f"{model_url}/chat/completions",
            json=llm_request,
            timeout=300
        )
        
        response.raise_for_status()
        llm_response = response.json()
        
        # Extract response content
        content = llm_response.get("choices", [{}])[0].get("message", {}).get("content", "")
        usage = llm_response.get("usage", {})
        
        # Calculate latency
        latency_ms = (time.time() - start_time) * 1000
        
        # New logging service response
        log_response(
            log_id,
            content,
            status="ok",
            token_usage=usage,
            latency_ms=latency_ms
        )
        
        # New metrics collector
        metrics_collector.record_llm_chat(
            model=model_id,
            duration=latency_ms/1000,
            tokens_input=usage.get("prompt_tokens", 0),
            tokens_output=usage.get("completion_tokens", 0),
            success=True
        )
        
        # Log response (compatibility)
        request_logger.log_response(
            request_id=request_id,
            output_text=content,
            status="ok",
            token_usage=usage,
            latency_ms=latency_ms,
            output_type="text",
            model_metadata={"model_id": model_id}
        )
        
        # Log to audit (for compliance)
        audit_service.log_chat_interaction(
            request_id=request_id,
            user_id=user_id,
            model=model_id,
            input_messages=[{"role": m.role, "content": m.content} for m in request_data.messages],
            output_content=content,
            output_reasoning=None,
            tokens_input=usage.get("prompt_tokens", 0),
            tokens_output=usage.get("completion_tokens", 0),
            latency_ms=latency_ms,
            source_ids=scopes,
            conversation_id=request_data.conversation_id
        )
        
        # Return OpenAI-compatible response with request_id
        return {
            **llm_response,
            "request_id": request_id
        }
        
    except requests.exceptions.RequestException as e:
        latency_ms = (time.time() - start_time) * 1000
        error_msg = str(e)
        
        # New logging service error
        log_response(log_id, error_msg, status="error", latency_ms=latency_ms)
        
        # New metrics collector error
        metrics_collector.record_llm_chat(
            model=model_id,
            duration=latency_ms/1000,
            tokens_input=0,
            tokens_output=0,
            success=False,
            error_type="RequestException"
        )
        
        # Log error (compatibility)
        request_logger.log_response(
            request_id=request_id,
            output_text="",
            status="error",
            latency_ms=latency_ms,
            error=error_msg
        )
        
        logger.error(f"LLM service error: {error_msg}")
        raise HTTPException(status_code=503, detail=f"LLM service unavailable: {error_msg}")
    
    except Exception as e:
        latency_ms = (time.time() - start_time) * 1000
        error_msg = str(e)
        
        # New logging service error
        log_response(log_id, error_msg, status="error", latency_ms=latency_ms)
        
        # New metrics collector error
        metrics_collector.record_llm_chat(
            model=model_id,
            duration=latency_ms/1000,
            tokens_input=0,
            tokens_output=0,
            success=False,
            error_type="GeneralException"
        )
        
        # Log error (compatibility)
        request_logger.log_response(
            request_id=request_id,
            output_text="",
            status="error",
            latency_ms=latency_ms,
            error=error_msg
        )
        
        logger.error(f"Chat error: {error_msg}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Chat failed: {error_msg}")


@router.post("/load")
async def load_model(request_data: Dict[str, Any], user: dict = Depends(verify_token)):
    """
    Load a model (start its container).
    Bridges to gguf_models.start_gguf_model.
    """
    from api.gguf_models import start_gguf_model, StartModelRequest
    
    model_id = request_data.get("model_id")
    model_path = request_data.get("model_path")
    
    if not model_id:
        raise HTTPException(status_code=400, detail="model_id required")
        
    # If model_id is not a gguf file, try to find it
    filename = model_id
    if not filename.endswith(".gguf"):
        if model_path:
            filename = os.path.basename(model_path)
        else:
            # Try to find in models dir
            from api.gguf_models import MODELS_DIR
            if os.path.exists(MODELS_DIR):
                for f in os.listdir(MODELS_DIR):
                    if f.startswith(model_id) and f.endswith(".gguf"):
                        filename = f
                        break
    
    try:
        request = StartModelRequest(filename=filename)
        result = await start_gguf_model(request)
        return {"success": True, **result}
    except Exception as e:
        logger.error(f"Failed to load model: {e}")
        return {"success": False, "error": str(e)}

@router.post("/unload")
async def unload_model(request_data: Dict[str, Any], user: dict = Depends(verify_token)):
    """
    Unload a model (stop its container).
    """
    from api.gguf_models import stop_gguf_model
    
    container_name = request_data.get("container_name")
    model_id = request_data.get("model_id")
    
    if not container_name:
        if model_id:
            # Try to derive container name
            model_name = model_id.replace('.gguf', '').replace('_', '-').replace('.', '-').lower()
            container_name = f"gguf-{model_name}"
        else:
            raise HTTPException(status_code=400, detail="container_name or model_id required")
            
    try:
        result = await stop_gguf_model(container_name)
        return {"success": True, **result}
    except Exception as e:
        logger.error(f"Failed to unload model: {e}")
        return {"success": False, "error": str(e)}

@router.get("/models")
async def list_models(user: dict = Depends(verify_token)):
    """
    List available models.
    
    Returns:
        {
            "data": [...],   # For frontend compatibility
            "models": [...]  # For other services
        }
    """
    models = model_registry.list_models()
    return {"data": models, "models": models}


@router.get("/health")
async def health_check():
    """Health check for LLM service"""
    # Check if default LLM service is available
    try:
        response = requests.get("http://host.docker.internal:8081/health", timeout=5)
        if response.status_code == 200:
            return {"status": "healthy", "llm_service": "available"}
    except:
        pass
    
    return {"status": "degraded", "llm_service": "unavailable"}

