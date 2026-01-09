"use client";

import React, { useState, useEffect } from "react";
import { useApi } from "@/lib/api-client";

interface Model {
  id: string;
  name?: string;
  object?: string;
}

/**
 * ModelManager Component
 * 
 * Manages models from LM Studio.
 * Will connect to LM Studio API in next step to fetch available models.
 */
export function ModelManager() {
  const [models, setModels] = useState<Model[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeModel, setActiveModel] = useState<string | null>(null);
  const { get } = useApi();

  const fetchModels = async () => {
    try {
      setLoading(true);
      // TODO: Connect to LM Studio API to fetch models
      // For now, check health endpoint
      const health = await get("/api/llm/health");
      if (health.available && health.models) {
        setModels(health.models.map((m: string) => ({ id: m, name: m })));
      }
    } catch (err) {
      console.error("Failed to fetch models:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchModels();
    // Auto-Refresh DEAKTIVIERT - minimale Hardware-Auslastung
    // const interval = setInterval(fetchModels, 180000);
    // return () => clearInterval(interval);
  }, []);

  return (
    <div className="bg-white/5 rounded-xl p-4 border border-white/10">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-white/90 uppercase tracking-wide">
          Models
        </h3>
        <button
          onClick={fetchModels}
          disabled={loading}
          className="text-xs text-white/60 hover:text-white/90 transition-colors"
        >
          {loading ? "..." : "↻"}
        </button>
      </div>

      {loading && models.length === 0 ? (
        <div className="text-white/60 text-sm">Loading models...</div>
      ) : models.length === 0 ? (
        <div className="text-white/60 text-sm space-y-2">
          <div>No models found.</div>
          <div className="text-xs text-white/40">
            Connect to LM Studio to see available models.
          </div>
        </div>
      ) : (
        <div className="space-y-2 max-h-[300px] overflow-y-auto" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
          {models.map((model) => (
            <div
              key={model.id}
              onClick={() => setActiveModel(model.id)}
              className={`p-3 rounded-lg cursor-pointer transition-all ${
                activeModel === model.id
                  ? "bg-blue-600/30 border border-blue-500/50"
                  : "bg-white/5 border border-white/10 hover:bg-white/10"
              }`}
            >
              <div className="text-sm font-medium text-white/90">
                {model.name || model.id}
              </div>
              {activeModel === model.id && (
                <div className="text-xs text-blue-400 mt-1">Active</div>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 pt-4 border-t border-white/10">
        <div className="text-xs text-white/60">
          LM Studio Connection
        </div>
        <div className="text-xs text-white/40 mt-1">
          http://localhost:1234
        </div>
      </div>
    </div>
  );
}

