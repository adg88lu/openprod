"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useApi } from "@/lib/api-client";

/**
 * Model Interface
 * 
 * Repräsentiert ein einzelnes Model von LM Studio:
 * - id: Model-ID (z.B. "openai/gpt-oss-20b")
 * - name: Anzeigename (kann gleich id sein)
 */
interface Model {
  id: string;
  name?: string;
  display_name?: string;
  source?: "local" | "lm_studio"; // Where the model comes from
  path?: string;
  format?: string;
  type?: string;
  isLoaded?: boolean; // Whether this model is currently loaded in a container
}

/**
 * ModelSelector Component
 * 
 * Zeigt eine scrollbare Liste aller verfügbaren Models von LM Studio.
 * 
 * Features:
 * - Lädt Models von LM Studio via /v1/models Endpoint
 * - Scrollbare Liste für viele Models
 * - Auswahl eines aktiven Models
 * - Speichert Auswahl in localStorage
 * - Auto-Refresh alle 30 Sekunden
 * 
 * Verwendung:
 * - Wird über dem Chat-Interface angezeigt
 * - Ausgewähltes Model wird für Chat-Requests verwendet
 * 
 * @param onModelSelect - Callback-Funktion, die mit ausgewählter Model-ID aufgerufen wird
 */
export function ModelSelector({ onModelSelect }: { onModelSelect?: (modelId: string) => void }) {
  // State für alle verfügbaren Models
  const [models, setModels] = useState<Model[]>([]);
  
  // State für geladene Modelle (running containers)
  const [loadedModelIds, setLoadedModelIds] = useState<Set<string>>(new Set());
  
  // State für aktives/ausgewähltes Model
  const [selectedModel, setSelectedModel] = useState<string | null>(null);
  
  // Loading-State während Models geladen werden
  const [loading, setLoading] = useState(false);
  
  // Error-State falls Laden fehlschlägt
  const [error, setError] = useState<string | null>(null);
  
  // State to track if selected model is actually loaded in a container
  const [isModelLoaded, setIsModelLoaded] = useState<boolean>(true);
  
  // State for pulsing animation (5 seconds)
  const [isPulsing, setIsPulsing] = useState<boolean>(false);
  
  // API-Client für Backend-Kommunikation
  const { get, post } = useApi();
  
  // FIXED: Use ref to prevent useEffect loops
  const getRef = useRef(get);
  const postRef = useRef(post);
  useEffect(() => {
    getRef.current = get;
    postRef.current = post;
  }, [get, post]);
  
  // State for starting model
  const [startingModel, setStartingModel] = useState<string | null>(null);

  /**
   * Lädt geladene Modelle (running containers) von /api/services
   * WICHTIG: Verwendet useApi() für Auth-Header
   */
  const fetchLoadedModels = async (): Promise<Set<string>> => {
    try {
      const response = await getRef.current("/api/services");
      const services = response.services || [];
      
      // Extract model IDs from running, healthy containers
      const loadedIds = new Set<string>();
      const normalizeId = (id: string) => (id || '').toLowerCase().trim().replace(/[\s\-_]/g, '');
      
      services.forEach((s: any) => {
        // CRITICAL: Only show models that are running AND healthy
        // User explicitly said: "they should work, not show anything bad"
        const isHealthy = s.status === "healthy" || (s.health && s.health.healthy === true);
        const isRunning = s.container_status === "running";
        
        if (isRunning && isHealthy &&
            (s.container_id || s.container_name) &&
            s.model_id &&
            s.type === "llm") {
          loadedIds.add(s.model_id);
        }
      });
      
      return loadedIds;
    } catch (err) {
      console.error("Failed to fetch loaded models:", err);
      return new Set();
    }
  };

  /**
   * Lädt Models von Dateisystem (AVAILABLE models, not just loaded)
   * 
   * Ablauf:
   * 1. GET-Request an /api/llm/models (zeigt ALLE verfügbaren Model-Dateien)
   * 2. GET-Request an /api/services (zeigt geladene Modelle)
   * 3. Markiert Models als geladen/nicht geladen
   * 4. Sortiert: Geladene zuerst
   * 
   * Wichtig:
   * - Zeigt ALLE verfügbaren Models (Dateien auf Disk)
   * - Markiert welche geladen sind
   * - Wählt automatisch ein geladenes Modell als Default
   */
  const fetchModels = async () => {
    setLoading(true);
    setError(null);
    
    try {
      // SCAN GGUF FILES FROM models/files FOLDER
      // This directly shows what's in the models folder!
      const data = await getRef.current("/api/gguf-models/scan");
      
      // Get loaded models (running containers)
      const loadedIds = await fetchLoadedModels();
      setLoadedModelIds(loadedIds);
      
      // Helper to normalize model IDs for comparison
      const normalizeId = (id: string) => (id || '').toLowerCase().trim().replace(/[\s\-_]/g, '');
      const isModelLoaded = (filename: string) => {
        // Check if this GGUF file has a running container
        const normalized = normalizeId(filename);
        for (const loadedId of loadedIds) {
          if (normalizeId(loadedId).includes(normalized) || normalized.includes(normalizeId(loadedId))) {
            return true;
          }
        }
        return false;
      };
      
      // Map GGUF files to model list
      const ggufModels = data.models || [];
      const modelList = ggufModels.map((m: any) => {
        // Use filename as ID (clean)
        const modelId = m.filename.replace('.gguf', '');
        return {
          id: modelId,
          name: modelId,
          display_name: modelId,
          source: "gguf", // Mark as GGUF
          path: m.path,
          format: "gguf",
          type: "llm",
          size_mb: m.size_mb,
          status: m.status,
          port: m.port,
          container_name: m.container_name,
          isLoaded: m.status === "running" // Running = loaded
        };
      });
      
      if (modelList.length === 0) {
        setError("No .gguf models found in models/files folder!");
        setModels([]);
        return;
      }
      
      // Sort: Loaded models first
      const sortedModels = [...modelList].sort((a, b) => {
        if (a.isLoaded && !b.isLoaded) return -1;
        if (!a.isLoaded && b.isLoaded) return 1;
        return (a.display_name || a.id).localeCompare(b.display_name || b.id);
      });
      
      setModels(sortedModels);
      
      // Auto-fix selection if saved/selected model is NOT loaded anymore
      const hasLoadedModels = sortedModels.some(m => m.isLoaded);
      const selectedIsLoaded = selectedModel ? isModelLoaded(selectedModel) : false;
      
      // If nothing selected, pick a loaded model (if any)
      if (!selectedModel && hasLoadedModels) {
        const firstLoaded = sortedModels.find(m => m.isLoaded);
        if (firstLoaded) {
          setSelectedModel(firstLoaded.id);
          onModelSelect?.(firstLoaded.id);
          localStorage.setItem("selected_model", firstLoaded.id);
        }
      }
      
      // If selected model is not loaded, fall back to first loaded or clear selection
      if (selectedModel && !selectedIsLoaded) {
        const firstLoaded = sortedModels.find(m => m.isLoaded);
        if (firstLoaded) {
          setSelectedModel(firstLoaded.id);
          onModelSelect?.(firstLoaded.id);
          localStorage.setItem("selected_model", firstLoaded.id);
          setError(null);
        } else {
          // No loaded models at all
          setSelectedModel(null);
          localStorage.removeItem("selected_model");
          setError("No loaded model available. Please load a model.");
        }
      }
    } catch (err: any) {
      console.error("Failed to fetch models:", err);
      setError(err.message || "Failed to load models from filesystem.");
      setModels([]);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Lädt gespeicherte Model-Auswahl aus localStorage
   * 
   * Beim Mount wird geprüft, ob eine Model-Auswahl gespeichert ist.
   * Falls ja, wird diese wiederhergestellt.
   */
  useEffect(() => {
    const saved = localStorage.getItem("selected_model");
    if (saved) {
      setSelectedModel(saved);
      onModelSelect?.(saved);
    }
  }, []);

  /**
   * Check if selected model is actually loaded in a container
   * FIXED: Use ref instead of get in deps to prevent loops
   */
  const checkModelLoaded = useCallback(async () => {
    if (!selectedModel) {
      setIsModelLoaded(true); // No model selected, don't show error
      return;
    }
    
    try {
      // WICHTIG: Verwende useApi() für Auth-Header
      const response = await getRef.current("/api/services");
      const services = response.services || [];
      
      // Check if selected model is running in a healthy container
      const normalizeId = (id: string) => (id || '').toLowerCase().trim().replace(/[\s\-_]/g, '');
      const selectedId = selectedModel.toLowerCase().trim();
      const normalizedSelected = normalizeId(selectedModel);
      
      const isLoaded = services.some((s: any) => {
        const sModelId = (s.model_id || '').toLowerCase().trim();
        const normalizedS = normalizeId(s.model_id || '');
        
        // Check if model matches
        const matches = sModelId === selectedId || 
                       (normalizedS && normalizedSelected && normalizedS === normalizedSelected && normalizedSelected.length > 3);
        
        if (matches) {
          // CRITICAL: Only consider loaded if running AND healthy
          const isHealthy = s.status === "healthy" || (s.health && s.health.healthy === true);
          return s.container_status === "running" &&
                 isHealthy &&
                 (s.container_id || s.container_name) &&
                 s.type === "llm";
        }
        
        return false;
      });
      
      setIsModelLoaded(isLoaded);
      
      // If not loaded, clear selection so UI doesn't show unreachable model
      if (!isLoaded) {
        setSelectedModel(null);
        localStorage.removeItem("selected_model");
        setError("Selected model is not loaded. Please load a model first.");
      }
      
      // If model is not loaded, start pulsing animation for 5 seconds
      if (!isLoaded) {
        setIsPulsing(true);
        setTimeout(() => {
          setIsPulsing(false);
        }, 5000);
      } else {
        setIsPulsing(false);
      }
    } catch (err) {
      console.error("Failed to check if model is loaded:", err);
      setIsModelLoaded(true); // On error, assume loaded
    }
  }, [selectedModel]); // Only depend on selectedModel
  
  /**
   * Initiales Laden der Models beim Mount
   * 
   * Lädt Models sofort beim ersten Render.
   * FIXED: Empty deps array - only run once on mount
   */
  useEffect(() => {
    fetchModels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Only run once on mount
  
  /**
   * Check if model is loaded whenever selectedModel changes
   * NO PERIODIC CHECKS - only on selection change to reduce requests
   * FIXED: Removed checkModelLoaded from deps to prevent loops
   */
  useEffect(() => {
    if (selectedModel) {
      checkModelLoaded();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedModel]); // Only depend on selectedModel, not checkModelLoaded

  /**
   * Auto-Refresh: Models alle 30 Minuten
   * 
   * REMOVED: Periodic loaded status checks - too many requests
   * Loaded status is checked only when:
   * - Component mounts
   * - Model is selected
   * - User manually refreshes
   * 
   * FIXED: Use ref to prevent loops
   */
  useEffect(() => {
    const fetchModelsRef = () => fetchModels();
    const modelIntervalId = setInterval(fetchModelsRef, 1800000); // Alle 30 Minuten (1800 Sekunden)
    
    // REMOVED: Periodic loaded status refresh - was causing too many requests
    
    return () => {
      clearInterval(modelIntervalId);
    };
  }, []);

  /**
   * Wählt ein Model aus und startet es falls nötig
   * 
   * @param modelId - ID des auszuwählenden Models
   */
  const selectModel = async (modelId: string) => {
    const model = models.find(m => m.id === modelId);
    
    if (!model) {
      console.error("Model not found:", modelId);
      return;
    }
    
    // Check if model is already running
    if (model.isLoaded) {
      // Already running, just select it
      setSelectedModel(modelId);
      localStorage.setItem("selected_model", modelId);
      onModelSelect?.(modelId);
      setIsOpen(false);
      return;
    }
    
    // Model not running - START IT!
    console.log("🚀 Starting model:", modelId);
    setStartingModel(modelId);
    setError(null);
    
    try {
      // Call start endpoint (PUBLIC - no auth needed)
      // Port will be auto-assigned by backend
      const filename = `${modelId}.gguf`;
      console.log(`📡 Calling /api/gguf-models/start with filename=${filename} (auto-port)`);
      
      // Use direct fetch (no auth) since endpoint is PUBLIC
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
      const response = await fetch(`${apiUrl}/api/gguf-models/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: filename
          // port: auto-assigned by backend
        })
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ detail: "Unknown error" }));
        throw new Error(errorData.detail || `HTTP ${response.status}`);
      }
      
      const data = await response.json();
      
      console.log("✅ Model start response:", data);
      
      // Wait for container to be ready
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      // Reload models to get updated status
      await fetchModels();
      
      // Select the model
      setSelectedModel(modelId);
      localStorage.setItem("selected_model", modelId);
      onModelSelect?.(modelId);
      setIsOpen(false);
      
      console.log(`✅ Model ${modelId} started and selected!`);
      
    } catch (error: any) {
      console.error("❌ Failed to start model:", error);
      setError(`Failed to start model: ${error.message || "Unknown error"}`);
    } finally {
      setStartingModel(null);
    }
  };

  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="relative">
      {/* Dropdown Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`bg-blue-500/20 hover:bg-blue-500/30 rounded-lg border px-5 h-12 flex items-center gap-2 transition-all text-sm text-white/90 font-medium backdrop-blur-sm relative ${
          isPulsing && !isModelLoaded
            ? "border-blue-400/80 shadow-[0_0_20px_rgba(96,165,250,0.6)] animate-pulse"
            : "border-blue-500/30"
        }`}
        title={selectedModel || "Select model"}
      >
        <span className="text-sm">Model</span>
        {/* Hint when model is not loaded */}
        {isPulsing && !isModelLoaded && (
          <span className="text-xs text-blue-300/80 animate-pulse ml-1">
            (load model)
          </span>
        )}
      </button>

      {/* Dropdown Content */}
      {isOpen && (
        <div className="absolute bottom-full left-0 mb-2 w-64 bg-white/10 backdrop-blur-xl border border-white/20 rounded-xl shadow-2xl z-[100] pointer-events-auto max-h-64 flex flex-col">
          {/* Header mit Titel und Refresh-Button */}
          <div className="flex items-center justify-between p-3 border-b border-white/10 flex-shrink-0">
            <h3 className="text-xs font-semibold text-white/90 uppercase tracking-wide">
              Models
            </h3>
            <button
              onClick={fetchModels}
              disabled={loading}
              className="text-xs text-white/60 hover:text-white/90 transition-colors disabled:opacity-50"
              title="Refresh models"
            >
              {loading ? "..." : "↻"}
            </button>
          </div>

          {/* Model-Liste - Scrollbar (kleiner) */}
          <div className="flex-1 overflow-y-auto space-y-1 min-h-0 p-2" style={{ scrollbarWidth: 'thin', msOverflowStyle: 'auto' }}>
        {loading && models.length === 0 ? (
          <div className="text-white/60 text-sm text-center py-4">Loading models...</div>
        ) : error ? (
          <div className="text-white/60 text-xs text-center py-4 px-2">
            {error.includes("Connection failed") || error.includes("unreachable") ? (
              <>
                <div className="text-red-400/80 mb-2">⚠️ Backend connection failed</div>
                <div className="text-white/50 text-[10px] mb-2">
                  Please check if backend is running at http://localhost:5001
                </div>
                <button
                  onClick={fetchModels}
                  className="block mt-2 text-blue-400 hover:text-blue-300 underline text-xs"
                >
                  Retry
                </button>
              </>
            ) : (
              <>
                {error}
                <button
                  onClick={fetchModels}
                  className="block mt-2 text-blue-400 hover:text-blue-300 underline"
                >
                  Retry
                </button>
              </>
            )}
          </div>
        ) : models.length === 0 ? (
          <div className="text-white/60 text-xs text-center py-4 px-2">
            No .gguf models found!
            <div className="mt-2 text-white/50 text-[10px]">
              Place .gguf files in: models/files/
            </div>
          </div>
        ) : (
          <>
            {/* Loaded Models Section */}
            {models.filter(m => m.isLoaded).length > 0 && (
              <>
                <div className="text-xs font-semibold text-white/70 uppercase tracking-wide px-2 py-1.5 flex items-center gap-2">
                  <div className="w-2 h-2 bg-green-400 rounded-full"></div>
                  Loaded ({models.filter(m => m.isLoaded).length})
                </div>
                {models.filter(m => m.isLoaded).map((model) => (
                  <button
                    key={model.id}
                    onClick={() => selectModel(model.id)}
                    disabled={startingModel === model.id}
                    className={`w-full text-left px-2 py-1.5 rounded text-xs transition-all ${
                      selectedModel === model.id
                        ? "bg-blue-600/30 border border-blue-500/50 text-white"
                        : "bg-green-500/10 border border-green-500/20 text-white/80 hover:bg-green-500/20 hover:text-white"
                    } ${startingModel === model.id ? "opacity-50 cursor-wait" : ""}`}
                  >
                    <div className="flex items-center gap-1.5">
                      {selectedModel === model.id && (
                        <div className="w-1 h-1 bg-blue-400 rounded-full flex-shrink-0"></div>
                      )}
                      <div className="w-1.5 h-1.5 bg-green-400 rounded-full flex-shrink-0"></div>
                      <span className="truncate text-xs">{model.display_name || model.name || model.id}</span>
                    </div>
                  </button>
                ))}
              </>
            )}
            
            {/* Not Loaded Models Section */}
            {models.filter(m => !m.isLoaded).length > 0 && (
              <>
                {models.filter(m => m.isLoaded).length > 0 && (
                  <div className="h-px bg-white/10 my-1 mx-2"></div>
                )}
                <div className="text-xs font-semibold text-white/50 uppercase tracking-wide px-2 py-1.5">
                  Available ({models.filter(m => !m.isLoaded).length})
                </div>
                {models.filter(m => !m.isLoaded).map((model) => (
                  <button
                    key={model.id}
                    onClick={() => selectModel(model.id)}
                    disabled={startingModel === model.id}
                    className={`w-full text-left px-2 py-1.5 rounded text-xs transition-all ${
                      selectedModel === model.id
                        ? "bg-blue-600/30 border border-blue-500/50 text-white"
                        : "bg-white/5 border border-white/10 text-white/60 hover:bg-white/10 hover:text-white/80"
                    } ${startingModel === model.id ? "opacity-50 cursor-wait" : ""}`}
                  >
                    <div className="flex items-center gap-1.5">
                      {startingModel === model.id ? (
                        <div className="w-3 h-3 border-2 border-blue-400 border-t-transparent rounded-full animate-spin flex-shrink-0"></div>
                      ) : selectedModel === model.id ? (
                        <div className="w-1 h-1 bg-blue-400 rounded-full flex-shrink-0"></div>
                      ) : null}
                      <span className="truncate text-xs">
                        {model.display_name || model.name || model.id}
                        {startingModel === model.id && " (Starting...)"}
                      </span>
                    </div>
                  </button>
                ))}
              </>
            )}
          </>
        )}
          </div>

          {/* Aktives Model anzeigen (kompakt) */}
          {selectedModel && (
            <div className="p-2 pt-2 border-t border-white/10 flex-shrink-0">
              <div className="text-xs text-white/60 truncate" title={selectedModel}>
                Active: {selectedModel}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

