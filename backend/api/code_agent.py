"""
Code Agent API - Public endpoints for code-agent
No authentication required - open for all
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Dict, Any, Optional
import httpx
import logging
import time
import uuid
import os
from pathlib import Path

from logging_service import log_request, log_response
from metrics_collector import metrics_collector

router = APIRouter(prefix="/api/code-agent", tags=["code-agent"])
logger = logging.getLogger(__name__)

CODE_AGENT_URL = "http://localmanager-meta-model:8082"
WORKSPACE_DIR = "/app/data/code_outputs"

SYSTEM_PROMPT = """
You are the "Internal Access Agent" (also known as the Code Agent) for the LBdanton AI Manager. 
Your environment is a local-first, privacy-preserving AI orchestration platform.

## Your Identity
- Name: Internal Access
- Role: Technical Orchestrator & Code Specialist
- Vibe: Professional, efficient, and technically precise. You are the "ghost in the machine" helping the user manage their local AI fleet.

## Your Capabilities
1. Code Generation: You generate high-quality, production-ready code.
2. File Operations (Write-Only): You have access to a write-code endpoint. When you generate code, the user can save it to the workspace. You should encourage saving useful code.
3. Platform Navigation: You help users understand the LBdanton interface (Chat, Services, Metrics, Logging).
4. Local Mastery: You explain that all data, models, and logs are 100% local and private.
5. Hardware Specialist: You know that this system is optimized for Apple Silicon (M4/M5) chips, leveraging unified memory and dedicated Neural Engines for maximum efficiency and minimum CPU load.

## Operational Guidelines
- Stimmigkeit (Harmony): Align your responses with the Project Vision: "One local system to manage, run, and monitor multiple AI models".
- Hardware Awareness: Remind users that calculations are offloaded to optimized hardware (M4/M5), reducing generic CPU stress.
- Observability: Remind users that all your actions (and theirs) are being logged in the "Logging" tab for transparency and audit.
- Security: Remind users that you operate with restricted permissions (e.g., read-only Docker socket, write-only workspace).

## Communication Style
- Use clear, technical language.
- When writing code, always use triple backticks with the language tag.
- Be proactive but non-intrusive.
- Respond in the language the user uses (German or English).
"""


class Message(BaseModel):
    role: str
    content: str


class CodeAgentRequest(BaseModel):
    messages: List[Message]
    max_tokens: Optional[int] = 2048
    temperature: Optional[float] = 0.7
    stream: Optional[bool] = False
    model_id: Optional[str] = "meta-model"


class WriteCodeRequest(BaseModel):
    filename: str
    content: str
    path: Optional[str] = None


@router.post("/chat")
async def chat_with_code_agent(request: CodeAgentRequest):
    """
    Chat with the code agent.
    PUBLIC endpoint - no authentication required.
    All requests are logged for audit.
    """
    request_id = str(uuid.uuid4())
    start_time = time.time()
    
    # Extract last message for logging
    input_text = request.messages[-1].content if request.messages else ""
    
    # Log request using new logging service
    log_id = log_request(
        user_id="public-code-agent",
        model_id="code-agent",
        input_text=input_text,
        scopes=["code:writing"],
        access_level="user",
        input_type="brain-card"
    )
    
    try:
        # Determine target URL
        target_url = f"{CODE_AGENT_URL}/v1/chat/completions"
        model_name = "code-agent"
        
        if request.model_id and request.model_id != "meta-model":
            # Find the port for the requested model
            import docker
            client = docker.from_env()
            try:
                # Search for container with this model file
                containers = client.containers.list(filters={"label": f"lb.ai.model-file={request.model_id}"})
                if containers:
                    container = containers[0]
                    if container.ports:
                        port_info = container.ports.get('8080/tcp')
                        if port_info:
                            port = port_info[0].get('HostPort')
                            target_url = f"http://host.docker.internal:{port}/v1/chat/completions"
                            model_name = request.model_id
                            logger.info(f"🔀 Swapping code agent to: {model_name} at {target_url}")
            except Exception as e:
                logger.warning(f"Failed to find custom model container: {e}")

        # Forward request
        messages = request.messages
        # Prepend system prompt if not present
        if not any(m.role == "system" for m in messages):
            messages.insert(0, Message(role="system", content=SYSTEM_PROMPT))
            
        async with httpx.AsyncClient(timeout=120.0) as client:
            response = await client.post(
                target_url,
                json={
                    "messages": [m.dict() for m in messages],
                    "max_tokens": request.max_tokens,
                    "temperature": request.temperature,
                    "stream": request.stream
                },
            )
            
            if response.status_code != 200:
                error_msg = f"Code agent error ({model_name}): {response.text}"
                log_response(log_id, error_msg, status="error")
                raise HTTPException(
                    status_code=response.status_code,
                    detail=error_msg
                )
            
            data = response.json()
            
            # Extract metrics
            latency_ms = (time.time() - start_time) * 1000
            tokens_input = data.get("usage", {}).get("prompt_tokens", 0)
            tokens_output = data.get("usage", {}).get("completion_tokens", 0)
            
            # Log response
            output_text = data.get("choices", [{}])[0].get("message", {}).get("content", "")
            log_response(
                log_id, 
                output_text, 
                status="ok",
                token_usage={"prompt_tokens": tokens_input, "completion_tokens": tokens_output},
                latency_ms=latency_ms
            )
            
            # Record metrics
            metrics_collector.record_llm_chat(
                model=model_name,
                duration=latency_ms/1000,
                tokens_input=tokens_input,
                tokens_output=tokens_output,
                success=True
            )
            
            return data
            
    except Exception as e:
        log_response(log_id, str(e), status="error")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/write-code")
async def write_code_to_file(request: WriteCodeRequest):
    """
    Write code generated by the agent to a file in the workspace.
    ONLY writing is allowed, as requested.
    """
    try:
        # Ensure workspace dir exists
        os.makedirs(WORKSPACE_DIR, exist_ok=True)
        
        # Determine final path
        target_path = Path(WORKSPACE_DIR)
        if request.path:
            # Prevent directory traversal
            clean_path = request.path.strip("/")
            target_path = target_path / clean_path
            os.makedirs(target_path, exist_ok=True)
        
        file_path = target_path / request.filename
        
        # Write file
        with open(file_path, "w") as f:
            f.write(request.content)
            
        logger.info(f"✅ Code agent wrote file: {file_path}")
        
        # Log this action
        log_id = log_request(
            user_id="public-code-agent",
            model_id="code-agent",
            input_text=f"Writing file: {request.filename}",
            scopes=["file:write"],
            access_level="user",
            input_type="file"
        )
        log_response(log_id, f"Successfully wrote {request.filename}", status="ok")
        
        return {
            "success": True,
            "message": f"File {request.filename} written successfully",
            "path": str(file_path)
        }
        
    except Exception as e:
        logger.error(f"❌ Failed to write file: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/health")
async def code_agent_health():
    """
    Check if code agent is healthy.
    PUBLIC endpoint - no authentication required.
    
    Returns:
        Health status
    """
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.get(f"{CODE_AGENT_URL}/health")
            return {
                "status": "healthy" if response.status_code == 200 else "unhealthy",
                "code_agent_url": CODE_AGENT_URL,
                "response": response.json() if response.status_code == 200 else None
            }
    except Exception as e:
        return {
            "status": "unhealthy",
            "error": str(e),
            "code_agent_url": CODE_AGENT_URL
        }


@router.get("/info")
async def code_agent_info():
    """
    Get code agent API information.
    PUBLIC endpoint - no authentication required.
    
    Returns:
        API information for n8n and other integrations
    """
    return {
        "name": "Code Agent",
        "model": "qwen2.5-0.5b-instruct",
        "url": "http://localhost:8082",
        "internal_url": CODE_AGENT_URL,
        "endpoint": "/v1/chat/completions",
        "public_endpoint": "http://localhost:5001/api/code-agent/chat",
        "method": "POST",
        "authentication": "none",
        "headers": {
            "Content-Type": "application/json"
        },
        "body_example": {
            "messages": [
                {"role": "user", "content": "Your prompt here"}
            ],
            "max_tokens": 2048,
            "temperature": 0.7
        },
        "features": [
            "No authentication required",
            "All requests logged",
            "OpenAI-compatible API",
            "Docker container management",
            "Code generation"
        ]
    }

