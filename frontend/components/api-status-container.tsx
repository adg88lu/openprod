"use client";

import React, { useState, useEffect, useRef } from "react";
import { useApi } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";

interface APIStatus {
  name: string;
  url: string;
  status: "ok" | "error" | "checking" | "idle";
  lastCheck: Date | null;
  error?: string;
  data?: any;
}

/**
 * APIStatusContainer Component
 * 
 * Shows status of all APIs with their discovered endpoints.
 * Only checks on mount and when manually refreshed - no auto-refresh.
 */
export function APIStatusContainer() {
  const [apis, setApis] = useState<APIStatus[]>([
    { name: "Backend API", url: "/api/health", status: "idle", lastCheck: null },
  ]);
  const [lastCheck, setLastCheck] = useState<Date | null>(null);
  const { get } = useApi();
  const { isAuthenticated } = useAuth();
  const hasCheckedRef = useRef(false);

  const checkAPI = async (api: APIStatus): Promise<APIStatus> => {
    try {
      const response = await get(api.url);
      return {
        ...api,
        status: "ok" as const,
        lastCheck: new Date(),
        error: undefined,
        data: response
      };
    } catch (err: any) {
      return {
        ...api,
        status: "error" as const,
        lastCheck: new Date(),
        error: err.message || "Connection failed",
        data: undefined
      };
    }
  };

  const checkAllAPIs = async () => {
    if (!isAuthenticated) {
      return;
    }

    try {
      // Fetch all running APIs from backend
      const response = await get("/api/services/apis");
      
      if (response && response.apis) {
        // Convert backend API data to frontend format
        const apiStatuses: APIStatus[] = response.apis.map((api: any) => ({
          name: api.name,
          url: api.url,
          status: api.status === "running" ? "ok" as const : "error" as const,
          lastCheck: new Date(),
          data: {
            port: api.port,
            container: api.container,
            type: api.type,
            model_file: api.model_file
          }
        }));
        
        setApis(apiStatuses);
        setLastCheck(new Date());
      }
    } catch (error: any) {
      // Fallback to basic health check if /apis endpoint fails
      const backendStatus = await checkAPI({
        name: "Backend API",
        url: "/api/health",
        status: "checking",
        lastCheck: null
      });
      
      setApis([backendStatus]);
      setLastCheck(new Date());
    }
  };

  useEffect(() => {
    if (!isAuthenticated || hasCheckedRef.current) {
      return;
    }

    // Only check once on mount
    hasCheckedRef.current = true;
    checkAllAPIs();
  }, [isAuthenticated]);

  return (
    <div className="bg-white/5 rounded-xl p-4 border border-white/10">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-white/90 uppercase tracking-wide">
          API Status
        </h3>
        <div className="flex items-center gap-2">
          {lastCheck && (
            <span className="text-xs text-white/50">
              {lastCheck.toLocaleTimeString()}
            </span>
          )}
          <button
            onClick={checkAllAPIs}
            className="text-xs text-white/60 hover:text-white/90 transition-colors px-2 py-1 rounded bg-white/10 hover:bg-white/20"
          >
            Refresh
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {apis.map((api) => (
          <div
            key={api.name}
            className="p-3 rounded-lg bg-white/5 hover:bg-white/10 transition-colors border border-white/10"
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <div className="relative">
                  <div
                    className={`w-2 h-2 rounded-full ${
                      api.status === "ok"
                        ? "bg-green-400"
                        : api.status === "checking"
                        ? "bg-yellow-400"
                        : api.status === "idle"
                        ? "bg-gray-400"
                        : "bg-red-400"
                    }`}
                  />
                  {api.status === "ok" && (
                    <div className="absolute inset-0 w-2 h-2 rounded-full bg-green-400 animate-ping opacity-75" />
                  )}
                </div>
                <span className="text-sm font-medium text-white/90">{api.name}</span>
              </div>
              <span className="text-xs text-white/60">
                {api.status === "ok" ? "OK" : api.status === "checking" ? "..." : api.status === "idle" ? "Idle" : "ERR"}
              </span>
            </div>

            {api.error && (
              <div className="text-xs text-red-400 mt-1">{api.error}</div>
            )}

            {api.data && api.status === "ok" && (
              <div className="mt-2 text-xs text-white/60 space-y-1">
                {api.data.port && (
                  <div className="flex items-center gap-2">
                    <span className="text-white/50">Port:</span>
                    <span className="font-mono text-blue-400">{api.data.port}</span>
                  </div>
                )}
                {api.data.model_file && (
                  <div className="flex items-center gap-2">
                    <span className="text-white/50">Model:</span>
                    <span className="font-mono text-green-400 text-[10px]">{api.data.model_file}</span>
                  </div>
                )}
                {api.data.type && (
                  <div className="flex items-center gap-2">
                    <span className="text-white/50">Type:</span>
                    <span className="px-1.5 py-0.5 bg-purple-500/20 rounded text-purple-300 text-[10px]">
                      {api.data.type}
                    </span>
                  </div>
                )}
                {api.url && (
                  <div className="text-[10px] text-white/40 mt-1 truncate">
                    {api.url}
                  </div>
                )}
              </div>
            )}

            {api.lastCheck && (
              <div className="text-xs text-white/40 mt-1">
                Last check: {api.lastCheck.toLocaleTimeString()}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

