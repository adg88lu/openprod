"use client";

import React, { useState, useEffect } from "react";
import { connectionManager } from "@/lib/connection-manager";

/**
 * Connection Debug Panel
 * 
 * Shows connection logs and state for debugging disconnection issues.
 * Access via browser console: localStorage.getItem("connection_logs")
 */
export function ConnectionDebug() {
  const [logs, setLogs] = useState<any[]>([]);
  const [state, setState] = useState(connectionManager.getState());
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    // Subscribe to connection state changes
    const unsubscribe = connectionManager.subscribe((newState) => {
      setState(newState);
    });

    // Load logs
    const loadLogs = () => {
      const recentLogs = connectionManager.getLogs(50);
      setLogs(recentLogs);
    };

    loadLogs();
    // Reduced from 5s to 30s to reduce CPU load
    // Reduced to 5 minutes to minimize backend load
    const interval = setInterval(loadLogs, 300000); // 5 Minuten

    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, []);

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="absolute bottom-4 right-4 bg-red-600/20 hover:bg-red-600/30 text-red-400 text-xs px-3 py-2 rounded-lg border border-red-500/30 z-50"
        title="Show connection debug info"
      >
        Debug
      </button>
    );
  }

  return (
    <div className="fixed bottom-4 right-2 bg-black/95 border border-white/20 rounded-lg p-4 max-w-md max-h-[600px] overflow-y-auto z-50 shadow-2xl">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-white">Connection Debug</h3>
        <button
          onClick={() => setIsOpen(false)}
          className="text-white/60 hover:text-white"
        >
          ✕
        </button>
      </div>

      {/* Connection State */}
      <div className="mb-4 p-3 bg-white/5 rounded border border-white/10">
        <div className="text-xs text-white/60 mb-2">Current State</div>
        <div className="space-y-1 text-xs">
          <div className="flex justify-between">
            <span className="text-white/80">Status:</span>
            <span
              className={
                state.status === "connected"
                  ? "text-green-400"
                  : state.status === "disconnected"
                  ? "text-red-400"
                  : "text-yellow-400"
              }
            >
              {state.status}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/80">Failure Count:</span>
            <span className="text-white/90">{state.failureCount}</span>
          </div>
          {state.lastSuccess && (
            <div className="flex justify-between">
              <span className="text-white/80">Last Success:</span>
              <span className="text-white/90">
                {new Date(state.lastSuccess).toLocaleTimeString()}
              </span>
            </div>
          )}
          {state.lastFailure && (
            <div className="flex justify-between">
              <span className="text-white/80">Last Failure:</span>
              <span className="text-red-400">
                {new Date(state.lastFailure).toLocaleTimeString()}
              </span>
            </div>
          )}
          {state.lastError && (
            <div className="mt-2 pt-2 border-t border-white/10">
              <div className="text-white/80 mb-1">Last Error:</div>
              <div className="text-red-400 text-xs break-all">
                {state.lastError}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recent Logs */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <div className="text-xs text-white/60">Recent Logs ({logs.length})</div>
          <button
            onClick={() => {
              localStorage.removeItem("connection_logs");
              setLogs([]);
            }}
            className="text-xs text-red-400 hover:text-red-300"
          >
            Clear
          </button>
        </div>
        <div className="space-y-1 max-h-[300px] overflow-y-auto">
          {logs.length === 0 ? (
            <div className="text-xs text-white/40 text-center py-4">
              No logs yet
            </div>
          ) : (
            logs
              .slice()
              .reverse()
              .map((log, idx) => (
                <div
                  key={idx}
                  className="text-xs p-2 bg-white/5 rounded border border-white/5"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className={
                        log.event === "CONNECTED"
                          ? "text-green-400"
                          : log.event === "DISCONNECTED" ||
                            log.event === "HEALTH_CHECK_FAILED"
                          ? "text-red-400"
                          : "text-yellow-400"
                      }
                    >
                      {log.event}
                    </span>
                    <span className="text-white/40">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  {log.error && (
                    <div className="text-red-400 text-xs mt-1">{log.error}</div>
                  )}
                  {log.failureCount !== undefined && (
                    <div className="text-white/60 text-xs mt-1">
                      Failures: {log.failureCount}
                    </div>
                  )}
                </div>
              ))
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="mt-4 flex gap-2">
        <button
          onClick={() => connectionManager.forceCheck()}
          className="flex-1 px-3 py-2 bg-blue-600/50 hover:bg-blue-600/70 text-white text-xs rounded"
        >
          Force Check
        </button>
        <button
          onClick={() => {
            const logsJson = JSON.stringify(logs, null, 2);
            navigator.clipboard.writeText(logsJson);
          }}
          className="flex-1 px-3 py-2 bg-white/10 hover:bg-white/20 text-white text-xs rounded"
        >
          Copy Logs
        </button>
      </div>
    </div>
  );
}

