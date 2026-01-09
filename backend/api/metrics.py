from fastapi import APIRouter, Depends
import psutil
import time
from typing import Dict, Any
from api.auth import verify_token
from metrics_collector import metrics_collector

router = APIRouter(prefix="/api/metrics", tags=["Metrics"])

@router.get("/system")
async def get_system_metrics(user: dict = Depends(verify_token)):
    """
    Get detailed system metrics for the frontend dashboard.
    """
    # Trigger an update in the collector to ensure fresh data
    metrics_collector.update_system_metrics()
    
    # Get cached metrics from collector
    data = metrics_collector._system_cache or {}
    
    return {
        "timestamp": str(time.time()),
        "cpu_percent": data.get("cpu_percent", 0.0),
        "cpu_count": data.get("cpu_count", 0),
        "cpu_temp": data.get("cpu_temp"),
        "mem_used_mb": round(data.get("memory_used", 0) / (1024 * 1024), 2),
        "mem_total_mb": round(data.get("memory_total", 0) / (1024 * 1024), 2),
        "mem_percent": round((data.get("memory_used", 0) / data.get("memory_total", 1)) * 100, 1) if data.get("memory_total") else 0,
        "disk_used_gb": round(data.get("disk_used", 0) / (1024 * 1024 * 1024), 2),
        "disk_total_gb": round(data.get("disk_total", 0) / (1024 * 1024 * 1024), 2),
        "disk_percent": round((data.get("disk_used", 0) / data.get("disk_total", 1)) * 100, 1) if data.get("disk_total") else 0,
        "net_sent_mb": round(data.get("net_sent", 0) / (1024 * 1024), 2),
        "net_recv_mb": round(data.get("net_recv", 0) / (1024 * 1024), 2),
        "load_avg": data.get("load_avg", [0.0, 0.0, 0.0])
    }

