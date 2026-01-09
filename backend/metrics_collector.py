"""
Prometheus metrics collector for AI Manager Backend.

Tracks:
- n8n workflow execution metrics (duration, success/failure)
- LLM chat metrics (duration, tokens, success/failure)
- System metrics (CPU, RAM, disk)
"""

import time
import logging
import os
from typing import Optional, Dict, Any
from prometheus_client import Counter, Histogram, Gauge, generate_latest, CONTENT_TYPE_LATEST
from prometheus_client.core import CollectorRegistry

# Try to import config, fallback to default values
try:
    from config import config
    METRICS_CACHE_TTL = getattr(config, 'METRICS_CACHE_TTL', 10.0)
except ImportError:
    METRICS_CACHE_TTL = 10.0

logger = logging.getLogger(__name__)

# Create a custom registry for metrics
registry = CollectorRegistry()

# n8n Workflow Metrics
n8n_workflow_requests_total = Counter(
    'n8n_workflow_requests_total',
    'Total number of n8n workflow execution requests',
    ['workflow_id', 'status'],
    registry=registry
)

n8n_workflow_duration_seconds = Histogram(
    'n8n_workflow_duration_seconds',
    'Duration of n8n workflow executions in seconds',
    ['workflow_id'],
    buckets=[0.1, 0.5, 1.0, 2.0, 5.0, 10.0, 30.0, 60.0, 120.0],
    registry=registry
)

n8n_workflow_errors_total = Counter(
    'n8n_workflow_errors_total',
    'Total number of n8n workflow execution errors',
    ['workflow_id', 'error_type'],
    registry=registry
)

# LLM Chat Metrics
llm_chat_requests_total = Counter(
    'llm_chat_requests_total',
    'Total number of LLM chat requests',
    ['model', 'status'],
    registry=registry
)

llm_chat_duration_seconds = Histogram(
    'llm_chat_duration_seconds',
    'Duration of LLM chat requests in seconds',
    ['model'],
    buckets=[0.5, 1.0, 2.0, 5.0, 10.0, 30.0, 60.0, 120.0, 300.0],
    registry=registry
)

llm_chat_tokens_total = Counter(
    'llm_chat_tokens_total',
    'Total number of tokens processed',
    ['model', 'type'],  # type: 'input' or 'output'
    registry=registry
)

llm_chat_errors_total = Counter(
    'llm_chat_errors_total',
    'Total number of LLM chat errors',
    ['model', 'error_type'],
    registry=registry
)

# System Metrics (Gauges - current values)
system_cpu_percent = Gauge(
    'system_cpu_percent',
    'Current CPU usage percentage',
    registry=registry
)

system_cpu_count = Gauge(
    'system_cpu_count',
    'Number of CPU cores',
    registry=registry
)

system_load_avg = Gauge(
    'system_load_avg',
    'System load average',
    ['period'], # '1m', '5m', '15m'
    registry=registry
)

system_memory_bytes = Gauge(
    'system_memory_bytes',
    'Current memory usage in bytes',
    ['type'],  # type: 'used', 'available', 'total'
    registry=registry
)

system_disk_bytes = Gauge(
    'system_disk_bytes',
    'Current disk usage in bytes',
    ['type'],  # type: 'used', 'available', 'total'
    registry=registry
)

system_net_bytes_total = Counter(
    'system_net_bytes_total',
    'Total network traffic in bytes',
    ['direction'], # 'sent', 'received'
    registry=registry
)

system_temp_celsius = Gauge(
    'system_temp_celsius',
    'Current CPU temperature in Celsius',
    registry=registry
)


class MetricsCollector:
    """Central metrics collector with caching for system metrics."""
    
    def __init__(self):
        self._system_cache: Optional[Dict[str, Any]] = None
        self._system_cache_time: Optional[float] = None
        self._cache_ttl = METRICS_CACHE_TTL
    
    def record_n8n_workflow(self, workflow_id: str, duration: float, success: bool, error_type: Optional[str] = None):
        """Record n8n workflow execution metrics."""
        status = 'success' if success else 'failure'
        n8n_workflow_requests_total.labels(workflow_id=workflow_id, status=status).inc()
        n8n_workflow_duration_seconds.labels(workflow_id=workflow_id).observe(duration)
        
        if not success and error_type:
            n8n_workflow_errors_total.labels(workflow_id=workflow_id, error_type=error_type).inc()
    
    def record_llm_chat(self, model: str, duration: float, tokens_input: int, tokens_output: int, success: bool, error_type: Optional[str] = None):
        """Record LLM chat metrics."""
        status = 'success' if success else 'failure'
        model_label = model or 'unknown'
        
        llm_chat_requests_total.labels(model=model_label, status=status).inc()
        llm_chat_duration_seconds.labels(model=model_label).observe(duration)
        llm_chat_tokens_total.labels(model=model_label, type='input').inc(tokens_input)
        llm_chat_tokens_total.labels(model=model_label, type='output').inc(tokens_output)
        
        if not success and error_type:
            llm_chat_errors_total.labels(model=model_label, error_type=error_type).inc()
    
    def update_system_metrics(self, force: bool = False):
        """Update system metrics (CPU, RAM, disk, network, load) with caching."""
        import psutil
        
        now = time.time()
        
        # Check cache
        if not force and self._system_cache is not None and self._system_cache_time:
            age = now - self._system_cache_time
            if age < self._cache_ttl:
                # Use cached values
                self._apply_system_metrics(self._system_cache)
                return
        
        # Collect fresh metrics
        try:
            # CPU - ALWAYS use non-blocking to avoid CPU spikes
            cpu_percent = psutil.cpu_percent(interval=None)
            if cpu_percent == 0.0 and not hasattr(self, '_cpu_initialized'):
                cpu_percent = psutil.cpu_percent(interval=0.1)
                self._cpu_initialized = True
            
            # Memory
            memory = psutil.virtual_memory()
            
            # Disk
            disk = psutil.disk_usage('/')
            
            # Network
            net_io = psutil.net_io_counters()
            
            # Load Avg
            try:
                load_avg = psutil.getloadavg()
            except:
                load_avg = [0.0, 0.0, 0.0]
                
            # Temp
            cpu_temp = None
            try:
                if hasattr(psutil, "sensors_temperatures"):
                    temps = psutil.sensors_temperatures()
                    if temps:
                        for name, entries in temps.items():
                            if entries:
                                cpu_temp = entries[0].current
                                break
            except:
                pass
            
            metrics_data = {
                'cpu_percent': cpu_percent,
                'cpu_count': psutil.cpu_count(),
                'memory_used': memory.used,
                'memory_available': memory.available,
                'memory_total': memory.total,
                'disk_used': disk.used,
                'disk_available': disk.free,
                'disk_total': disk.total,
                'net_sent': net_io.bytes_sent,
                'net_recv': net_io.bytes_recv,
                'load_avg': load_avg,
                'cpu_temp': cpu_temp
            }
            
            # Update cache
            self._system_cache = metrics_data
            self._system_cache_time = now
            
            # Apply to Prometheus gauges
            self._apply_system_metrics(metrics_data)
            
        except Exception as e:
            logger.error(f"Failed to collect system metrics: {e}", exc_info=True)
    
    def _apply_system_metrics(self, data: Dict[str, Any]):
        """Apply system metrics data to Prometheus gauges."""
        system_cpu_percent.set(data['cpu_percent'])
        system_cpu_count.set(data['cpu_count'])
        
        system_memory_bytes.labels(type='used').set(data['memory_used'])
        system_memory_bytes.labels(type='available').set(data['memory_available'])
        system_memory_bytes.labels(type='total').set(data['memory_total'])
        
        system_disk_bytes.labels(type='used').set(data['disk_used'])
        system_disk_bytes.labels(type='available').set(data['disk_available'])
        system_disk_bytes.labels(type='total').set(data['disk_total'])
        
        system_net_bytes_total.labels(direction='sent').inc(max(0, data['net_sent'] - getattr(self, '_last_net_sent', data['net_sent'])))
        system_net_bytes_total.labels(direction='received').inc(max(0, data['net_recv'] - getattr(self, '_last_net_recv', data['net_recv'])))
        self._last_net_sent = data['net_sent']
        self._last_net_recv = data['net_recv']
        
        system_load_avg.labels(period='1m').set(data['load_avg'][0])
        system_load_avg.labels(period='5m').set(data['load_avg'][1])
        system_load_avg.labels(period='15m').set(data['load_avg'][2])
        
        if data['cpu_temp'] is not None:
            system_temp_celsius.set(data['cpu_temp'])
    
    def get_metrics(self) -> bytes:
        """Get Prometheus metrics in text format."""
        # Update system metrics before generating
        self.update_system_metrics()
        return generate_latest(registry)


# Global metrics collector instance
metrics_collector = MetricsCollector()

