"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useApi } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "./ui/button";

interface SystemMetrics {
  timestamp: string;
  cpu_percent: number;
  cpu_count?: number;
  cpu_freq_mhz?: number;
  mem_used_mb: number;
  mem_total_mb?: number;
  mem_percent?: number;
  disk_used_gb?: number;
  disk_total_gb?: number;
  disk_percent?: number;
  net_sent_mb?: number;
  net_recv_mb?: number;
  load_avg: [number, number, number];
  cpu_temp?: number;
}

interface ChatMetrics {
  latency_ms?: number;
  tokens_input?: number;
  tokens_output?: number;
  model_used?: string;
  total_tokens?: number;
}

/**
 * MetricsContainer Component
 * 
 * Container for metrics with send/fetch functionality.
 * Only polls when component is visible (reduces CPU load).
 */
export function MetricsContainer({ chatMetrics }: { chatMetrics?: ChatMetrics }) {
  const [systemMetrics, setSystemMetrics] = useState<SystemMetrics | null>(null);
  const [loading, setLoading] = useState(false);
  const { get } = useApi();
  const { isAuthenticated } = useAuth();
  const [isVisible, setIsVisible] = useState(true);

  const fetchMetrics = useCallback(async () => {
    if (!isAuthenticated || !isVisible) {
      return;
    }
    
    try {
      setLoading(true);
      const data = await get("/api/metrics/system");
      setSystemMetrics(data);
    } catch (err) {
      console.error("Failed to fetch metrics:", err);
    } finally {
      setLoading(false);
    }
  }, [get, isAuthenticated, isVisible]);

  // Use Intersection Observer to detect visibility
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        setIsVisible(entries[0].isIntersecting);
      },
      { threshold: 0.1 }
    );

    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !isVisible) {
      return;
    }

    // Initial fetch
    fetchMetrics();

    // Auto-refresh every 5 minutes (reduced to minimize backend load)
    // Only when visible
    const interval = setInterval(fetchMetrics, 300000); // 5 Minuten

    return () => clearInterval(interval);
  }, [fetchMetrics, isAuthenticated, isVisible]);

  return (
    <div ref={containerRef} className="bg-white/5 rounded-xl p-4 border border-white/10">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-white/90 uppercase tracking-wide">
          System Metrics
        </h3>
      </div>

      {/* System Metrics */}
      {loading && !systemMetrics ? (
        <div className="text-white/60 text-sm">Loading...</div>
      ) : systemMetrics ? (
        <div className="space-y-3">
          {/* CPU Usage */}
          <div>
            <div className="flex justify-between text-xs text-white/70 mb-1">
              <span>CPU</span>
              <span>{(systemMetrics.cpu_percent || 0).toFixed(1)}%</span>
            </div>
            <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all duration-300"
                style={{ width: `${systemMetrics.cpu_percent || 0}%` }}
              />
            </div>
            {systemMetrics.cpu_count && (
              <div className="text-xs text-white/50 mt-1">
                {systemMetrics.cpu_count} cores
                {systemMetrics.cpu_freq_mhz && ` @ ${systemMetrics.cpu_freq_mhz.toFixed(0)} MHz`}
                {systemMetrics.cpu_temp && ` | ${systemMetrics.cpu_temp.toFixed(1)}°C`}
              </div>
            )}
          </div>

          {/* RAM Usage */}
          <div>
            <div className="flex justify-between text-xs text-white/70 mb-1">
              <span>RAM</span>
              <span>
                {(systemMetrics.mem_used_mb || 0).toFixed(0)} / {systemMetrics.mem_total_mb ? systemMetrics.mem_total_mb.toFixed(0) : '?'} MB
                {systemMetrics.mem_percent !== undefined && ` (${systemMetrics.mem_percent.toFixed(1)}%)`}
              </span>
            </div>
            <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-purple-500 to-pink-400 transition-all duration-300"
                style={{ width: `${systemMetrics.mem_percent || Math.min(((systemMetrics.mem_used_mb || 0) / (systemMetrics.mem_total_mb || 16384)) * 100, 100)}%` }}
              />
            </div>
          </div>

          {/* Disk Usage */}
          {systemMetrics.disk_used_gb !== undefined && (
            <div>
              <div className="flex justify-between text-xs text-white/70 mb-1">
                <span>Disk</span>
                <span>
                  {(systemMetrics.disk_used_gb || 0).toFixed(1)} / {systemMetrics.disk_total_gb ? systemMetrics.disk_total_gb.toFixed(1) : '?'} GB
                  {systemMetrics.disk_percent !== undefined && ` (${systemMetrics.disk_percent.toFixed(1)}%)`}
                </span>
              </div>
              <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-orange-500 to-red-400 transition-all duration-300"
                  style={{ width: `${systemMetrics.disk_percent || 0}%` }}
                />
              </div>
            </div>
          )}

          {/* Network I/O */}
          {(systemMetrics.net_sent_mb !== undefined || systemMetrics.net_recv_mb !== undefined) && (
            <div>
              <div className="flex justify-between text-xs text-white/70 mb-1">
                <span>Network</span>
              </div>
              <div className="space-y-1">
                {systemMetrics.net_sent_mb !== undefined && (
                  <div className="flex justify-between text-xs text-white/60">
                    <span>↑ Sent</span>
                    <span>{(systemMetrics.net_sent_mb || 0).toFixed(1)} MB</span>
                  </div>
                )}
                {systemMetrics.net_recv_mb !== undefined && (
                  <div className="flex justify-between text-xs text-white/60">
                    <span>↓ Recv</span>
                    <span>{(systemMetrics.net_recv_mb || 0).toFixed(1)} MB</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Load Average */}
          {systemMetrics.load_avg && Array.isArray(systemMetrics.load_avg) && (
            <div>
              <div className="flex justify-between text-xs text-white/70 mb-1">
                <span>Load Avg</span>
                <span>
                  {(systemMetrics.load_avg[0] || 0).toFixed(2)} / {(systemMetrics.load_avg[1] || 0).toFixed(2)} / {(systemMetrics.load_avg[2] || 0).toFixed(2)}
                </span>
              </div>
              <div className="text-xs text-white/50">
                1min / 5min / 15min
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="text-red-400 text-xs">Failed to load metrics</div>
      )}

      {/* Chat Metrics */}
      {chatMetrics && (
        <div className="bg-white/5 rounded-xl p-4 border border-white/10">
          <h4 className="text-xs font-semibold text-white/70 mb-3 uppercase tracking-wide">
            Last Chat
          </h4>
          
          <div className="space-y-2 text-sm">
            {chatMetrics.model_used && (
              <div className="flex justify-between text-white/70">
                <span>Model</span>
                <span className="text-white/90 text-xs truncate max-w-[120px]">
                  {chatMetrics.model_used}
                </span>
              </div>
            )}
            
            {chatMetrics.latency_ms && (
              <div className="flex justify-between text-white/70">
                <span>Latency</span>
                <span className="text-white/90">{chatMetrics.latency_ms}ms</span>
              </div>
            )}
            
            {chatMetrics.total_tokens && (
              <div className="flex justify-between text-white/70">
                <span>Total Tokens</span>
                <span className="text-white/90">{chatMetrics.total_tokens}</span>
              </div>
            )}
            
            {(chatMetrics.tokens_input || chatMetrics.tokens_output) && (
              <div className="pt-2 border-t border-white/10 space-y-1">
                {chatMetrics.tokens_input && (
                  <div className="flex justify-between text-xs text-white/60">
                    <span>In</span>
                    <span>{chatMetrics.tokens_input}</span>
                  </div>
                )}
                {chatMetrics.tokens_output && (
                  <div className="flex justify-between text-xs text-white/60">
                    <span>Out</span>
                    <span>{chatMetrics.tokens_output}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

