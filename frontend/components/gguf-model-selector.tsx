"use client";

import React, { useState, useEffect } from "react";
import { ChevronDown, PlayCircle, Circle } from "lucide-react";

interface GGUFModel {
  filename: string;
  path: string;
  size_mb: number;
  container_name: string | null;
  port: number | null;
  status: string;
}

/**
 * GGUF Model Selector with Auto-Start
 * 
 * Shows all .gguf files from /models/files/
 * When user selects a model:
 * - If running: Use it immediately
 * - If not running: Auto-start it first, then use it
 * 
 * Simple UX: Select model = Use model (auto-start if needed)
 */
export function GGUFModelSelector({
  selectedModel,
  onModelSelect,
}: {
  selectedModel: string | null;
  onModelSelect: (filename: string, port: number) => void;
}) {
  const [models, setModels] = useState<GGUFModel[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [startingModel, setStartingModel] = useState<string | null>(null);

  // Load all GGUF models
  const loadModels = async () => {
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001";
      const response = await fetch(`${apiUrl}/api/gguf-models/scan`);
      if (response.ok) {
        const data = await response.json();
        setModels(data.models || []);
      }
    } catch (error) {
      console.error("Failed to load GGUF models:", error);
    }
  };

  // Load models on mount and when dropdown opens
  useEffect(() => {
    loadModels();
    const interval = setInterval(() => {
      if (isOpen) {
        loadModels();
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [isOpen]);

  // Auto-start model when selected
  const handleModelSelect = async (model: GGUFModel) => {
    setIsOpen(false);

    // If already running, just select it
    if (model.status === "running" && model.port) {
      onModelSelect(model.filename, model.port);
      return;
    }

    // Otherwise, start it first
    setStartingModel(model.filename);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001";
      const response = await fetch(`${apiUrl}/api/gguf-models/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: model.filename }), // No port passed, let backend find one
      });

      if (response.ok) {
        const data = await response.json();
        const assignedPort = data.port;
        
        // Wait a bit for container to be ready
        await new Promise((resolve) => setTimeout(resolve, 2000));
        
        // Reload models to get updated status
        await loadModels();
        
        // Select the model with the assigned port
        onModelSelect(model.filename, assignedPort);
      } else {
        const error = await response.json();
        alert(`Failed to start model: ${error.detail}`);
      }
    } catch (error) {
      console.error("Error starting model:", error);
      alert("Failed to start model. Check console for details.");
    } finally {
      setStartingModel(null);
    }
  };

  // Find current model
  const currentModel = models.find((m) => m.filename === selectedModel);
  const displayName = currentModel
    ? currentModel.filename.replace(".gguf", "")
    : selectedModel?.replace(".gguf", "") || "Select Model";

  const runningModels = models.filter((m) => m.status === "running");
  const availableModels = models.filter((m) => m.status !== "running");

  return (
    <div className="relative w-full">
      {/* Selector Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        disabled={startingModel !== null}
        className="w-full bg-white/5 hover:bg-white/10 rounded-lg border border-white/20 px-4 py-3 flex items-center justify-between transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <div className="flex items-center gap-3">
          {currentModel?.status === "running" ? (
            <Circle className="w-4 h-4 text-green-400 fill-green-400" />
          ) : (
            <Circle className="w-4 h-4 text-gray-400" />
          )}
          <div className="text-left">
            <div className="text-sm font-medium text-white">
              {startingModel
                ? `Starting ${startingModel.replace(".gguf", "")}...`
                : displayName}
            </div>
            {currentModel && (
              <div className="text-xs text-white/60">
                {currentModel.size_mb.toFixed(0)} MB
                {currentModel.status === "running" && currentModel.port && (
                  <span> • Port {currentModel.port}</span>
                )}
              </div>
            )}
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-white/60 transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-gray-900/95 backdrop-blur-xl border border-white/30 rounded-xl shadow-2xl z-50 max-h-96 overflow-y-auto">
          <div className="p-2">
            {/* Running Models */}
            {runningModels.length > 0 && (
              <div className="mb-2">
                <div className="text-xs font-semibold text-white/50 uppercase tracking-wide px-3 py-2">
                  Running ({runningModels.length})
                </div>
                <div className="space-y-1">
                  {runningModels.map((model) => (
                    <button
                      key={model.filename}
                      onClick={() => handleModelSelect(model)}
                      className={`w-full text-left px-3 py-2.5 rounded-lg transition-all ${
                        model.filename === selectedModel
                          ? "bg-green-600/30 border border-green-500/50"
                          : "bg-white/5 border border-white/10 hover:bg-white/10"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Circle className="w-3 h-3 text-green-400 fill-green-400 flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-white truncate">
                            {model.filename.replace(".gguf", "")}
                          </div>
                          <div className="text-xs text-white/60">
                            {model.size_mb.toFixed(0)} MB • Port {model.port}
                          </div>
                        </div>
                        {model.filename === selectedModel && (
                          <div className="text-xs text-green-300 flex-shrink-0">
                            Active
                          </div>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Available Models */}
            {availableModels.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-white/50 uppercase tracking-wide px-3 py-2">
                  Available ({availableModels.length})
                </div>
                <div className="space-y-1">
                  {availableModels.map((model) => (
                    <button
                      key={model.filename}
                      onClick={() => handleModelSelect(model)}
                      disabled={startingModel === model.filename}
                      className="w-full text-left px-3 py-2.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <div className="flex items-center gap-3">
                        {startingModel === model.filename ? (
                          <div className="w-3 h-3 border-2 border-blue-400 border-t-transparent rounded-full animate-spin flex-shrink-0"></div>
                        ) : (
                          <PlayCircle className="w-3 h-3 text-white/40 flex-shrink-0" />
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-white/80 truncate">
                            {model.filename.replace(".gguf", "")}
                          </div>
                          <div className="text-xs text-white/50">
                            {model.size_mb.toFixed(0)} MB
                            {startingModel === model.filename && (
                              <span className="ml-2 text-blue-400">Starting...</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* No Models */}
            {models.length === 0 && (
              <div className="text-center py-8 text-white/50 text-sm">
                No .gguf models found
                <div className="text-xs text-white/30 mt-1">
                  Add files to models/files/
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

