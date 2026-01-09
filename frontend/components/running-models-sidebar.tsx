"use client";

import React, { useState, useEffect } from "react";
import { useApi } from "@/lib/api-client";
import { Activity, Cpu, Zap, Link as LinkIcon, ExternalLink, ChevronRight, BarChart3 } from "lucide-react";

interface RunningModel {
  service_id: string;
  model_id: string;
  type: "llm" | "image" | "custom";
  provider: string;
  status: "healthy" | "unhealthy" | "stopped";
  port: string;
  base_url: string | null;
  health: {
    healthy?: boolean;
    response_time_ms?: number;
  };
  connected_workflows?: string[]; // Simuliere n8n Workflows
}

export function RunningModelsSidebar() {
  const [models, setModels] = useState<RunningModel[]>([]);
  const [loading, setLoading] = useState(true);
  const { get } = useApi();
  const [selectedModelId, setSelectedModelId] = useState<string | null>(null);

  const fetchModels = async () => {
    try {
      setLoading(true);
      const response = await get("/api/services").catch(err => {
        console.error("Failed to fetch services in sidebar:", err);
        return { services: [] };
      });
      
      const services = response?.services || [];
      if (!Array.isArray(services)) {
        console.warn("Expected services array in sidebar, got:", typeof services);
        setModels([]);
        return;
      }
      
      // Filtere nur laufende Modelle
      const runningOnes = services.filter((s: any) => 
        (s.container_status === "running" || s.status === "healthy") && s.type === "llm"
      ).map((s: any) => ({
        ...s,
        // Mocking some workflows for visual feedback
        connected_workflows: (s.model_id || "").includes("gpt") ? ["n8n-chat-flow", "cursor-agent"] : ["n8n-data-processing"]
      }));
      
      setModels(runningOnes);
    } catch (error) {
      console.error("Failed to fetch running models:", error);
      setModels([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchModels();
    const interval = setInterval(fetchModels, 5000);
    return () => clearInterval(interval);
  }, []);

  if (loading && models.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-40 space-y-3">
        <div className="w-6 h-6 border-2 border-purple-500/30 border-t-purple-500 rounded-full animate-spin"></div>
        <span className="text-[10px] text-white/20 uppercase tracking-widest">Scanning Flotte...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {models.length === 0 ? (
        <div className="p-8 text-center bg-white/[0.02] border border-white/[0.05] rounded-[2rem]">
          <Activity className="h-8 w-8 text-white/10 mx-auto mb-3" />
          <p className="text-xs text-white/30">Keine aktiven Modelle gefunden.</p>
          <p className="text-[10px] text-white/20 mt-1">Starte ein Modell in den Services.</p>
        </div>
      ) : (
        models.map((model) => (
          <div 
            key={model.service_id}
            onClick={() => setSelectedModelId(selectedModelId === model.service_id ? null : model.service_id)}
            className={`group relative p-5 bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.05] hover:border-purple-500/30 rounded-[2rem] transition-all duration-500 cursor-pointer ${
              selectedModelId === model.service_id ? 'ring-1 ring-purple-500/50 bg-white/[0.08]' : ''
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-3">
                <div className="relative">
                  <div className="w-2.5 h-2.5 bg-green-500 rounded-full shadow-[0_0_10px_rgba(34,197,94,0.4)]"></div>
                  <div className="absolute inset-0 w-2.5 h-2.5 bg-green-500 rounded-full animate-ping opacity-40"></div>
                </div>
                <span className="text-xs font-bold text-white/80 tracking-tight truncate max-w-[140px]">
                  {model.model_id}
                </span>
              </div>
              <ChevronRight className={`h-4 w-4 text-white/20 transition-transform duration-500 ${
                selectedModelId === model.service_id ? 'rotate-90 text-purple-400' : 'group-hover:translate-x-1'
              }`} />
            </div>

            {/* Workflow Badges */}
            <div className="flex flex-wrap gap-1.5 mb-3">
              {model.connected_workflows?.map((wf, idx) => (
                <div key={idx} className="flex items-center gap-1 px-2 py-0.5 bg-purple-500/10 border border-purple-500/20 rounded-full">
                  <LinkIcon className="h-2 w-2 text-purple-400" />
                  <span className="text-[9px] text-purple-300/80 font-medium">{wf}</span>
                </div>
              ))}
            </div>

            {/* Detailed Info (Expandable) */}
            {selectedModelId === model.service_id && (
              <div className="mt-4 pt-4 border-t border-white/5 space-y-3 animate-in fade-in slide-in-from-top-2 duration-500">
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-3 bg-black/20 rounded-2xl border border-white/5">
                    <div className="flex items-center gap-2 mb-1">
                      <Zap className="h-3 w-3 text-yellow-400/60" />
                      <span className="text-[9px] uppercase tracking-widest text-white/30">Latency</span>
                    </div>
                    <span className="text-xs font-mono text-white/70">{model.health?.response_time_ms ? `${Math.round(model.health.response_time_ms)}ms` : '---'}</span>
                  </div>
                  <div className="p-3 bg-black/20 rounded-2xl border border-white/5">
                    <div className="flex items-center gap-2 mb-1">
                      <BarChart3 className="h-3 w-3 text-blue-400/60" />
                      <span className="text-[9px] uppercase tracking-widest text-white/30">Status</span>
                    </div>
                    <span className="text-xs font-mono text-white/70">Healthy</span>
                  </div>
                </div>
                
                <div className="p-3 bg-black/20 rounded-2xl border border-white/5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Cpu className="h-3 w-3 text-purple-400/60" />
                    <span className="text-[9px] uppercase tracking-widest text-white/30">Port</span>
                  </div>
                  <span className="text-xs font-mono text-white/70">{model.port}</span>
                </div>

                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    // Link to Cursor/n8n settings or similar
                  }}
                  className="w-full py-2 bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/20 rounded-xl text-[10px] text-purple-300 font-bold uppercase tracking-widest transition-colors flex items-center justify-center gap-2"
                >
                  <ExternalLink className="h-3 w-3" />
                  Connect external
                </button>
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}

