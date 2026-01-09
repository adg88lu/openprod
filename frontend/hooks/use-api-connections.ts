"use client";

import { useState, useEffect, useCallback } from "react";

/**
 * API Connection Interface
 * 
 * Zentrale Definition für API-Verbindungen.
 * Wird von allen Komponenten verwendet, die API-Status anzeigen.
 */
export interface ApiConnection {
  id: string;
  name: string;
  type: "LLM" | "Workflow" | "Infra" | "Other";
  status: "ok" | "degraded" | "down";
  latencyMs?: number;
  lastPing?: number;
  url?: string; // Optional: URL für Reconnect
}

/**
 * useApiConnections Hook
 * 
 * Zentrale Datenquelle für alle API-Verbindungen.
 * 
 * Features:
 * - Lädt Verbindungen aus localStorage
 * - Automatische Tests beim Start
 * - Periodische Re-Checks
 * - Sortierung nach Status + Name
 * 
 * @returns { connections, refreshConnection, reconnect }
 */
export function useApiConnections() {
  const [connections, setConnections] = useState<ApiConnection[]>([]);
  const [loading, setLoading] = useState(false);

  /**
   * Testet eine API-Verbindung
   * 
   * Für LM Studio wird ein vollständiger Chat-Test durchgeführt.
   */
  const testConnection = useCallback(async (
    url: string,
    name?: string
  ): Promise<{ status: "ok" | "degraded" | "down"; latencyMs?: number; error?: string }> => {
    try {
      const cleanUrl = url.trim().replace(/\/+$/, "");
      let testUrl = `${cleanUrl}/v1/models`;
      
      if (cleanUrl.includes('/v1')) {
        testUrl = `${cleanUrl}/models`;
      }
      
      const startTime = Date.now();
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000); // Increased to 10s for more reliable health checks
      
      const response = await fetch(testUrl, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal
      });
      
      clearTimeout(timeoutId);
      const latencyMs = Date.now() - startTime;

      if (response.ok) {
        // Für LM Studio: Zusätzlicher Chat-Test
        if (name?.toLowerCase().includes("lm studio") || url.includes("1234")) {
          try {
            const chatStartTime = Date.now();
            const chatResponse = await fetch(`${cleanUrl}/v1/chat/completions`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                model: "test",
                messages: [{ role: "user", content: "test" }],
                max_tokens: 5
              }),
              signal: AbortSignal.timeout(5000)
            });
            
            if (chatResponse.ok) {
              const chatLatency = Date.now() - chatStartTime;
              return { status: "ok", latencyMs: chatLatency };
            }
          } catch (chatErr) {
            console.warn("Chat test failed:", chatErr);
            return { status: "degraded", latencyMs, error: "Chat endpoint not working" };
          }
        }
        
        return { status: "ok", latencyMs };
      } else {
        return { status: "down", error: `HTTP ${response.status}` };
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        return { status: "down", error: "Connection timeout" };
      }
      return { status: "down", error: err.message || "Connection failed" };
    }
  }, []);

  /**
   * Lädt Verbindungen aus localStorage und testet sie
   */
  const loadConnections = useCallback(async () => {
    setLoading(true);
    try {
      // Lade aus API Manager localStorage
      const saved = localStorage.getItem("api_connections");
      if (saved) {
        const parsed = JSON.parse(saved);
        const goingInCategory = parsed.find((c: any) => c.id === "going_in");
        
        if (goingInCategory && goingInCategory.connections) {
          // Konvertiere zu ApiConnection Format
          const apiConnections: ApiConnection[] = goingInCategory.connections.map((conn: any) => ({
            id: conn.id,
            name: conn.name,
            type: conn.name?.toLowerCase().includes("lm studio") ? "LLM" : "Other",
            status: conn.status === "connected" ? "ok" : conn.status === "testing" ? "degraded" : "down",
            latencyMs: undefined,
            lastPing: conn.lastChecked,
            url: conn.url
          }));

          // Teste alle Verbindungen
          const testedConnections = await Promise.all(
            apiConnections.map(async (conn) => {
              if (!conn.url) return conn;
              const testResult = await testConnection(conn.url, conn.name);
              return {
                ...conn,
                status: testResult.status,
                latencyMs: testResult.latencyMs,
                lastPing: Date.now()
              };
            })
          );

          setConnections(testedConnections);
        }
      }
    } catch (e) {
      console.error("Failed to load connections:", e);
    } finally {
      setLoading(false);
    }
  }, [testConnection]);

  /**
   * Initiales Laden beim Mount
   */
  useEffect(() => {
    loadConnections();
  }, [loadConnections]);

  /**
   * Periodische Re-Checks alle 90 Sekunden (reduced from 60s to reduce load)
   * Staggered start: 20 second delay to avoid simultaneous checks
   */
  useEffect(() => {
    const initialDelay = 20000; // 20 second initial delay
    let intervalId: NodeJS.Timeout | null = null;
    
    const timeoutId = setTimeout(() => {
      intervalId = setInterval(() => {
        loadConnections();
      }, 180000); // 3 minutes (180 seconds)
    }, initialDelay);

    return () => {
      clearTimeout(timeoutId);
      if (intervalId) {
        clearInterval(intervalId);
      }
    };
  }, [loadConnections]);

  /**
   * Reconnect-Funktion
   */
  const reconnect = useCallback(async (id: string) => {
    const connection = connections.find(c => c.id === id);
    if (!connection || !connection.url) return;

    setConnections(prev => prev.map(c =>
      c.id === id ? { ...c, status: "degraded" } : c
    ));

    const result = await testConnection(connection.url, connection.name);
    setConnections(prev => prev.map(c =>
      c.id === id
        ? { ...c, status: result.status, latencyMs: result.latencyMs, lastPing: Date.now() }
        : c
    ));
  }, [connections, testConnection]);

  /**
   * Refresh einzelner Verbindung
   */
  const refreshConnection = useCallback(async (id: string) => {
    await reconnect(id);
  }, [reconnect]);

  return {
    connections,
    loading,
    reconnect,
    refreshConnection,
    reload: loadConnections
  };
}

