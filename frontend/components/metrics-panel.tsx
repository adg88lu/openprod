"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useApi } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";

interface SystemMetrics {
  timestamp: string;
  cpu_percent: number;
  mem_used_mb: number;
  load_avg: [number, number, number];
}

interface ChatMetrics {
  latency_ms?: number;
  tokens_input?: number;
  tokens_output?: number;
  model_used?: string;
  total_tokens?: number;
}

/**
 * MetricsPanel Component
 * 
 * Displays system metrics (CPU, RAM) and chat metrics (latency, tokens).
 * Auto-refreshes system metrics every 5 seconds.
 */
export function MetricsPanel({ chatMetrics }: { chatMetrics?: ChatMetrics }) {
  const [systemMetrics, setSystemMetrics] = useState<SystemMetrics | null>(null);
  const [loading, setLoading] = useState(false);
  const { get } = useApi();
  const { isAuthenticated } = useAuth();

  const fetchMetrics = useCallback(async () => {
    // Only fetch if authenticated
    if (!isAuthenticated) {
      return;
    }
    
    try {
      setLoading(true);
      const data = await get("/api/metrics/system");
      setSystemMetrics(data);
    } catch (err) {
      console.error("Failed to fetch metrics:", err);
      // Don't set error state, just log it
    } finally {
      setLoading(false);
    }
  }, [get, isAuthenticated]);

  useEffect(() => {
    // Only start fetching if authenticated
    if (!isAuthenticated) {
      return;
    }

    // Initial fetch
    fetchMetrics();

    // Auto-refresh every 5 minutes (reduced to minimize backend load)
    const interval = setInterval(fetchMetrics, 300000); // 5 Minuten

    return () => clearInterval(interval);
  }, [fetchMetrics, isAuthenticated]);

  return (
    <div className="space-y-4">
      {/* System Metrics */}
      <div className="bg-white/5 rounded-xl p-4 border border-white/10">
        <h3 className="text-sm font-semibold text-white/90 mb-3 uppercase tracking-wide">
          System Metrics
        </h3>
        
        {loading && !systemMetrics ? (
          <div className="text-white/60 text-sm">Loading...</div>
        ) : systemMetrics ? (
          <div className="space-y-3">
            {/* CPU Usage */}
            <div>
              <div className="flex justify-between text-xs text-white/70 mb-1">
                <span>CPU</span>
                <span>{systemMetrics.cpu_percent.toFixed(1)}%</span>
              </div>
              <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all duration-300"
                  style={{ width: `${systemMetrics.cpu_percent}%` }}
                />
              </div>
            </div>

            {/* RAM Usage */}
            <div>
              <div className="flex justify-between text-xs text-white/70 mb-1">
                <span>RAM</span>
                <span>{systemMetrics.mem_used_mb.toFixed(0)} MB</span>
              </div>
              <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-purple-500 to-pink-400 transition-all duration-300"
                  style={{ width: `${Math.min((systemMetrics.mem_used_mb / 16384) * 100, 100)}%` }}
                />
              </div>
            </div>

            {/* Load Average */}
            <div>
              <div className="flex justify-between text-xs text-white/70 mb-1">
                <span>Load Avg</span>
                <span>{systemMetrics.load_avg[0].toFixed(2)}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-red-400 text-xs">Failed to load metrics</div>
        )}
      </div>

      {/* Chat Metrics */}
      {chatMetrics && (
        <div className="bg-white/5 rounded-xl p-4 border border-white/10">
          <h3 className="text-sm font-semibold text-white/90 mb-3 uppercase tracking-wide">
            Last Chat
          </h3>
          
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

