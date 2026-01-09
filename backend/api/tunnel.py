from fastapi import APIRouter, HTTPException, Depends
import subprocess
import os
import json
import logging
import socket
from typing import Optional
from pydantic import BaseModel

router = APIRouter(prefix="/api/tunnel", tags=["tunnel"])
logger = logging.getLogger(__name__)

# Cache für aktive Tunnel
# Format: { port: { "url": "...", "process": subprocess.Popen } }
active_tunnels = {}

class TunnelRequest(BaseModel):
    port: int
    target_ip: Optional[str] = None
    label: Optional[str] = None

def is_ngrok_installed():
    try:
        subprocess.run(["ngrok", "--version"], capture_output=True, check=True)
        return True
    except (subprocess.CalledProcessError, FileNotFoundError):
        return False

class TokenRequest(BaseModel):
    token: str

@router.post("/authtoken")
async def set_authtoken(request: TokenRequest):
    """
    Setzt den ngrok authtoken.
    """
    try:
        subprocess.run(["ngrok", "config", "add-authtoken", request.token], check=True)
        return {"success": True}
    except Exception as e:
        logger.error(f"Failed to set ngrok authtoken: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/start")
async def start_tunnel(request: TunnelRequest):
    """
    Startet einen ngrok-Tunnel für einen bestimmten Port.
    """
    if not is_ngrok_installed():
        raise HTTPException(status_code=500, detail="ngrok is not installed on the host system.")

    if request.port in active_tunnels:
        # Prüfe ob der Prozess noch läuft
        proc = active_tunnels[request.port].get("process")
        if proc and proc.poll() is None:
            return {
                "success": True, 
                "url": active_tunnels[request.port]["url"],
                "message": "Tunnel already active"
            }
        else:
            # Stale tunnel, remove it
            del active_tunnels[request.port]

    try:
        # Use host.docker.internal to reach models running on the host machine's ports
        # since ngrok is running inside the backend container.
        target = f"{request.target_ip}:{request.port}" if request.target_ip else f"host.docker.internal:{request.port}"
        
        # ngrok http [target] --host-header="[target]"
        cmd = ["ngrok", "http", target, "--host-header=" + target]
        
        # Falls eine spezifische IP gewünscht ist (ngrok kann das via tcp oder custom configs, 
        # aber meistens meint der User wohl einfach den Zugriff von außen)
        # Für echtes "an andere IP senden" bräuchte man ngrok reserved domains oder tcp tunnels.
        # Wir implementieren hier den Standard-Tunnel.
        
        proc = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True
        )

        # Warte kurz damit ngrok die API hochfahren kann
        import time
        time.sleep(2)

        # ngrok bietet eine lokale API (meist 4040) um die URL zu bekommen
        try:
            import requests
            api_res = requests.get("http://127.0.0.1:4040/api/tunnels")
            tunnels = api_res.json().get("tunnels", [])
            if tunnels:
                public_url = tunnels[0].get("public_url")
                active_tunnels[request.port] = {
                    "url": public_url,
                    "process": proc,
                    "label": request.label
                }
                return {"success": True, "url": public_url}
        except Exception as e:
            logger.error(f"Failed to get ngrok URL from local API: {e}")
            # Falls API nicht geht, versuchen wir es anders oder geben Fehler
            proc.kill()
            raise HTTPException(status_code=500, detail="Failed to retrieve ngrok public URL.")

    except Exception as e:
        logger.error(f"Error starting ngrok tunnel: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/status/{port}")
async def get_tunnel_status(port: int):
    """
    Gibt den Status eines Tunnels für einen Port zurück.
    """
    if port in active_tunnels:
        proc = active_tunnels[port].get("process")
        if proc and proc.poll() is None:
            return {"active": True, "url": active_tunnels[port]["url"]}
    
    return {"active": False}

@router.post("/stop/{port}")
async def stop_tunnel(port: int):
    """
    Stoppt einen aktiven Tunnel.
    """
    if port in active_tunnels:
        proc = active_tunnels[port].get("process")
        if proc:
            proc.kill()
        del active_tunnels[port]
        return {"success": True}
    
    return {"success": False, "message": "No active tunnel for this port"}

