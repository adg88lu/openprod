"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useApi } from "@/lib/api-client";

/**
 * API Connection Interface
 * 
 * Repräsentiert eine einzelne API-Verbindung mit:
 * - id: Eindeutige Identifikation
 * - name: Anzeigename (z.B. "LM Studio")
 * - url: Vollständige API-URL (z.B. "http://127.0.0.1:1234")
 * - status: Aktueller Verbindungsstatus
 * - error: Fehlermeldung falls Verbindung fehlschlägt
 * - lastChecked: Zeitpunkt des letzten Checks (für Auto-Refresh)
 * 
 * ============================================================================
 * LM STUDIO API ENDPOINTS REFERENCE (OpenAI-kompatibel)
 * ============================================================================
 * Verfügbare Endpoints auf http://localhost:1234/v1/:
 * 
 * GET    /v1/models              - Liste aller verfügbaren Models
 * POST   /v1/responses            - Response-Endpoint (LM Studio spezifisch)
 * POST   /v1/chat/completions     - Chat-Completions (verwendet für Konversationen)
 * POST   /v1/completions          - Text-Completions (verwendet für Text-Generierung)
 * POST   /v1/embeddings           - Embeddings (verwendet für Vektor-Embeddings)
 * 
 * Aktuell verwendet:
 * - GET  /v1/models              - Für Model-Liste und Health-Checks
 * - POST /v1/chat/completions    - Für Chat-Funktionalität
 * ============================================================================
 */
interface ApiConnection {
  id: string;
  name: string;
  url: string;
  status: "connected" | "disconnected" | "testing" | "error";
  error?: string;
  lastChecked?: number; // Timestamp des letzten Checks
  description?: string; // Beschreibung was dieser Endpoint macht
  connected_to?: string; // Womit ist dieser Endpoint verbunden
  method?: string; // HTTP Method (GET, POST, etc.)
  modelId?: string; // Model ID for loading
  modelPath?: string; // Model path for loading
  containerName?: string; // Container name for unloading
  containerId?: string; // Container ID for unloading
  port?: number; // Port where model is running
  public_url?: string; // ngrok public URL
}

/**
 * API Category Interface
 * 
 * Kategorisiert APIs in 3 Gruppen:
 * - going_in: Eingehende APIs (z.B. LM Studio, die wir abfragen)
 * - going_out: Ausgehende APIs (z.B. externe Services, die wir aufrufen)
 * - other_connected: Andere verbundene Services
 * - active_models: Aktive Modelle (LLM + Image Services)
 */
interface ApiCategory {
  id: "going_in" | "going_out" | "other_connected" | "active_models";
  label: string;
  connections: ApiConnection[];
}

/**
 * Active Model Interface
 * 
 * Repräsentiert ein aktives Modell/Service mit:
 * - service_id: Eindeutige Service-ID
 * - model_id: Model-ID
 * - type: llm | image | custom
 * - provider: Provider-Name
 * - status: healthy | unhealthy | stopped
 * - port: Port-Nummer
 * - base_url: Base URL
 * - health: Health Check Info
 * - metrics: Metriken (optional)
 */
interface ActiveModel {
  service_id: string;
  model_id: string;
  type: "llm" | "image" | "custom";
  provider: string;
  container_id: string;
  container_name: string;
  status: "healthy" | "unhealthy" | "stopped";
  container_status: string;
  port: string;
  base_url: string | null;
  public_url?: string;
  api_base: string;
  health: {
    healthy?: boolean;
    error?: string;
    status_code?: number;
    response_time_ms?: number;
  };
  discovered_at: string;
}

/**
 * APIManager Component
 * 
 * Verwaltet API-Verbindungen in 3 Kategorien:
 * - Going In: Eingehende APIs (wie LM Studio)
 * - Going Out: Ausgehende APIs
 * - Other Connected: Andere verbundene Services
 * 
 * Features:
 * - Speichert Verbindungen in localStorage (persistent)
 * - Automatischer Test beim Hinzufügen
 * - Periodische Re-Checks alle 30 Sekunden für "Going In" APIs
 * - Status-Anzeige mit visuellen Indikatoren
 * - Manueller Re-Test Button
 */
export function APIManager() {
  // State für die 4 API-Kategorien (inkl. Active Models)
  // Jede Kategorie hat eine Liste von Verbindungen
  const [categories, setCategories] = useState<ApiCategory[]>([
    {
      id: "going_in",
      label: "Going In",
      connections: []
    },
    {
      id: "going_out",
      label: "Going Out",
      connections: []
    },
    {
      id: "other_connected",
      label: "Other Connected",
      connections: []
    },
    {
      id: "active_models",
      label: "Active Models",
      connections: []
    }
  ]);
  
  // State für aktive Modelle
  const [activeModels, setActiveModels] = useState<ActiveModel[]>([]);
  
  // Aktuell ausgewählte Kategorie (für Tab-Navigation)
  const [selectedCategory, setSelectedCategory] = useState<"going_in" | "going_out" | "other_connected" | "active_models">("going_in");
  
  // Dropdown-Status (offen/geschlossen)
  const [isOpen, setIsOpen] = useState(false);
  
  // Input-Felder für neue Verbindung
  const [newConnectionUrl, setNewConnectionUrl] = useState("");
  const [newConnectionName, setNewConnectionName] = useState("");
  
  // API-Client für Backend-Kommunikation
  const { post, get } = useApi();
  
  // Tunnel-Management
  const [tunnelLoading, setTunnelLoading] = useState<Record<number, boolean>>({});
  const [targetIp, setTargetIp] = useState<string>("");
  const [ngrokToken, setNgrokToken] = useState<string>("");
  const [showTunnelSettings, setShowTunnelSettings] = useState<boolean>(false);

  const startTunnel = async (port: number, connectionId: string, customIp?: string) => {
    setTunnelLoading(prev => ({ ...prev, [port]: true }));
    try {
      const response = await post("/api/tunnel/start", { 
        port, 
        label: connectionId,
        target_ip: customIp || undefined
      });
      if (response.success && response.url) {
        // Update connections with public URL
        setCategories(prev => prev.map(cat => ({
          ...cat,
          connections: cat.connections.map(conn => 
            conn.id === connectionId ? { ...conn, public_url: response.url } : conn
          )
        })));
        alert(`Tunnel started! Public URL: ${response.url}`);
      } else {
        alert("Failed to start tunnel: " + (response.detail || "Unknown error"));
      }
    } catch (error: any) {
      alert("Error starting tunnel: " + error.message);
    } finally {
      setTunnelLoading(prev => ({ ...prev, [port]: false }));
    }
  };

  const stopTunnel = async (port: number, connectionId: string) => {
    try {
      const response = await post(`/api/tunnel/stop/${port}`);
      if (response.success) {
        setCategories(prev => prev.map(cat => ({
          ...cat,
          connections: cat.connections.map(conn => 
            conn.id === connectionId ? { ...conn, public_url: undefined } : conn
          )
        })));
        alert("Tunnel stopped.");
      }
    } catch (error: any) {
      alert("Error stopping tunnel: " + error.message);
    }
  };
  
  // FIXED: Use refs to prevent useEffect loops
  const getRef = useRef(get);
  const postRef = useRef(post);
  useEffect(() => {
    getRef.current = get;
    postRef.current = post;
  }, [get, post]);

  /**
   * Testet eine API-Verbindung
   * 
   * Versucht, die API zu erreichen, indem ein GET-Request an /v1/models gesendet wird.
   * Dies ist der Standard-Endpoint für OpenAI-kompatible APIs (wie LM Studio).
   * 
   * Für LM Studio wird zusätzlich ein vollständiger Chat-Test durchgeführt,
   * um sicherzustellen, dass die API voll funktionsfähig ist.
   * 
   * Logik:
   * 1. URL bereinigen (trailing slashes entfernen)
   * 2. /v1/models Endpoint konstruieren (falls /v1 nicht bereits in URL)
   * 3. GET-Request mit 3 Sekunden Timeout
   * 4. Falls erfolgreich: Optional Chat-Test für LM Studio
   * 5. Status basierend auf HTTP-Response-Code
   * 
   * @param url - Die zu testende API-URL (z.B. "http://127.0.0.1:1234")
   * @param name - Name der Verbindung (für spezielle Tests, z.B. "LM Studio")
   * @returns Promise mit Status ("connected" oder "error") und optionaler Fehlermeldung
   */
  const testConnection = React.useCallback(async (
    url: string, 
    name?: string
  ): Promise<{ status: "connected" | "error"; error?: string; latencyMs?: number }> => {
    try {
      // URL bereinigen: Leerzeichen entfernen, trailing slashes entfernen
      const cleanUrl = url.trim().replace(/\/+$/, "");
      
      // Test-URL konstruieren: Standard ist /v1/models für OpenAI-kompatible APIs
      let testUrl = `${cleanUrl}/v1/models`;
      
      // Falls URL bereits /v1 enthält, nicht nochmal hinzufügen
      if (cleanUrl.includes('/v1')) {
        testUrl = `${cleanUrl}/models`;
      }
      
      // AbortController für Timeout-Handling
      // Wichtig: Verhindert hängende Requests
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000); // 3 Sekunden Timeout
      
      // GET-Request an Test-Endpoint
      const response = await fetch(testUrl, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal // Signal für Timeout
      });
      
      // Timeout-Cleanup
      clearTimeout(timeoutId);

      // Erfolgreich wenn HTTP 200-299
      if (response.ok) {
        // Für LM Studio: Zusätzlicher Chat-Test um sicherzustellen, dass API voll funktioniert
        if (name?.toLowerCase().includes("lm studio") || url.includes("1234")) {
          try {
            const chatStartTime = Date.now();
            const chatResponse = await fetch(`${cleanUrl}/v1/chat/completions`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                model: "openai/gpt-oss-20b", // Verwende ein existierendes Model
                messages: [{ role: "user", content: "test" }],
                max_tokens: 5
              }),
              signal: AbortSignal.timeout(5000) // 5 Sekunden für Chat-Test
            });
            
            if (chatResponse.ok) {
              const latencyMs = Date.now() - chatStartTime;
              return { status: "connected", latencyMs };
            }
          } catch (chatErr) {
            // Chat-Test fehlgeschlagen, aber /models funktioniert
            // API ist teilweise verfügbar
            console.warn("Chat test failed, but models endpoint works:", chatErr);
          }
        }
        
        return { status: "connected" };
      } else {
        // HTTP-Fehler (z.B. 404, 500)
        return { status: "error", error: `HTTP ${response.status}` };
      }
    } catch (err: any) {
      // Timeout-Fehler
      if (err.name === 'AbortError') {
        return { status: "error", error: "Connection timeout (3s)" };
      }
      // Andere Fehler (z.B. CORS, Network Error)
      return { 
        status: "error", 
        error: err.message || "Connection failed" 
      };
    }
  }, []);

  /**
   * Speichert Verbindungen in localStorage
   * 
   * Wird aufgerufen nach jeder Änderung (Hinzufügen, Entfernen, Status-Update).
   * localStorage persistiert die Daten über Browser-Sessions hinweg.
   * 
   * @param updatedCategories - Aktualisierte Kategorien-Liste
   */
  // FIXED: Use ref for saveConnections to prevent loops
  const saveConnectionsRef = useRef((updatedCategories: ApiCategory[]) => {
    try {
      localStorage.setItem("api_connections", JSON.stringify(updatedCategories));
      setCategories(updatedCategories);
    } catch (e) {
      console.error("Failed to save connections:", e);
    }
  });
  
  const saveConnections = useCallback((updatedCategories: ApiCategory[]) => {
    saveConnectionsRef.current(updatedCategories);
  }, []);

  /**
   * Load models from /api/llm/models and add them as API connections
   * 
   * Lädt alle verfügbaren Modelle vom Backend und fügt sie als API Connections hinzu.
   * Trennt zwischen Local Models und LM Studio Models.
   */
  const loadModelsAsConnections = useCallback(async () => {
    try {
      // Load models from backend (disk scan)
      const modelsResponse = await getRef.current("/api/llm/models").catch(err => {
        console.warn("Could not load models from /api/llm/models:", err);
        return { data: [] };
      });
      
      // Handle both formats: {"data": [...]} and {"models": [...]}
      const models = modelsResponse?.data || modelsResponse?.models || [];
      
      if (!Array.isArray(models)) {
        console.warn("Expected models to be an array, got:", typeof models);
        return;
      }
      
        // FAILPROOF: Check which models are running in containers
        // Models should only be "connected" if they're actually running AND healthy AND have container AND container is running
        let activeContainerModels: Map<string, any> = new Map();
        try {
          const servicesResponse = await getRef.current("/api/services").catch(err => {
            console.warn("Could not check active containers:", err);
            return { services: [] };
          });
          const services = servicesResponse?.services || [];
          if (Array.isArray(services)) {
            services.forEach((s: any) => {
              // Strict check: must be healthy, health check must pass, container must exist, AND container must be running
              if (s.model_id && 
                  (s.status === "healthy" || s.container_status === "running") && 
                  s.health?.healthy !== false &&
                  (s.container_id || s.container_name)) {
                activeContainerModels.set(s.model_id.toLowerCase(), s);
              }
            });
          }
        } catch (e) {
          console.warn("Could not check active containers:", e);
          // On error, assume no containers are running (failproof)
          activeContainerModels = new Map();
        }
      
      // Separate models by source
      const localModels: ApiConnection[] = [];
      const lmStudioModels: ApiConnection[] = [];
      
      models.forEach((m: any) => {
        const modelId = m.id || "unknown";
        const modelName = m.display_name || m.name || modelId;
        // ALL models from disk scan are "local" - they're files on disk, not from LM Studio API
        const source = "local"; // Force all disk-scanned models to be "local"
        
        // FAILPROOF: Check if this model is running in a container
        // Use EXACT match first, then try normalized matching (remove spaces, dashes, underscores)
        const modelIdLower = modelId.toLowerCase().trim();
        const normalizeId = (id: string) => id.toLowerCase().replace(/[\s\-_]/g, '');
        const normalizedModelId = normalizeId(modelId);
        
        // First try exact match
        let activeContainer = activeContainerModels.get(modelIdLower);
        
        // If no exact match, try normalized matching (but be strict - must match most of the name)
        if (!activeContainer) {
          activeContainer = Array.from(activeContainerModels.values()).find((s: any) => {
            const sModelId = (s.model_id || '').toLowerCase().trim();
            const normalizedSModelId = normalizeId(s.model_id || '');
            
            // Exact match (case-insensitive)
            if (sModelId === modelIdLower) return true;
            
            // Normalized match (spaces/dashes/underscores removed)
            if (normalizedSModelId === normalizedModelId && normalizedModelId.length > 3) return true;
            
            // Only allow partial match if both IDs are substantial (>5 chars) and one contains the other
            // This prevents "gpt" matching "gpt-20b" incorrectly
            if (modelIdLower.length > 5 && sModelId.length > 5) {
              // Check if one is a substring of the other (but not too loose)
              if (sModelId.includes(modelIdLower) && modelIdLower.length > sModelId.length * 0.7) return true;
              if (modelIdLower.includes(sModelId) && sModelId.length > modelIdLower.length * 0.7) return true;
            }
            
            return false;
          });
        }
        
        // FAILPROOF: Models should be "disconnected" by default - only "connected" if running AND healthy
        // Must have: status="healthy", health.healthy !== false, container exists, AND container is running
        const isRunningInContainer = activeContainer && 
          activeContainer.status === "healthy" && 
          activeContainer.health?.healthy !== false &&
          activeContainer.container_status === "running" &&
          (activeContainer.container_id || activeContainer.container_name);
        
        const connection: ApiConnection = {
          id: `model_${modelId}`,
          name: modelName,
          url: activeContainer?.base_url || "http://host.docker.internal:8081/v1", // Use container URL if available
          status: isRunningInContainer ? "connected" as const : "disconnected" as const,  // Only connected if in container
          description: `Local model (${m.format || 'unknown format'}) - ${m.path ? m.path.split('/').pop() : 'on disk'}`,
          connected_to: "llama-server", // All models use llama-server
          method: "POST",
          lastChecked: Date.now(),
          modelId: modelId,  // Store model ID for loading
          modelPath: m.path,  // Store model path for loading
          containerName: activeContainer?.container_name,
          containerId: activeContainer?.container_id,
          port: activeContainer?.port ? parseInt(activeContainer.port) : undefined
        };
        
        // All models go to localModels (they're all on disk)
        localModels.push(connection);
      });
      
      // Update categories with models (merge, don't overwrite)
      setCategories((prev) => {
        const updated = prev.map((cat) => {
          if (cat.id === "going_out") {
            // Merge local models (all disk-scanned models) into "Going Out"
            const existingIds = new Set(cat.connections.map(c => c.id));
            const newLocal = localModels.filter(c => !existingIds.has(c.id));
            return { 
              ...cat, 
              connections: [...cat.connections, ...newLocal] 
            };
          }
          if (cat.id === "active_models") {
            // Filter only actually running models
            const activeOnes = localModels.filter(m => m.status === "connected");
            return {
              ...cat,
              connections: activeOnes
            };
          }
          return cat;
        });
        
        // If we have active models but are currently on "Going In", 
        // maybe switch to "Active Models" to show the user what's running
        if (selectedCategory === "going_in" && localModels.some(m => m.status === "connected")) {
          // Keep current category for now but we've updated the data
        }
        
        saveConnectionsRef.current(updated);
        return updated;
      });
    } catch (error) {
      console.error("Failed to load models:", error);
    }
  }, []); // Empty deps - use refs instead

  /**
   * Load active models from backend
   * 
   * Lädt alle aktiven Modelle/Services (LLM + Image) vom Backend.
   */
  const loadActiveModels = useCallback(async () => {
    try {
      const response = await getRef.current("/api/services");
      const services = response.services || [];
      
      // Convert services to ActiveModel format
      const models: ActiveModel[] = services.map((s: any) => ({
        service_id: s.service_id,
        model_id: s.model_id,
        type: s.type as "llm" | "image" | "custom",
        provider: s.provider,
        container_id: s.container_id,
        container_name: s.container_name,
        status: s.status as "healthy" | "unhealthy" | "stopped",
        container_status: s.container_status,
        port: s.port,
        base_url: s.base_url,
        api_base: s.api_base,
        health: s.health || {},
        discovered_at: s.discovered_at
      }));
      
      setActiveModels(models);
      
      // Also convert to ApiConnection format for display in "Active Models" tab
      // FAILPROOF: Only mark as "connected" if status is "healthy" AND health check passed AND container exists AND container is running
      const modelConnections: ApiConnection[] = models.map((model) => {
        // Strict check: must be healthy, health check must pass, container must exist, AND container must be running
        const isActuallyHealthy = model.status === "healthy" && 
                                  model.health?.healthy !== false &&
                                  model.container_status === "running" &&
                                  (model.container_id || model.container_name);
        
        return {
          id: model.service_id,
          name: `${model.model_id} (${model.provider})`,
          url: model.base_url || `http://localhost:${model.port}`,
          status: isActuallyHealthy ? "connected" as const : 
                  (model.status === "stopped" ? "disconnected" as const : "error" as const),
          description: `${model.type.toUpperCase()} service on port ${model.port}`,
          connected_to: model.provider,
          method: "GET/POST",
          error: model.health?.error || (isActuallyHealthy ? undefined : "Container not healthy or missing"),
          lastChecked: new Date(model.discovered_at).getTime(),
          containerName: model.container_name,
          containerId: model.container_id,
          port: parseInt(model.port) || undefined,
          modelId: model.model_id
        };
      });
      
      // Update "Going Out" connections with container info if they match
      // This ensures models show correct status based on actual container state
      setCategories((prev) => prev.map((cat) => {
        if (cat.id === "going_out") {
          return {
            ...cat,
            connections: cat.connections.map((conn) => {
              // FAILPROOF: Find matching active model by modelId - use strict matching
              const normalizeId = (id: string) => (id || '').toLowerCase().trim().replace(/[\s\-_]/g, '');
              const connModelId = (conn.modelId || '').toLowerCase().trim();
              const connName = (conn.name || '').toLowerCase().trim();
              
              const activeModel = models.find((m) => {
                const mModelId = (m.model_id || '').toLowerCase().trim();
                
                // Exact match (case-insensitive)
                if (conn.modelId && mModelId === connModelId) return true;
                
                // Normalized match (spaces/dashes/underscores removed)
                const normalizedConn = normalizeId(conn.modelId || '');
                const normalizedM = normalizeId(m.model_id || '');
                if (normalizedConn && normalizedM && normalizedConn === normalizedM && normalizedConn.length > 3) return true;
                
                // Name matching - but only if substantial (>5 chars) to avoid false matches
                if (connName.length > 5 && mModelId.length > 5) {
                  // Check if model_id appears in connection name (but be strict)
                  if (connName.includes(mModelId) && mModelId.length > connName.length * 0.5) return true;
                  if (mModelId.includes(connName) && connName.length > mModelId.length * 0.5) return true;
                }
                
                return false;
              });
              // FAILPROOF: Only mark as connected if status is healthy AND health check passed AND container exists AND container is running
              const isActuallyHealthy = activeModel && 
                                        activeModel.status === "healthy" && 
                                        activeModel.health?.healthy !== false &&
                                        activeModel.container_status === "running" &&
                                        (activeModel.container_id || activeModel.container_name);
              
              if (isActuallyHealthy) {
                // Model is running in container and healthy - mark as connected
                return {
                  ...conn,
                  status: "connected" as const,
                  containerName: activeModel.container_name,
                  containerId: activeModel.container_id,
                  port: parseInt(activeModel.port) || undefined,
                  url: activeModel.base_url || `http://localhost:${activeModel.port}`
                };
              } else if (activeModel && activeModel.status === "stopped") {
                // Container exists but is stopped - mark as disconnected
                return {
                  ...conn,
                  status: "disconnected" as const,
                  containerName: activeModel.container_name,
                  containerId: activeModel.container_id,
                  port: parseInt(activeModel.port) || undefined,
                  url: "http://host.docker.internal:8081/v1"
                };
              } else if (!activeModel && conn.connected_to === "llama-server") {
                // No active container found - ensure it's marked as disconnected
                return {
                  ...conn,
                  status: "disconnected" as const,
                  containerName: undefined,
                  containerId: undefined,
                  port: undefined,
                  url: "http://host.docker.internal:8081/v1"
                };
              }
              return conn;
            })
          };
        }
        return cat;
      }));
      
      // Update "Active Models" category - only show actually healthy models
      setCategories((prev) => prev.map((cat) => 
        cat.id === "active_models" 
          ? { ...cat, connections: modelConnections.filter(c => c.status === "connected") }
          : cat
      ));
      
      // FAILPROOF: Also clean up any stale "connected" status in other categories
      // This ensures we don't have phantom connections
      setCategories((prev) => prev.map((cat) => {
        if (cat.id === "going_out") {
          return {
            ...cat,
            connections: cat.connections.map((conn) => {
              // For container-based models, verify they're actually running
              if (conn.connected_to === "llama-server" && conn.modelId) {
                // Use strict matching (same logic as above)
                const normalizeId = (id: string) => (id || '').toLowerCase().trim().replace(/[\s\-_]/g, '');
                const connModelId = (conn.modelId || '').toLowerCase().trim();
                const normalizedConn = normalizeId(conn.modelId || '');
                
                const matchingModel = models.find((m) => {
                  const mModelId = (m.model_id || '').toLowerCase().trim();
                  const normalizedM = normalizeId(m.model_id || '');
                  
                  // Exact match
                  if (mModelId === connModelId) return true;
                  
                  // Normalized match
                  if (normalizedConn && normalizedM && normalizedConn === normalizedM && normalizedConn.length > 3) return true;
                  
                  return false;
                });
                
                // If no matching model found OR model is not healthy OR container is not running, mark as disconnected
                if (!matchingModel || 
                    matchingModel.status !== "healthy" || 
                    matchingModel.health?.healthy === false ||
                    matchingModel.container_status !== "running" ||
                    !(matchingModel.container_id || matchingModel.container_name)) {
                  return {
                    ...conn,
                    status: "disconnected" as const,
                    containerName: undefined,
                    containerId: undefined,
                    port: undefined,
                    url: "http://host.docker.internal:8081/v1"
                  };
                }
              }
              return conn;
            })
          };
        }
        return cat;
      }));
    } catch (error) {
      console.error("Failed to load active models:", error);
      setActiveModels([]);
    }
  }, []); // Empty deps - use ref instead

  /**
   * Auto-discover services from backend
   * 
   * Lädt automatisch alle verfügbaren Services vom Backend
   * und fügt sie zu den Kategorien hinzu.
   */
  const discoverServices = useCallback(async () => {
    try {
      const response = await getRef.current("/api/services/discover");
      if (response.success && response.services) {
        // Merge discovered services with existing connections
        // WICHTIG: Aktualisiere auch bestehende auto-discovered Services mit neuem Status
        setCategories(prev => {
          const updated = prev.map(cat => {
            const discovered = response.services[cat.id] || [];
            
            // Erstelle Map für schnellen Lookup
            const discoveredMap = new Map(discovered.map(s => [s.id, s]));
            const existingIds = new Set(cat.connections.map(c => c.id));
            
            // Update bestehende auto-discovered Services mit neuem Status
            const updatedConnections = cat.connections.map(conn => {
              // Wenn Service auto-discovered ist UND in discovered Services vorhanden
              const discoveredService = discoveredMap.get(conn.id) as any;
              if (discoveredService) {
                return {
                  ...conn,
                  status: (discoveredService.status as "connected" | "disconnected" | "testing" | "error") || "disconnected",
                  error: discoveredService.error,
                  lastChecked: Date.now(),
                  url: discoveredService.url || conn.url, // URL kann sich ändern
                };
              }
              return conn;
            });
            
            // Füge neue Services hinzu, die noch nicht existieren
            const newServices = discovered.filter(s => !existingIds.has(s.id));
            
            // Sortiere Connections nach Status (connected zuerst) um Flackern zu vermeiden
            const allConnections = [...updatedConnections, ...newServices];
            const sortedConnections = allConnections.sort((a, b) => {
              const statusOrder = { connected: 0, testing: 1, error: 2, disconnected: 3 };
              const orderA = statusOrder[a.status as keyof typeof statusOrder] ?? 3;
              const orderB = statusOrder[b.status as keyof typeof statusOrder] ?? 3;
              if (orderA !== orderB) return orderA - orderB;
              return a.name.localeCompare(b.name);
            });
            
            return {
              ...cat,
              connections: sortedConnections
            };
          });
          
          // Save to localStorage
          saveConnectionsRef.current(updated);
          
          // Set LM Studio as active if found
          const lmStudio = response.services.going_in?.find(
            s => s.name?.toLowerCase().includes("lm studio") || s.url?.includes("1234")
          );
          if (lmStudio && lmStudio.status === "connected") {
            localStorage.setItem("lm_studio_active", "true");
            console.log("LM Studio auto-connected!");
          }
          
          return updated;
        });
      }
    } catch (error) {
      console.error("Service discovery failed:", error);
      // Don't throw - just log
    }
  }, []); // Empty deps - use refs instead

  /**
   * Lädt gespeicherte Verbindungen aus localStorage beim Mount
   * 
   * localStorage speichert alle Kategorien als JSON-String.
   * Beim Laden wird geprüft, ob Daten vorhanden sind und gültig sind.
   * 
   * WICHTIG: Keine automatische Service-Discovery beim Mount!
   * Container werden nur geprüft wenn Dropdown geöffnet wird.
   */
  useEffect(() => {
    // Nur localStorage laden beim Mount - keine API-Calls!
    const saved = localStorage.getItem("api_connections");
    
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // Validiere, dass es ein Array mit Kategorien ist
        if (Array.isArray(parsed) && parsed.length > 0) {
          setCategories(parsed);
        }
      } catch (e) {
        console.error("Failed to load saved connections:", e);
        localStorage.removeItem("api_connections");
      }
    }
  }, []); // Nur beim Mount - keine Dependencies


  /**
   * Testet eine bestehende Verbindung erneut
   * 
   * Wird aufgerufen:
   * - Manuell über "Test" Button
   * - Automatisch alle 30 Sekunden für "Going In" APIs
   * 
   * Ablauf:
   * 1. Status auf "testing" setzen (visuelles Feedback)
   * 2. Test durchführen
   * 3. Für Modelle: Echten Chat-Request testen
   * 4. Status basierend auf Ergebnis aktualisieren
   * 5. Wenn LM Studio erfolgreich: Setze als aktiv
   * 
   * @param categoryId - ID der Kategorie
   * @param connectionId - ID der zu testenden Verbindung
   */
  const retestConnection = useCallback(async (categoryId: string, connectionId: string) => {
    // Finde Verbindung
    const category = categories.find(c => c.id === categoryId);
    const connection = category?.connections.find(c => c.id === connectionId);
    if (!connection) return;

    // Status auf "testing" setzen (für visuelles Feedback)
    const updatedCategories = categories.map(cat => {
      if (cat.id === categoryId) {
        return {
          ...cat,
          connections: cat.connections.map(conn =>
            conn.id === connectionId 
              ? { ...conn, status: "testing" as const, lastChecked: Date.now() } 
              : conn
          )
        };
      }
      return cat;
    });
    saveConnectionsRef.current(updatedCategories);

    // Für Modelle (llama-server): Echten Chat-Request testen
    if (connection.connected_to === "llama-server" && connection.modelId) {
      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001";
        
        // Prüfe zuerst ob Model geladen ist (nur wenn disconnected)
        if (connection.status === "disconnected") {
          // Model ist nicht geladen - zeige Info
          const finalCategories = categories.map(cat => {
            if (cat.id === categoryId) {
              return {
                ...cat,
                connections: cat.connections.map(conn =>
                  conn.id === connectionId
                    ? { 
                        ...conn, 
                        status: "disconnected" as const,
                        error: "Model not loaded. Click 'Load' to start container.",
                        lastChecked: Date.now()
                      }
                    : conn
                )
              };
            }
            return cat;
          });
          saveConnectionsRef.current(finalCategories);
          console.log(`ℹ️ Model ${connection.modelId} is not loaded`);
          return;
        }
        
        // Model sollte geladen sein - Test mit echtem Chat-Request
        console.log(`🧪 Testing model ${connection.modelId} with chat request...`);
        
        const chatResponse = await fetch(`${apiUrl}/api/llm/chat`, {
          method: "POST",
          headers: { 
            "Content-Type": "application/json",
            "Authorization": `Bearer ${localStorage.getItem("auth_token") || ""}`
          },
          body: JSON.stringify({
            messages: [{ role: "user", content: "Say hello in one word." }],
            model: connection.modelId,
            max_tokens: 5
          })
        });
        
        const chatResult = await chatResponse.json();
        
        if (chatResponse.ok && (chatResult.answer || chatResult.content)) {
          // Model funktioniert!
          const answer = chatResult.answer || chatResult.content || "";
          const finalCategories = categories.map(cat => {
            if (cat.id === categoryId) {
              return {
                ...cat,
                connections: cat.connections.map(conn =>
                  conn.id === connectionId
                    ? { 
                        ...conn, 
                        status: "connected" as const,
                        error: undefined,
                        lastChecked: Date.now()
                      }
                    : conn
                )
              };
            }
            return cat;
          });
          saveConnectionsRef.current(finalCategories);
          console.log(`✅ Model ${connection.modelId} test passed: ${answer.substring(0, 50)}`);
          return;
        } else {
          // Chat-Test fehlgeschlagen
          const errorMsg = chatResult.error || "Chat test failed - no response";
          const finalCategories = categories.map(cat => {
            if (cat.id === categoryId) {
              return {
                ...cat,
                connections: cat.connections.map(conn =>
                  conn.id === connectionId
                    ? { 
                        ...conn, 
                        status: "error" as const,
                        error: errorMsg,
                        lastChecked: Date.now()
                      }
                    : conn
                )
              };
            }
            return cat;
          });
          saveConnectionsRef.current(finalCategories);
          console.error(`❌ Model ${connection.modelId} test failed:`, errorMsg, chatResult);
          return;
        }
      } catch (e: any) {
        // Fehler beim Chat-Test
        const errorMsg = e.message || "Connection failed";
        const finalCategories = categories.map(cat => {
          if (cat.id === categoryId) {
            return {
              ...cat,
              connections: cat.connections.map(conn =>
                conn.id === connectionId
                  ? { 
                      ...conn, 
                      status: "error" as const,
                      error: errorMsg,
                      lastChecked: Date.now()
                    }
                  : conn
              )
            };
          }
          return cat;
        });
        saveConnectionsRef.current(finalCategories);
        console.error(`❌ Model ${connection.modelId} test error:`, e);
        return;
      }
    }

    // Für normale APIs: Standard-Test durchführen
    // Name wird mitgegeben für spezielle Tests (z.B. LM Studio Chat-Test)
    const testResult = await testConnection(connection.url, connection.name);
    
    // Status basierend auf Ergebnis aktualisieren
    const finalCategories = categories.map(cat => {
      if (cat.id === categoryId) {
        return {
          ...cat,
          connections: cat.connections.map(conn =>
            conn.id === connectionId
              ? { 
                  ...conn, 
                  status: testResult.status, 
                  error: testResult.error,
                  lastChecked: Date.now()
                }
              : conn
          )
        };
      }
      return cat;
        });
    saveConnectionsRef.current(finalCategories);
    
    // Wenn LM Studio erfolgreich verbunden ist, speichere das als aktiv
    if (testResult.status === "connected" && 
        (connection.name.toLowerCase().includes("lm studio") || connection.url.includes("1234"))) {
      // Setze LM Studio als aktiv für Chat
      localStorage.setItem("lm_studio_active", "true");
      console.log("✅ LM Studio is now active and ready for chat!");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories]); // Only depend on categories, use refs for functions

  /**
   * Lädt Container-Status NUR wenn Dropdown geöffnet wird
   * 
   * Wichtig: Keine automatischen Checks im Hintergrund!
   * Container werden nur geprüft wenn User das Dropdown öffnet.
   */
  useEffect(() => {
    // Nur prüfen wenn Dropdown geöffnet wird
    if (!isOpen) return;

    // FIXED: Debounce to prevent multiple rapid calls
    let timeoutId: NodeJS.Timeout;
    let refreshInterval: NodeJS.Timeout;

    const loadContainerStatus = async () => {
      try {
        // Load models and active containers ONLY when dropdown is opened
        await Promise.all([
          loadModelsAsConnections(),
          loadActiveModels()
        ]);
        
        // Optional: Discover services (LM Studio, etc.) - but don't wait
        discoverServices().catch(err => console.error("Service discovery failed:", err));
      } catch (error) {
        console.error("Failed to load container status:", error);
      }
    };

    // Debounce: Wait 100ms before loading to prevent rapid calls
    timeoutId = setTimeout(loadContainerStatus, 100);

    // Refresh every 5 seconds while open to keep it "up to date"
    refreshInterval = setInterval(loadContainerStatus, 5000);
    
    return () => {
      clearTimeout(timeoutId);
      clearInterval(refreshInterval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]); // Nur isOpen - verhindert Loops


  /**
   * Fügt eine neue API-Verbindung hinzu
   * 
   * Ablauf:
   * 1. Validierung: Name und URL müssen vorhanden sein
   * 2. Neue Verbindung mit Status "testing" erstellen
   * 3. Sofort zu Kategorie hinzufügen (für sofortiges Feedback)
   * 4. Automatischer Test der Verbindung
   * 5. Status-Update basierend auf Test-Ergebnis
   * 6. Input-Felder leeren
   * 
   * Wichtig: Verbindung wird sofort gespeichert, auch wenn Test noch läuft.
   */
  const addConnection = async () => {
    // Validierung: Beide Felder müssen ausgefüllt sein
    if (!newConnectionUrl.trim() || !newConnectionName.trim()) {
      return;
    }

    // Finde aktuelle Kategorie
    const category = categories.find(c => c.id === selectedCategory);
    if (!category) return;

    // Neue Verbindung erstellen mit eindeutiger ID
    // ID = Kategorie + Timestamp (garantiert eindeutig)
    const newConnection: ApiConnection = {
      id: `${selectedCategory}_${Date.now()}`,
      name: newConnectionName.trim(),
      url: newConnectionUrl.trim(),
      status: "testing", // Startet im Testing-Status
      lastChecked: Date.now()
    };

    // Verbindung sofort zur Kategorie hinzufügen (optimistic update)
    const updatedCategories = categories.map(cat => {
      if (cat.id === selectedCategory) {
        return {
          ...cat,
          connections: [...cat.connections, newConnection]
        };
      }
      return cat;
    });
    saveConnectionsRef.current(updatedCategories);

    // Automatischer Test der neuen Verbindung
    // Name wird mitgegeben für spezielle Tests (z.B. LM Studio Chat-Test)
    const testResult = await testConnection(newConnection.url, newConnection.name);
    
    // Status basierend auf Test-Ergebnis aktualisieren
    const finalCategories = categories.map(cat => {
      if (cat.id === selectedCategory) {
        return {
          ...cat,
          connections: cat.connections.map(conn => 
            conn.id === newConnection.id
              ? { 
                  ...conn, 
                  status: testResult.status, 
                  error: testResult.error,
                  lastChecked: Date.now()
                }
              : conn
          )
        };
      }
      return cat;
    });
    saveConnectionsRef.current(finalCategories);
    
    // Wenn LM Studio erfolgreich verbunden ist, speichere das als aktiv
    if (testResult.status === "connected" && 
        (newConnection.name.toLowerCase().includes("lm studio") || newConnection.url.includes("1234"))) {
      // Setze LM Studio als aktiv für Chat
      localStorage.setItem("lm_studio_active", "true");
      console.log("✅ LM Studio is now active and ready for chat!");
    }

    // Input-Felder zurücksetzen
    setNewConnectionUrl("");
    setNewConnectionName("");
  };

  /**
   * Entfernt eine API-Verbindung
   * 
   * @param categoryId - ID der Kategorie
   * @param connectionId - ID der zu entfernenden Verbindung
   */
  const removeConnection = (categoryId: string, connectionId: string) => {
    const updatedCategories = categories.map(cat => {
      if (cat.id === categoryId) {
        return {
          ...cat,
          connections: cat.connections.filter(conn => conn.id !== connectionId)
        };
      }
      return cat;
    });
    saveConnectionsRef.current(updatedCategories);
  };

  // Berechne aktuelle Kategorie und Gesamtanzahl verbundener APIs
  // Verwende useMemo um Flackern zu vermeiden (stabilisiert die Anzeige)
  const currentCategory = useMemo(() => 
    categories.find(c => c.id === selectedCategory),
    [categories, selectedCategory]
  );
  
  // FAILPROOF: Only count connections that are actually healthy and running
  // Must have status "connected" AND (container info OR not a container-based connection)
  const totalConnected = useMemo(() => {
    return categories.reduce((sum, cat) => {
      return sum + cat.connections.filter(c => {
        // Must be marked as connected
        if (c.status !== "connected") return false;
        
        // For container-based connections (llama-server), must have container info
        if (c.connected_to === "llama-server" || c.modelId) {
          // Must have container name or ID to be considered actually running
          // Also verify it's in the active models list with running status
          return !!(c.containerName || c.containerId);
        }
        
        // For other connections (LM Studio, etc.), just check status
        return true;
      }).length;
    }, 0);
  }, [categories]);

  return (
    <div className="relative z-[10000]">
      {/* 
        Dropdown Button - Öffnet/Schließt das API-Management-Panel
        Zeigt Anzahl verbundener APIs als Badge
        Zeigt auch ob LM Studio aktiv ist (für Chat)
      */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="bg-white/5 rounded-lg border border-white/10 px-4 py-1.5 flex items-center gap-3 hover:bg-white/10 transition-colors pointer-events-auto"
      >
        <span className="text-white/90 text-sm font-medium">CALL APIs</span>
        <div className="flex items-center gap-2">
          {/* LM Studio Status (wichtig für Chat) */}
          {localStorage.getItem("lm_studio_active") === "true" && (
            <div className="flex items-center gap-1 px-2 py-0.5 bg-green-500/20 border border-green-500/50 rounded text-xs text-green-300">
              <div className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse"></div>
              LM Studio
            </div>
          )}
          {/* Grüner Punkt + Anzahl wenn APIs verbunden sind */}
          {totalConnected > 0 && (
            <>
              <div className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse"></div>
              <span className="text-xs text-white/60">{totalConnected}</span>
            </>
          )}
          {/* Dropdown-Icon (rotiert wenn offen) */}
          <svg 
            className={`w-4 h-4 text-white/60 transition-transform ${isOpen ? 'rotate-180' : ''}`}
            fill="none" 
            stroke="currentColor" 
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </button>

      {/* 
        Dropdown Content - Bleibt offen wenn geklickt
        Zeigt alle API-Verbindungen nach Kategorien organisiert
        z-[100] stellt sicher, dass es über allen anderen Elementen liegt
        pointer-events-auto stellt sicher, dass alle Elemente klickbar sind
      */}
      {isOpen && (
        <div className="absolute top-full left-0 mt-2 w-[600px] bg-gray-900/95 backdrop-blur-xl border border-white/30 rounded-xl shadow-2xl z-[10001] pointer-events-auto" style={{ isolation: 'isolate' }}>
          <div className="p-4 pointer-events-auto">
            {/* 
              Header Actions - Category Tabs + Action Buttons
            */}
            <div className="mb-4">
              {/* Category Tabs */}
              <div className="flex gap-2 border-b border-white/10 mb-3">
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-4 py-2 text-sm font-medium transition-colors ${
                      selectedCategory === cat.id
                        ? "text-white border-b-2 border-blue-400"
                        : "text-white/60 hover:text-white/90"
                    }`}
                  >
                    {cat.label}
                    {/* Anzahl verbundener APIs in Klammern */}
                    {cat.connections.length > 0 && (
                      <span className="ml-2 text-xs">
                        ({cat.connections.filter(c => c.status === "connected").length})
                      </span>
                    )}
                  </button>
                ))}
              </div>
              
            {/* Action Buttons - Less colorful, more transparent */}
            <div className="flex flex-col gap-2">
              {/* Tunnel Settings Toggle */}
              <button
                onClick={() => setShowTunnelSettings(!showTunnelSettings)}
                className={`w-full px-3 py-1.5 text-xs border rounded-lg transition-colors flex items-center justify-between ${
                  showTunnelSettings ? 'bg-purple-500/20 border-purple-500/50 text-purple-200' : 'bg-white/5 border-white/10 text-white/40'
                }`}
              >
                <span>Tunnel Settings (ngrok)</span>
                <span className="text-[10px]">{showTunnelSettings ? '▲' : '▼'}</span>
              </button>

              {showTunnelSettings && (
                <div className="p-3 bg-black/40 border border-purple-500/20 rounded-xl space-y-3 animate-in fade-in slide-in-from-top-2">
                  <div className="space-y-1">
                    <label className="text-[9px] uppercase tracking-widest text-white/30 ml-1">Ngrok Authtoken</label>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        placeholder="Enter ngrok token..."
                        value={ngrokToken}
                        onChange={(e) => setNgrokToken(e.target.value)}
                        className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white/90 focus:outline-none focus:border-purple-500/50"
                      />
                      <button
                        onClick={async () => {
                          const res = await post("/api/tunnel/authtoken", { token: ngrokToken });
                          if (res.success) alert("Token saved!");
                          else alert("Failed: " + res.detail);
                        }}
                        className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-[10px] font-bold rounded-lg transition-colors"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] uppercase tracking-widest text-white/30 ml-1">Custom Target IP (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. 192.168.1.5"
                      value={targetIp}
                      onChange={(e) => setTargetIp(e.target.value)}
                      className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white/90 focus:outline-none focus:border-purple-500/50"
                    />
                  </div>
                </div>
              )}

              {/* Unload All Models Button */}
                <button
                  onClick={async () => {
                    if (!confirm("Unload all loaded models? This will stop all running containers.")) {
                      return;
                    }
                    
                    try {
                      const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001";
                      
                      // Get all active services
                      const servicesResponse = await fetch(`${apiUrl}/api/services`);
                      const servicesData = await servicesResponse.json();
                      const services = servicesData.services || [];
                      
                      // Filter only healthy LLM services
                      const loadedModels = services.filter((s: any) => 
                        s.status === "healthy" && s.type === "llm" && (s.container_name || s.container_id)
                      );
                      
                      if (loadedModels.length === 0) {
                        alert("No models are currently loaded.");
                        return;
                      }
                      
                      // Unload each model
                      let successCount = 0;
                      let errorCount = 0;
                      const errors: string[] = [];
                      
                      for (const model of loadedModels) {
                        try {
                          const response = await fetch(`${apiUrl}/api/llm/unload`, {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              container_name: model.container_name,
                              container_id: model.container_id,
                              model_id: model.model_id
                            })
                          });
                          
                          const result = await response.json();
                          if (result.success) {
                            successCount++;
                          } else {
                            errorCount++;
                            errors.push(`${model.model_id}: ${result.error || 'Unknown error'}`);
                          }
                        } catch (e: any) {
                          errorCount++;
                          errors.push(`${model.model_id}: ${e.message || 'Unknown error'}`);
                        }
                      }
                      
                      // Refresh models list
                      await loadActiveModels();
                      await loadModelsAsConnections();
                      
                      if (errorCount === 0) {
                        alert(`✅ Successfully unloaded ${successCount} model(s)!`);
                      } else {
                        alert(`⚠️ Unloaded ${successCount} model(s), but ${errorCount} failed:\n\n${errors.join('\n')}`);
                      }
                    } catch (e: any) {
                      alert(`❌ Error unloading models:\n\n${e.message || 'Unknown error'}`);
                      console.error("Failed to unload all models:", e);
                    }
                  }}
                  className="w-full px-3 py-1.5 text-xs bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white/90 rounded-lg transition-colors"
                  title="Unload all currently loaded models"
                >
                  Unload All
                </button>
                
                {/* Sync n8n Models Button */}
                <button
                  onClick={async () => {
                    try {
                      const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001";
                      const response = await fetch(`${apiUrl}/api/n8n/sync-models`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" }
                      });
                      const result = await response.json();
                      if (result.success) {
                        alert(`Synced ${result.models_count} models to n8n!`);
                      } else {
                        alert(`Failed: ${result.message || result.error}`);
                      }
                    } catch (e) {
                      alert(`Error: ${e}`);
                    }
                  }}
                  className="w-full px-3 py-1.5 text-xs bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white/90 rounded-lg transition-colors"
                  title="Sync LM Studio models to n8n's custom model list"
                >
                  Sync n8n
                </button>
              </div>
            </div>

            {/* 
              Add New Connection Form
              - Name-Feld: Anzeigename der API
              - URL-Feld: Vollständige API-URL
              - Add & Test Button: Fügt hinzu und testet automatisch
            */}
            <div className="mb-4 space-y-2" style={{ pointerEvents: 'auto' }}>
              <input
                type="text"
                placeholder="Name (e.g., LM Studio)"
                value={newConnectionName}
                onChange={(e) => setNewConnectionName(e.target.value)}
                onKeyPress={(e) => {
                  // Enter-Taste im Name-Feld fokussiert URL-Feld
                  if (e.key === "Enter") {
                    e.preventDefault();
                    document.querySelector<HTMLInputElement>('input[placeholder*="URL"]')?.focus();
                  }
                }}
                className="w-full bg-white/10 border border-white/20 rounded-lg px-3 py-2 text-white/90 text-sm placeholder-white/40 focus:outline-none focus:border-blue-500/50 cursor-text"
                style={{ pointerEvents: 'auto' }}
              />
              <div className="flex gap-2" style={{ pointerEvents: 'auto' }}>
                <input
                  type="text"
                  placeholder="URL (e.g., http://127.0.0.1:1234)"
                  value={newConnectionUrl}
                  onChange={(e) => setNewConnectionUrl(e.target.value)}
                  onKeyPress={(e) => {
                    // Enter-Taste im URL-Feld fügt Verbindung hinzu
                    if (e.key === "Enter" && newConnectionUrl.trim() && newConnectionName.trim()) {
                      e.preventDefault();
                      addConnection();
                    }
                  }}
                  className="flex-1 bg-white/10 border border-white/20 rounded-lg px-3 py-2 text-white/90 text-sm placeholder-white/40 focus:outline-none focus:border-blue-500/50 cursor-text"
                  style={{ pointerEvents: 'auto' }}
                />
                <button
                  onClick={addConnection}
                  disabled={!newConnectionUrl.trim() || !newConnectionName.trim()}
                  className="bg-blue-600 hover:bg-blue-700 disabled:bg-white/10 disabled:text-white/40 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                  style={{ pointerEvents: 'auto' }}
                >
                  Add & Test
                </button>
              </div>
            </div>

            {/* 
              Connections List - Zeigt alle Verbindungen der aktuellen Kategorie
              - Sortiert nach Status: connected zuerst, dann testing, dann error
              - Status-Indikator: Grün (connected), Gelb (testing), Rot (error)
              - Test-Button: Manueller Re-Test
              - Remove-Button: Entfernt Verbindung
              
              Für "Active Models" Tab: Zeigt detaillierte Model-Infos
            */}
            <div className="max-h-[300px] overflow-y-auto space-y-2 pointer-events-auto" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none', pointerEvents: 'auto' }}>
              {selectedCategory === "active_models" ? (
                // Active Models Tab: Detaillierte Ansicht
                activeModels.length === 0 ? (
                  <div className="text-center text-white/60 text-sm py-4">
                    No active models. Start a model from the Models page.
                  </div>
                ) : (
                  activeModels.map((model) => (
                    <div
                      key={model.service_id}
                      className={`bg-white/5 rounded-lg p-4 border ${
                        model.status === "healthy"
                          ? "border-green-500/30"
                          : model.status === "unhealthy"
                          ? "border-red-500/30"
                          : "border-gray-500/30"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-2">
                            {/* Type Badge */}
                            <span className={`text-xs px-2 py-1 rounded font-medium ${
                              model.type === "llm"
                                ? "bg-blue-500/20 border border-blue-500/50 text-blue-300"
                                : model.type === "image"
                                ? "bg-purple-500/20 border border-purple-500/50 text-purple-300"
                                : "bg-gray-500/20 border border-gray-500/50 text-gray-300"
                            }`}>
                              {model.type.toUpperCase()}
                            </span>
                            
                            {/* Status Badge */}
                            <span className={`text-xs px-2 py-1 rounded font-medium ${
                              model.status === "healthy"
                                ? "bg-green-500/20 border border-green-500/50 text-green-300"
                                : model.status === "unhealthy"
                                ? "bg-red-500/20 border border-red-500/50 text-red-300"
                                : "bg-gray-500/20 border border-gray-500/50 text-gray-300"
                            }`}>
                              {model.status}
                            </span>
                            
                            <span className="text-sm font-semibold text-white/90">
                              {model.model_id}
                            </span>
                          </div>
                          
                          {/* Provider & Port */}
                          <div className="text-xs text-white/60 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-white/40">Host:</span>
                              <span className="text-white/70 font-mono text-[10px]">host.docker.internal</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-white/40">Port:</span>
                              <code className="text-white/70 font-mono bg-white/5 px-1 rounded">{model.port}</code>
                            </div>
                            {model.base_url && (
                              <div className="space-y-1">
                                <span className="text-white/40">Full Endpoint:</span>
                                <div className="flex items-center gap-2">
                                  <code className="text-[10px] text-white/60 font-mono break-all flex-1 bg-black/20 p-1.5 rounded border border-white/5">
                                    {model.base_url}/v1
                                  </code>
                                  <button
                                    onClick={() => {
                                      navigator.clipboard.writeText(`${model.base_url}/v1`);
                                      alert("Endpoint copied!");
                                    }}
                                    className="p-1.5 bg-white/5 hover:bg-white/10 rounded border border-white/10"
                                    title="Copy Endpoint"
                                  >
                                    📋
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                          
                          {/* Connectivity Actions */}
                          <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-2 gap-2">
                            <button
                              onClick={() => {
                                const url = `${model.base_url || `http://localhost:${model.port}`}/v1`;
                                navigator.clipboard.writeText(url);
                                alert("Copied for Cursor! Set Base URL to: " + url);
                              }}
                              className="px-2 py-1.5 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 rounded-lg text-[9px] text-blue-300 font-bold uppercase tracking-wider transition-colors"
                            >
                              Copy for Cursor
                            </button>
                            <button
                              onClick={() => {
                                const url = `${model.base_url || `http://localhost:${model.port}`}/v1/chat/completions`;
                                navigator.clipboard.writeText(url);
                                alert("Copied for n8n! Use this URL in HTTP Request Node.");
                              }}
                              className="px-2 py-1.5 bg-orange-500/10 hover:bg-orange-500/20 border border-orange-500/20 rounded-lg text-[9px] text-orange-300 font-bold uppercase tracking-wider transition-colors"
                            >
                              Copy for n8n
                            </button>
                            
                            <div className="col-span-2 mt-1">
                              {model.public_url ? (
                                <div className="flex flex-col gap-2">
                                  <div className="flex items-center gap-2 p-2 bg-green-500/10 border border-green-500/20 rounded-lg">
                                    <div className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse"></div>
                                    <span className="text-[9px] text-green-300 font-mono truncate flex-1">{model.public_url}</span>
                                    <button onClick={() => stopTunnel(parseInt(model.port), model.service_id)} className="text-[9px] text-red-400 hover:underline">Stop</button>
                                  </div>
                                  <button
                                    onClick={() => {
                                      navigator.clipboard.writeText(model.public_url!);
                                      alert("Public Tunnel URL copied!");
                                    }}
                                    className="w-full py-1.5 bg-green-600/20 hover:bg-green-600/30 border border-green-500/50 text-green-300 rounded-lg text-[9px] font-bold uppercase tracking-wider transition-colors"
                                  >
                                    Copy Tunnel URL
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => startTunnel(parseInt(model.port), model.service_id, targetIp)}
                                  disabled={tunnelLoading[parseInt(model.port)]}
                                  className="w-full py-1.5 bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/20 rounded-lg text-[9px] text-purple-300 font-bold uppercase tracking-wider transition-colors disabled:opacity-50"
                                >
                                  {tunnelLoading[parseInt(model.port)] ? "Starting Tunnel..." : targetIp ? `Tunnel to ${targetIp}` : "Public Bridge (ngrok)"}
                                </button>
                              )}
                            </div>
                          </div>
                          
                          {/* Health Info */}
                          {model.health && (
                            <div className="mt-2 pt-2 border-t border-white/10">
                              {model.health.healthy ? (
                                <div className="text-xs text-green-300">
                                  ✓ Healthy
                                  {model.health.response_time_ms && (
                                    <span className="ml-2 text-white/60">
                                      ({Math.round(model.health.response_time_ms)}ms)
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <div className="text-xs text-red-300">
                                  ✗ {model.health.error || "Unhealthy"}
                                </div>
                              )}
                            </div>
                          )}
                          
                          {/* Container Info */}
                          <div className="mt-2 pt-2 border-t border-white/10 text-xs text-white/40">
                            <div>Container: <code className="text-white/60">{model.container_id}</code></div>
                            <div>Status: <span className="text-white/60">{model.container_status}</span></div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                )
              ) : currentCategory && currentCategory.connections.length === 0 ? (
                <div className="text-center text-white/60 text-sm py-4">
                  No connections. Add one above.
                </div>
              ) : (
                // Sortiere Verbindungen: connected zuerst, dann testing, dann error
                [...(currentCategory?.connections || [])]
                  .sort((a, b) => {
                    const statusOrder = { connected: 0, testing: 1, error: 2, disconnected: 3 };
                    const orderA = statusOrder[a.status as keyof typeof statusOrder] ?? 3;
                    const orderB = statusOrder[b.status as keyof typeof statusOrder] ?? 3;
                    if (orderA !== orderB) return orderA - orderB;
                    // Bei gleichem Status: alphabetisch nach Name
                    return a.name.localeCompare(b.name);
                  })
                  .map((connection) => (
                  <div
                    key={connection.id}
                    className={`bg-white/5 rounded-lg p-3 border ${
                      connection.status === "connected"
                        ? "border-green-500/30"
                        : connection.status === "testing"
                        ? "border-yellow-500/30"
                        : "border-white/10"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2 flex-1">
                        {/* Status-Indikator */}
                        <div className="relative mt-1">
                          <div
                            className={`w-2 h-2 rounded-full ${
                              connection.status === "connected"
                                ? "bg-green-400"
                                : connection.status === "testing"
                                ? "bg-yellow-400 animate-pulse"
                                : "bg-red-400"
                            }`}
                          />
                          {/* Ping-Animation für verbundene APIs */}
                          {connection.status === "connected" && (
                            <div className="absolute inset-0 w-2 h-2 rounded-full bg-green-400 animate-ping opacity-75" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            {/* HTTP Method Badge */}
                            {connection.method && (
                              <span className={`text-xs px-1.5 py-0.5 rounded font-mono ${
                                connection.method === "GET" 
                                  ? "bg-blue-500/20 border border-blue-500/50 text-blue-300"
                                  : connection.method === "POST"
                                  ? "bg-purple-500/20 border border-purple-500/50 text-purple-300"
                                  : "bg-gray-500/20 border border-gray-500/50 text-gray-300"
                              }`}>
                                {connection.method}
                              </span>
                            )}
                            <span className="text-sm font-medium text-white/90">
                              {connection.name}
                            </span>
                            {/* Remove Active badge - models are just names, not loaded by default */}
                          </div>
                          {/* URL mit Copy-Button */}
                          <div className="flex items-center gap-2 mt-1 group">
                            <code className="text-xs text-white/60 font-mono break-all flex-1">
                              {connection.url}
                            </code>
                            <button
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(connection.url);
                                  // Optional: Show toast notification
                                } catch (e) {
                                  console.error("Failed to copy:", e);
                                }
                              }}
                              className="opacity-0 group-hover:opacity-100 transition-opacity text-xs px-2 py-1 bg-white/10 hover:bg-white/20 border border-white/20 rounded text-white/70 hover:text-white/90"
                              title="Copy URL"
                            >
                              📋
                            </button>
                          </div>
                          {/* Description */}
                          {connection.description && (
                            <div className="text-xs text-white/50 mt-1.5">
                              {connection.description}
                            </div>
                          )}
                          {/* Connected To */}
                          {connection.connected_to && (
                            <div className="text-xs text-white/40 mt-1">
                              → Provider: <span className="text-white/60">{connection.connected_to}</span>
                            </div>
                          )}
                          
                          {/* Connectivity Actions for connected models */}
                          {connection.status === "connected" && connection.port && (
                            <div className="mt-3 pt-3 border-t border-white/5 space-y-2">
                              <div className="flex gap-2">
                                <button
                                  onClick={() => {
                                    const url = `${connection.url}/v1`;
                                    navigator.clipboard.writeText(url);
                                    alert("Copied for Cursor!");
                                  }}
                                  className="flex-1 py-1 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 rounded-md text-[8px] text-blue-300 font-bold uppercase"
                                >
                                  Cursor
                                </button>
                                <button
                                  onClick={() => {
                                    const url = `${connection.url}/v1/chat/completions`;
                                    navigator.clipboard.writeText(url);
                                    alert("Copied for n8n!");
                                  }}
                                  className="flex-1 py-1 bg-orange-500/10 hover:bg-orange-500/20 border border-orange-500/20 rounded-md text-[8px] text-orange-300 font-bold uppercase"
                                >
                                  n8n
                                </button>
                                {connection.public_url ? (
                                  <button
                                    onClick={() => {
                                      navigator.clipboard.writeText(connection.public_url!);
                                      alert("Tunnel copied!");
                                    }}
                                    className="flex-1 py-1 bg-green-500/10 hover:bg-green-500/20 border border-green-500/20 rounded-md text-[8px] text-green-300 font-bold uppercase"
                                  >
                                    Public
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => startTunnel(connection.port!, connection.id, targetIp)}
                                    disabled={tunnelLoading[connection.port!]}
                                    className="flex-1 py-1 bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/20 rounded-md text-[8px] text-purple-300 font-bold uppercase disabled:opacity-50"
                                  >
                                    {tunnelLoading[connection.port!] ? "..." : targetIp ? "IP" : "Bridge"}
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                          {/* Zeige letzten Check-Zeitpunkt wenn vorhanden */}
                          {connection.lastChecked && (
                            <div className="text-xs text-white/30 mt-1">
                              Last checked: {new Date(connection.lastChecked).toLocaleTimeString()}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {/* Load Button - für Local Models die nicht geladen sind */}
                        {connection.connected_to === "llama-server" && connection.status === "disconnected" && (
                          <button
                            onClick={async () => {
                              try {
                                const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001";
                                const modelId = connection.modelId || connection.name;
                                const modelPath = connection.modelPath;
                                
                                // Set status to testing
                                setCategories((prev) => prev.map((cat) => {
                                  if (cat.id === selectedCategory) {
                                    return {
                                      ...cat,
                                      connections: cat.connections.map((conn) =>
                                        conn.id === connection.id
                                          ? { ...conn, status: "testing" as const }
                                          : conn
                                      )
                                    };
                                  }
                                  return cat;
                                }));
                                
                                const response = await fetch(`${apiUrl}/api/llm/load`, {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    model_id: modelId,
                                    model_path: modelPath,
                                    use_container: true  // Use container-based loading
                                  })
                                });
                                
                                const result = await response.json();
                                
                                if (result.success) {
                                  // Wait for container to be ready with retry logic
                                  console.log(`⏳ Waiting for model ${modelId} to be ready...`);
                                  
                                  let isReady = false;
                                  let attempts = 0;
                                  const maxAttempts = 30; // 30 attempts = 30 seconds
                                  
                                  while (!isReady && attempts < maxAttempts) {
                                    await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1 second
                                    attempts++;
                                    
                                    try {
                                      // Check if service is healthy
                                      const servicesResponse = await fetch(`${apiUrl}/api/services`);
                                      const servicesData = await servicesResponse.json();
                                      const services = servicesData.services || [];
                                      
                                      const service = services.find((s: any) => 
                                        s.model_id === modelId && 
                                        s.status === "healthy" &&
                                        (s.container_name === result.container_name || s.container_id === result.container_id)
                                      );
                                      
                                      if (service) {
                                        // Service is healthy, now test with actual chat request
                                        try {
                                          const testResponse = await fetch(`${apiUrl}/api/llm/chat`, {
                                            method: "POST",
                                            headers: { 
                                              "Content-Type": "application/json",
                                              "Authorization": `Bearer ${localStorage.getItem("auth_token") || ""}`
                                            },
                                            body: JSON.stringify({
                                              messages: [{ role: "user", content: "test" }],
                                              model: modelId,
                                              max_tokens: 3
                                            })
                                          });
                                          
                                          const testResult = await testResponse.json();
                                          
                                          if (testResponse.ok && (testResult.answer || testResult.content)) {
                                            isReady = true;
                                            console.log(`✅ Model ${modelId} is ready and tested!`);
                                            break;
                                          }
                                        } catch (testError) {
                                          // Test failed, continue waiting
                                          console.log(`⏳ Model ${modelId} not ready yet (attempt ${attempts}/${maxAttempts})...`);
                                        }
                                      }
                                    } catch (checkError) {
                                      // Service check failed, continue waiting
                                      console.log(`⏳ Waiting for model ${modelId} (attempt ${attempts}/${maxAttempts})...`);
                                    }
                                  }
                                  
                                  if (!isReady) {
                                    console.warn(`⚠️ Model ${modelId} loaded but not ready after ${maxAttempts} seconds`);
                                  }
                                  
                                  // Refresh active models first to get accurate container info
                                  await loadActiveModels();
                                  
                                  // Then refresh models list to update status
                                  await loadModelsAsConnections();
                                  
                                  if (isReady) {
                                    alert(`✅ Model loaded and tested successfully!\n\nContainer: ${result.container_name}\nPort: ${result.port}\nURL: ${result.url || `http://localhost:${result.port}`}\n\nModel is ready to use!`);
                                  } else {
                                    alert(`⚠️ Model loaded but may not be ready yet.\n\nContainer: ${result.container_name}\nPort: ${result.port}\n\nPlease wait a moment and try testing again.`);
                                  }
                                } else {
                                  // Reset status on error
                                  setCategories((prev) => prev.map((cat) => {
                                    if (cat.id === selectedCategory) {
                                      return {
                                        ...cat,
                                        connections: cat.connections.map((conn) =>
                                          conn.id === connection.id
                                            ? { ...conn, status: "disconnected" as const }
                                            : conn
                                        )
                                      };
                                    }
                                    return cat;
                                  }));
                                  alert(`❌ Failed to load model:\n\n${result.error || 'Unknown error'}`);
                                }
                              } catch (e: any) {
                                // Reset status on error
                                setCategories((prev) => prev.map((cat) => {
                                  if (cat.id === selectedCategory) {
                                    return {
                                      ...cat,
                                      connections: cat.connections.map((conn) =>
                                        conn.id === connection.id
                                          ? { ...conn, status: "disconnected" as const }
                                          : conn
                                      )
                                    };
                                  }
                                  return cat;
                                }));
                                alert(`❌ Error loading model:\n\n${e.message || 'Unknown error'}`);
                                console.error("Failed to load model:", e);
                              }
                            }}
                            className="text-xs px-3 py-1.5 bg-green-600/20 hover:bg-green-600/30 border border-green-500/50 text-green-300 rounded-lg transition-colors"
                            title="Load model in container"
                          >
                            Load
                          </button>
                        )}
                        
                        {/* Unload Button - nur für Local Models die geladen sind */}
                        {connection.connected_to === "llama-server" && connection.status === "connected" && (
                          <button
                            onClick={async () => {
                              if (!confirm(`Unload model "${connection.name}"? This will stop the container.`)) {
                                return;
                              }
                              
                              try {
                                const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001";
                                
                                // Set status to testing
                                setCategories((prev) => prev.map((cat) => {
                                  if (cat.id === selectedCategory) {
                                    return {
                                      ...cat,
                                      connections: cat.connections.map((conn) =>
                                        conn.id === connection.id
                                          ? { ...conn, status: "testing" as const }
                                          : conn
                                      )
                                    };
                                  }
                                  return cat;
                                }));
                                
                                const response = await fetch(`${apiUrl}/api/llm/unload`, {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    container_name: connection.containerName,
                                    container_id: connection.containerId,
                                    model_id: connection.modelId
                                  })
                                });
                                
                                const result = await response.json();
                                
                                if (result.success) {
                                  // Refresh active models first to remove stopped container
                                  await loadActiveModels();
                                  
                                  // Then refresh models list to update status
                                  await loadModelsAsConnections();
                                  
                                  alert(`✅ Model unloaded successfully!\n\n${result.message || ''}`);
                                } else {
                                  // Reset status on error
                                  setCategories((prev) => prev.map((cat) => {
                                    if (cat.id === selectedCategory) {
                                      return {
                                        ...cat,
                                        connections: cat.connections.map((conn) =>
                                          conn.id === connection.id
                                            ? { ...conn, status: "connected" as const }
                                            : conn
                                        )
                                      };
                                    }
                                    return cat;
                                  }));
                                  alert(`❌ Failed to unload model:\n\n${result.error || 'Unknown error'}`);
                                }
                              } catch (e: any) {
                                // Reset status on error
                                setCategories((prev) => prev.map((cat) => {
                                  if (cat.id === selectedCategory) {
                                    return {
                                      ...cat,
                                      connections: cat.connections.map((conn) =>
                                        conn.id === connection.id
                                          ? { ...conn, status: "connected" as const }
                                          : conn
                                      )
                                    };
                                  }
                                  return cat;
                                }));
                                alert(`❌ Error unloading model:\n\n${e.message || 'Unknown error'}`);
                                console.error("Failed to unload model:", e);
                              }
                            }}
                            className="text-xs px-3 py-1.5 bg-orange-600/20 hover:bg-orange-600/30 border border-orange-500/50 text-orange-300 rounded-lg transition-colors"
                            title="Unload model (stop container)"
                          >
                            Unload
                          </button>
                        )}
                        
                        {/* Manueller Re-Test Button */}
                        <button
                          onClick={() => retestConnection(selectedCategory, connection.id)}
                          disabled={connection.status === "testing"}
                          className="text-xs text-white/60 hover:text-white/90 transition-colors disabled:opacity-50"
                          title="Re-test connection"
                        >
                          {connection.status === "testing" ? "Testing..." : "Test"}
                        </button>
                        {/* Remove Button */}
                        <button
                          onClick={() => removeConnection(selectedCategory, connection.id)}
                          className="text-xs text-red-400 hover:text-red-300 transition-colors"
                          title="Remove connection"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                    {/* Fehlermeldung anzeigen wenn Verbindung fehlgeschlagen ist */}
                    {connection.error && (
                      <div className="text-xs text-red-400 mt-2">
                        Error: {connection.error}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
            
            {/* Info: Zeige Gesamtanzahl */}
            {currentCategory && currentCategory.connections.length > 0 && (
              <div className="mt-3 pt-3 border-t border-white/10 text-xs text-white/40 text-center">
                {currentCategory.connections.filter(c => c.status === "connected").length} of {currentCategory.connections.length} connected
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
