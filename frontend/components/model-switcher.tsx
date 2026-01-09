"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useApi } from "@/lib/api-client";

interface ModelService {
  service_id: string;
  model_id: string;
  status: "healthy" | "unhealthy" | "stopped";
  container_status: string;
  port: string;
  base_url: string;
  container_id?: string;
  container_name?: string;
}

/**
 * ModelSwitcher Component
 * 
 * Shows a dropdown to switch between loaded models when multiple models are running.
 * Only displays when 2+ models are loaded and healthy.
 */
export function ModelSwitcher({ 
  selectedModel, 
  onModelSelect 
}: { 
  selectedModel: string | null;
  onModelSelect: (modelId: string) => void;
}) {
  const [loadedModels, setLoadedModels] = useState<ModelService[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const { get } = useApi();

  // FIXED: Use ref to prevent loops
  const getRef = useRef(get);
  useEffect(() => {
    getRef.current = get;
  }, [get]);
  
  const loadActiveModels = useCallback(async () => {
    try {
      const response = await getRef.current("/api/services");
      const services = response.services || [];
      
      // Filter only running LLM models (even if unhealthy - they might still work)
      const healthyModels = services.filter((s: any) => 
        s.type === "llm" &&
        s.container_status === "running" &&
        (s.container_id || s.container_name)
      );
      
      setLoadedModels(healthyModels);
    } catch (error) {
      console.error("Failed to load active models:", error);
      setLoadedModels([]);
    }
  }, []); // Empty deps - use ref instead

  // Load models on mount only - NO PERIODIC CHECKS to reduce requests
  // FIXED: Empty deps to prevent loops
  useEffect(() => {
    loadActiveModels();
    // REMOVED: Periodic refresh - too many requests
    // User can manually refresh by closing/reopening dropdown
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Only run once on mount

  // Only show if 2+ models are loaded
  if (loadedModels.length < 2) {
    return null;
  }

  // Find current model in loaded models
  const currentModel = loadedModels.find(m => m.model_id === selectedModel);
  const displayName = currentModel 
    ? currentModel.model_id.split('/').pop() || currentModel.model_id
    : selectedModel?.split('/').pop() || selectedModel || "Select model";

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="bg-blue-500/20 hover:bg-blue-500/30 rounded-lg border border-blue-500/30 px-4 py-1.5 h-8 flex items-center gap-2 transition-colors text-xs text-white/90 font-medium backdrop-blur-sm"
        title={`Switch model (${loadedModels.length} loaded)`}
      >
        <span className="text-xs">Model:</span>
        <span className="text-xs font-semibold truncate max-w-[120px]">{displayName}</span>
        <svg 
          className={`w-3 h-3 text-white/60 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          fill="none" 
          stroke="currentColor" 
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute top-full right-0 mt-2 w-64 bg-gray-900/95 backdrop-blur-xl border border-white/30 rounded-xl shadow-2xl z-[10001] pointer-events-auto">
          <div className="p-2">
            <div className="text-xs font-semibold text-white/70 uppercase tracking-wide px-2 py-1.5 mb-1">
              Loaded Models ({loadedModels.length})
            </div>
            <div className="space-y-1 max-h-64 overflow-y-auto">
              {loadedModels.map((model) => {
                const modelDisplayName = model.model_id.split('/').pop() || model.model_id;
                const isSelected = model.model_id === selectedModel;
                
                return (
                  <button
                    key={model.service_id}
                    onClick={() => {
                      onModelSelect(model.model_id);
                      setIsOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-all ${
                      isSelected
                        ? "bg-blue-600/30 border border-blue-500/50 text-white"
                        : "bg-white/5 border border-white/10 text-white/70 hover:bg-white/10 hover:text-white/90"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {isSelected && (
                        <div className="w-1.5 h-1.5 bg-blue-400 rounded-full flex-shrink-0"></div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="truncate font-medium">{modelDisplayName}</div>
                        <div className="text-[10px] text-white/50 mt-0.5">
                          Port: {model.port} • {model.container_name?.split('_').pop() || 'container'}
                        </div>
                      </div>
                      {isSelected && (
                        <div className="text-[10px] text-blue-300">Active</div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
