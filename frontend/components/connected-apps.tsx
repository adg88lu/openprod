"use client";

import React, { useState, useEffect } from "react";
import { useApi } from "@/lib/api-client";

interface AppStatus {
  name: string;
  status: "running" | "stopped";
  port?: number;
  error?: string;
}

/**
 * ConnectedApps Component
 * 
 * Shows status of connected apps (n8n, LM Studio, Docker)
 * with working indicators.
 * 
 * PLAN:
 * 1. Check n8n: Direkt via /api/workflows (Backend prüft n8n Status)
 * 2. Check LM Studio: Via /api/llm/health (Backend prüft LM Studio)
 * 3. Check Docker: Via /api/health (Backend läuft = Docker läuft)
 * 4. Fallback: Wenn Backend-Call fehlschlägt, direkte Checks
 */
export function ConnectedApps() {
  const [apps, setApps] = useState<AppStatus[]>([
    { name: "n8n", status: "stopped", port: 5678 },
    { name: "LM Studio", status: "stopped", port: 1234 },
    { name: "Docker", status: "stopped", port: 5001 },
  ]);
  const [loading, setLoading] = useState(false);
  const { get } = useApi();

  /**
   * Direkter Check für n8n (Fallback)
   */
  const checkN8nDirect = async (): Promise<boolean> => {
    try {
      const response = await fetch("http://localhost:5678/healthz", {
        method: "GET",
        signal: AbortSignal.timeout(10000), // Increased to 10s for more reliable health checks
      });
      return response.ok;
    } catch {
      return false;
    }
  };

  /**
   * Direkter Check für LM Studio (Fallback)
   */
  const checkLMStudioDirect = async (): Promise<boolean> => {
    try {
      // Verwende Backend-Proxy statt direkt LM Studio (vermeidet CORS-Probleme)
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001";
      const response = await fetch(`${apiUrl}/api/llm/models`, {
        method: "GET",
        signal: AbortSignal.timeout(10000), // Increased to 10s for more reliable health checks
      });
      return response.ok;
    } catch {
      return false;
    }
  };

  /**
   * Prüft eine einzelne App unabhängig
   * Jede App wird separat geprüft, damit ein Fehler bei einer App
   * nicht die anderen Apps beeinflusst.
   */
  const checkSingleApp = async (appName: string): Promise<AppStatus> => {
    try {
      if (appName === "n8n") {
        // Check n8n via Backend
        try {
          const workflowsData = await get("/api/workflows").catch(() => null);
          if (workflowsData?.n8n_status?.running) {
            return { name: "n8n", status: "running", port: 5678 };
          }
        } catch (err) {
          // Ignore backend error, try direct check
        }
        
        // Fallback: Direkter Check
        const directCheck = await checkN8nDirect();
        return { 
          name: "n8n", 
          status: directCheck ? "running" : "stopped", 
          port: 5678,
          error: directCheck ? undefined : "Cannot reach n8n"
        };
      }
      
      if (appName === "LM Studio") {
        // Check LM Studio via Backend - use /api/llm/models (same endpoint chat uses)
        try {
          const lmStudioModels = await get("/api/llm/models").catch(() => null);
          if (lmStudioModels?.data && Array.isArray(lmStudioModels.data) && lmStudioModels.data.length > 0) {
            return { name: "LM Studio", status: "running", port: 1234 };
          }
          // Also try health endpoint as fallback
          const lmStudioHealth = await get("/api/llm/health").catch(() => null);
          if (lmStudioHealth?.available) {
            return { name: "LM Studio", status: "running", port: 1234 };
          }
        } catch (err) {
          // Ignore backend error, try direct check
        }
        
        // Fallback: Direkter Check
        const directCheck = await checkLMStudioDirect();
        return { 
          name: "LM Studio", 
          status: directCheck ? "running" : "stopped", 
          port: 1234,
          error: directCheck ? undefined : "Cannot reach LM Studio"
        };
      }
      
      if (appName === "Docker") {
        // Check Docker (Backend Health = Docker läuft)
        try {
          const backendHealth = await get("/api/health").catch(() => null);
          if (backendHealth?.status === "ok") {
            return { name: "Docker", status: "running", port: 5001 };
          }
        } catch (err) {
          // Backend unreachable
        }
        
        return { 
          name: "Docker", 
          status: "stopped", 
          port: 5001,
          error: "Backend unreachable"
        };
      }
      
      // Unknown app
      return { name: appName, status: "stopped" };
    } catch (err) {
      // Bei Fehler: App als stopped markieren
      let errorMessage = "Check failed";
      if (err instanceof Error) {
        if (err.name === "AbortError" || err.message.includes("aborted") || err.message.includes("timeout")) {
          errorMessage = "Request timeout - service may be slow or unavailable";
        } else {
          errorMessage = err.message;
        }
      }
      return { 
        name: appName, 
        status: "stopped",
        error: errorMessage
      };
    }
  };

  /**
   * Hauptfunktion: Prüft alle Apps PARALLEL und UNABHÄNGIG
   * Jede App wird separat geprüft, damit ein Fehler bei einer App
   * nicht die anderen Apps beeinflusst.
   * 
   * WICHTIG: Behält vorherigen Status bei, wenn Check fehlschlägt,
   * um unnötige Disconnection-Anzeigen zu vermeiden.
   */
  const checkApps = async () => {
    // Don't show loading state during background checks to avoid flickering
    const isInitialCheck = apps.length === 0;
    if (isInitialCheck) {
      setLoading(true);
    }
    
    try {
      // Prüfe alle Apps PARALLEL (Promise.all)
      // Jede App wird unabhängig geprüft
      const [n8nStatus, lmStudioStatus, dockerStatus] = await Promise.all([
        checkSingleApp("n8n"),
        checkSingleApp("LM Studio"),
        checkSingleApp("Docker")
      ]);
      
      // Setze alle Status auf einmal (unabhängig voneinander)
      // Nur aktualisieren wenn Status sich wirklich geändert hat
      setApps((prevApps) => {
        const newApps = [n8nStatus, lmStudioStatus, dockerStatus];
        // Only update if status actually changed to avoid unnecessary re-renders
        const hasChanged = prevApps.length === 0 || 
          prevApps.some((prev, idx) => prev.status !== newApps[idx]?.status);
        return hasChanged ? newApps : prevApps;
      });
    } catch (err) {
      console.error("Failed to check apps:", err);
      // Bei komplettem Fehler: Behalte vorherige Status
      // Nur initial setzen wenn noch keine Apps gesetzt wurden
      if (apps.length === 0) {
        setApps([
          { name: "n8n", status: "stopped", port: 5678 },
          { name: "LM Studio", status: "stopped", port: 1234 },
          { name: "Docker", status: "stopped", port: 5001 },
        ]);
      }
      // Otherwise keep previous state - don't reset to "stopped" on temporary failures
    } finally {
      if (isInitialCheck) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    // Initialer Check sofort
    checkApps();
    // Dann alle 60 Sekunden (reduced from 30s to reduce load and disconnections)
    // Staggered start to avoid simultaneous checks with other components
    const initialDelay = 5000; // 5 second initial delay to stagger from other components
    let intervalId: NodeJS.Timeout | null = null;
    
    const timeoutId = setTimeout(() => {
      intervalId = setInterval(checkApps, 600000); // 10 minutes (reduced to minimize backend load)
    }, initialDelay);
    
    return () => {
      clearTimeout(timeoutId);
      if (intervalId) {
        clearInterval(intervalId);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Leeres Array - checkApps wird nur einmal initialisiert

  return (
    <div className="bg-white/5 rounded-xl p-4 border border-white/10">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-white/90 uppercase tracking-wide">
          Connected Apps
        </h3>
        <button
          onClick={checkApps}
          disabled={loading}
          className="text-xs text-white/60 hover:text-white/90 transition-colors"
        >
          {loading ? "..." : "↻"}
        </button>
      </div>

      <div className="space-y-2">
        {apps.map((app) => (
          <div
            key={app.name}
            className="flex items-center justify-between p-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
          >
            <div className="flex items-center gap-2 flex-1">
              <div className="relative">
                <div
                  className={`w-2 h-2 rounded-full ${
                    app.status === "running"
                      ? "bg-green-400"
                      : "bg-red-400"
                  }`}
                />
                {app.status === "running" && (
                  <div className="absolute inset-0 w-2 h-2 rounded-full bg-green-400 animate-ping opacity-75" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <span className="text-sm text-white/90">{app.name}</span>
                {app.error && (
                  <div className="text-xs text-red-400 truncate" title={app.error}>
                    {app.error}
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-white/60">
                {app.status === "running" ? "✓" : "✗"}
              </span>
              {/* Manual refresh button for each app */}
              <button
                onClick={async () => {
                  // Prüfe nur diese eine App neu
                  const newStatus = await checkSingleApp(app.name);
                  setApps(prev => prev.map(a => a.name === app.name ? newStatus : a));
                }}
                disabled={loading}
                className="text-xs text-white/40 hover:text-white/80 transition-colors disabled:opacity-50"
                title={`Refresh ${app.name}`}
              >
                ↻
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

