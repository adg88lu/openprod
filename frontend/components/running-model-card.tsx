"use client";

import { useState, useEffect } from "react";
import { X } from "lucide-react";

interface RunningModel {
  name: string;
  port: number;
  status: string;
  url: string;
}

export function RunningModelCard() {
  const [models, setModels] = useState<RunningModel[]>([]);
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const fetchModels = async () => {
      try {
        // Get auth token from localStorage (standard LB danton token)
        const token = localStorage.getItem("auth_token");
        const headers: HeadersInit = {
          "Content-Type": "application/json"
        };
        if (token) {
          headers["Authorization"] = `Bearer ${token}`;
        }
        
        // Correct API URL (port 5001 for LB danton backend)
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001";
        const response = await fetch(`${apiUrl}/api/services`, { headers });
        const data = await response.json();
        
        // Filter only running LLM services
        const services = data.services || [];
        const llmModels = services.filter((s: any) => s.type === "llm" && s.container_status === "running");
        
        setModels(llmModels.map((m: any) => ({
          name: m.model_id || m.name,
          port: parseInt(m.port) || 0,
          status: m.status,
          url: m.base_url || `http://localhost:${m.port}`
        })));
      } catch (error) {
        console.error("Failed to fetch models in RunningModelCard:", error);
      }
    };

    if (isVisible) {
      fetchModels();
      const interval = setInterval(fetchModels, 5000);
      return () => clearInterval(interval);
    }
  }, [isVisible]);

  if (!isVisible || models.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 w-80 bg-gray-900/95 backdrop-blur-xl border border-white/20 rounded-xl shadow-2xl z-50">
      <div className="flex items-center justify-between p-3 border-b border-white/10">
        <h3 className="text-sm font-semibold text-white/90">Running Models</h3>
        <button
          onClick={() => setIsVisible(false)}
          className="text-white/60 hover:text-white/90 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-3 space-y-2">
        {models.map((model, idx) => (
          <div key={idx} className="p-2 bg-white/5 rounded-lg border border-white/10">
            <div className="flex items-center gap-2 mb-1">
              <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
              <span className="text-xs font-medium text-white/90 truncate">{model.name}</span>
            </div>
            <div className="text-xs text-white/60">Port: {model.port}</div>
            <div className="text-xs text-white/40 truncate">{model.url}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

