"""
System Metrics Module

This module provides system-level metrics using psutil.
It monitors CPU and RAM usage for the backend container.
"""

import psutil
import logging
import time
from typing import Dict, Any, Optional
from datetime import datetime

# Try to import config, fallback to default values
try:
    from config import config
    METRICS_CACHE_TTL = getattr(config, 'METRICS_CACHE_TTL', 10.0)
except ImportError:
    METRICS_CACHE_TTL = 10.0

logger = logging.getLogger(__name__)


class SystemMetrics:
    """
    Service for collecting system metrics (CPU, RAM).
    
    Uses psutil to gather real-time system statistics.
    Implements caching (10s TTL) to prevent blocking on frequent requests.
    Uses non-blocking CPU sampling for better performance.
    """
    
    def __init__(self):
        """Initialize SystemMetrics service with cache."""
        self._cache: Optional[Dict[str, Any]] = None
        self._cache_timestamp: Optional[float] = None
        self._cache_ttl = config.METRICS_CACHE_TTL
        
        # CPU calibration counter - only calibrate every N calls
        self._cpu_calibration_counter = 0
        self._cpu_calibration_rate = 10  # Calibrate every 10th call
        
        # Initialize CPU percent (first call returns 0.0, so we do a quick sample)
        try:
            psutil.cpu_percent(interval=0.1)
        except Exception:
            pass  # Ignore errors during initialization
    
    def get_system_metrics(self, force_refresh: bool = False) -> Dict[str, Any]:
        """
        Get current system metrics with caching.
        
        Args:
            force_refresh: If True, bypass cache and fetch fresh data
        
        Returns:
            Dict with:
                - timestamp: ISO format timestamp
                - cpu_percent: CPU usage percentage (0-100)
                - mem_used_mb: RAM used in MB
                - load_avg: Load average [1min, 5min, 15min]
        """
        # Check cache first
        now = time.time()
        if not force_refresh and self._cache is not None and self._cache_timestamp:
            age = now - self._cache_timestamp
            if age < self._cache_ttl:
                logger.debug(f"Returning cached system metrics (age: {age:.1f}s)")
                return self._cache
        
        try:
            # Get CPU usage (non-blocking - uses last measurement)
            # Use interval=None for immediate, non-blocking result
            # BLOCKING CALLS DISABLED - they cause 100ms CPU spikes
            cpu_percent = psutil.cpu_percent(interval=None)
            
            # Only calibrate on first call (when result is 0.0)
            if cpu_percent == 0.0 and not hasattr(self, '_cpu_initialized'):
                # One-time initialization calibration
                cpu_percent = psutil.cpu_percent(interval=0.1)
                self._cpu_initialized = True
            cpu_count = psutil.cpu_count()
            cpu_freq = psutil.cpu_freq()
            
            # Get RAM usage
            ram = psutil.virtual_memory()
            mem_used_mb = round(ram.used / (1024 ** 2), 2)  # Convert bytes to MB
            mem_total_mb = round(ram.total / (1024 ** 2), 2)
            mem_percent = ram.percent
            
            # Get Disk usage
            disk = psutil.disk_usage('/')
            disk_used_gb = round(disk.used / (1024 ** 3), 2)
            disk_total_gb = round(disk.total / (1024 ** 3), 2)
            disk_percent = (disk.used / disk.total) * 100
            
            # Get Network I/O
            net_io = psutil.net_io_counters()
            net_sent_mb = round(net_io.bytes_sent / (1024 ** 2), 2)
            net_recv_mb = round(net_io.bytes_recv / (1024 ** 2), 2)
            
            # Get Load average (Unix-like systems)
            try:
                load_avg = list(psutil.getloadavg())
            except AttributeError:
                # Windows doesn't have load average, use CPU count as fallback
                load_avg = [cpu_percent / 100.0, cpu_percent / 100.0, cpu_percent / 100.0]
            
            # Get CPU temperature if available (macOS/Linux)
            cpu_temp = None
            try:
                if hasattr(psutil, "sensors_temperatures"):
                    temps = psutil.sensors_temperatures()
                    if temps:
                        # Get first available temperature
                        for name, entries in temps.items():
                            if entries:
                                cpu_temp = entries[0].current
                                break
            except Exception:
                pass  # Temperature not available on all systems
            
            metrics = {
                "timestamp": datetime.utcnow().isoformat(),
                "cpu_percent": round(cpu_percent, 2),
                "cpu_count": cpu_count,
                "cpu_freq_mhz": round(cpu_freq.current, 2) if cpu_freq else None,
                "mem_used_mb": mem_used_mb,
                "mem_total_mb": mem_total_mb,
                "mem_percent": round(mem_percent, 2),
                "disk_used_gb": disk_used_gb,
                "disk_total_gb": disk_total_gb,
                "disk_percent": round(disk_percent, 2),
                "net_sent_mb": net_sent_mb,
                "net_recv_mb": net_recv_mb,
                "load_avg": [round(l, 2) for l in load_avg],
                "cpu_temp": round(cpu_temp, 1) if cpu_temp else None
            }
            
            # Update cache
            self._cache = metrics
            self._cache_timestamp = now
            
            logger.debug(f"System metrics: CPU {cpu_percent}%, RAM {mem_used_mb}MB")
            
            return metrics
            
        except Exception as e:
            logger.error(f"Error collecting system metrics: {str(e)}", exc_info=True)
            # Return error state with all fields
            error_metrics = {
                "timestamp": datetime.utcnow().isoformat(),
                "cpu_percent": 0,
                "cpu_count": None,
                "cpu_freq_mhz": None,
                "mem_used_mb": 0,
                "mem_total_mb": 0,
                "mem_percent": 0,
                "disk_used_gb": 0,
                "disk_total_gb": 0,
                "disk_percent": 0,
                "net_sent_mb": 0,
                "net_recv_mb": 0,
                "load_avg": [0.0, 0.0, 0.0],
                "cpu_temp": None,
                "error": str(e)
            }
            # Cache error state too (shorter TTL would be better, but keep it simple)
            self._cache = error_metrics
            self._cache_timestamp = now
            return error_metrics
    
    def get_cpu_usage(self) -> float:
        """
        Get CPU usage percentage only (non-blocking).
        
        Returns:
            CPU usage percentage (0-100)
        """
        try:
            # Non-blocking CPU usage (uses last measurement)
            cpu_percent = psutil.cpu_percent(interval=None)
            
            # Only calibrate if needed (0.0 or every 10th call)
            self._cpu_calibration_counter += 1
            if cpu_percent == 0.0 or (self._cpu_calibration_counter % self._cpu_calibration_rate == 0):
                cpu_percent = psutil.cpu_percent(interval=0.1)
            
            return round(cpu_percent, 2)
        except Exception as e:
            logger.error(f"Error getting CPU usage: {str(e)}")
            return 0.0
    
    def get_ram_usage(self) -> Dict[str, float]:
        """
        Get RAM usage only.
        
        Returns:
            Dict with ram_percent, ram_used_gb, ram_total_gb
        """
        try:
            ram = psutil.virtual_memory()
            return {
                "ram_percent": round(ram.percent, 2),
                "ram_used_gb": round(ram.used / (1024 ** 3), 2),
                "ram_total_gb": round(ram.total / (1024 ** 3), 2)
            }
        except Exception as e:
            logger.error(f"Error getting RAM usage: {str(e)}")
            return {
                "ram_percent": 0,
                "ram_used_gb": 0,
                "ram_total_gb": 0
            }

# Global instance
system_metrics = SystemMetrics()

