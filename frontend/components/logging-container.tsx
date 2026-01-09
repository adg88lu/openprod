"use client";

import React, { useState, useEffect } from "react";
import { useApi } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { Database, Activity, Shield, ChevronRight } from "lucide-react";

interface LogPreview {
  total_conversations: number;
  total_messages: number;
  requests_per_minute?: number;
  workflows_per_minute?: number;
}

/**
 * LoggingContainer Component
 * 
 * High-end glassy preview card for system audit logs.
 * Shows RPM and total interaction stats.
 */
export function LoggingContainer() {
  const [preview, setPreview] = useState<LogPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isClicked, setIsClicked] = useState(false);
  const { get } = useApi();
  const { isAuthenticated, isAdmin, user } = useAuth();

  const fetchPreview = async () => {
    if (!isAuthenticated) return;
    
    try {
      setLoading(true);
      setError(null);
      const data = await get("/api/logging/preview");
      setPreview(data);
    } catch (err: any) {
      console.error("Failed to fetch logging preview:", err);
      setError("Sync Error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchPreview();
      const interval = setInterval(fetchPreview, 60000); // Every minute
      return () => clearInterval(interval);
    }
  }, [isAuthenticated]);

  const handleClick = () => {
    setIsClicked(true);
    setTimeout(() => setIsClicked(false), 200);
    
    if (typeof window !== 'undefined') {
      window.open("/logging/database", "_blank", "width=1400,height=900");
    }
  };

  if (!isAuthenticated) return null;

  return (
    <div
      onClick={handleClick}
      className={`
        group relative overflow-hidden
        bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.05] hover:border-purple-500/30
        rounded-[2rem] p-5 cursor-pointer transition-all duration-500
        ${isClicked ? 'scale-[0.98] bg-white/[0.08]' : ''}
      `}
    >
      {/* Background Glow */}
      <div className="absolute top-0 right-0 w-24 h-24 bg-purple-500/10 blur-2xl rounded-full -mr-12 -mt-12 transition-opacity duration-500 opacity-0 group-hover:opacity-100"></div>

      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-purple-500/10 rounded-xl border border-purple-500/20">
            <Database className="h-3.5 w-3.5 text-purple-400" />
          </div>
          <div>
            <h3 className="text-[10px] font-bold text-white/90 uppercase tracking-[0.2em]">
              Audit Ledger
            </h3>
            <div className="flex items-center gap-1.5 mt-0.5">
              <Shield className="h-2.5 w-2.5 text-white/20" />
              <span className="text-[9px] text-white/20 uppercase tracking-widest font-bold">
                {isAdmin ? "Full Access" : "User Audit"}
              </span>
            </div>
          </div>
        </div>
        <ChevronRight className="h-4 w-4 text-white/10 group-hover:text-purple-400 group-hover:translate-x-1 transition-all duration-500" />
      </div>

              {error ? (
                <div className="text-red-400 text-[10px] font-bold uppercase tracking-widest bg-red-500/10 border border-red-500/20 rounded-xl p-2 text-center">
                  {error}
                </div>
              ) : loading && !preview ? (
                <div className="flex flex-col gap-2">
                  <div className="h-10 w-full bg-white/5 animate-pulse rounded-xl"></div>
                  <div className="h-10 w-full bg-white/5 animate-pulse rounded-xl"></div>
                </div>
              ) : preview ? (
                <div className="space-y-3">
                  {/* Main RPM Metric (Enhanced from copy 2) */}
                  {(preview.requests_per_minute ?? 0) > 0 && (
                    <div className="flex items-center justify-between bg-black/20 border border-white/5 rounded-2xl p-3">
                      <div className="flex items-center gap-3">
                        <div className="relative">
                          <Activity className="h-3 w-3 text-green-400" />
                          <div className="absolute inset-0 h-3 w-3 bg-green-400 blur-sm opacity-50"></div>
                        </div>
                        <span className="text-[10px] text-white/40 uppercase tracking-widest font-bold">Requests / Min</span>
                      </div>
                      <span className="text-sm font-mono font-bold text-green-400">{preview.requests_per_minute || 0}</span>
                    </div>
                  )}

                  {/* Stats Grid (Classic copy 2 style) */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-black/40 border border-white/5 rounded-2xl p-3 hover:bg-white/[0.05] transition-colors">
                      <div className="text-[9px] text-white/30 uppercase tracking-[0.15em] font-bold mb-1">Conversations</div>
                      <div className="text-sm font-mono font-bold text-white/90">{preview.total_conversations}</div>
                    </div>
                    <div className="bg-black/40 border border-white/5 rounded-2xl p-3 hover:bg-white/[0.05] transition-colors">
                      <div className="text-[9px] text-white/30 uppercase tracking-[0.15em] font-bold mb-1">Messages</div>
                      <div className="text-sm font-mono font-bold text-white/90">{preview.total_messages}</div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-white/20 text-[10px] text-center py-4 uppercase tracking-widest">
                  Initializing Ledger...
                </div>
              )}
    </div>
  );
}
