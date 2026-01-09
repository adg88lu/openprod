"use client";

import React, { useState, useEffect } from "react";

/**
 * ApiCollectionPanel Component
 * 
 * Displays API connections from APIManager in a compact sidebar panel.
 * Shows name, type badge, status, with buttons for "Copy URL", "Test", and "Use in Chat" toggle.
 * 
 * Reuses data from APIManager (stored in localStorage) to avoid duplication.
 * State is persisted in localStorage like the current manager.
 */

interface ApiConnection {
  id: string;
  name: string;
  type: "going_in" | "going_out" | "other_connected";
  status: "connected" | "testing" | "error" | "disconnected";
  url: string;
  lastChecked?: number;
  error?: string;
}

interface ApiCategory {
  id: string;
  label: string;
  connections: ApiConnection[];
}

export function ApiCollectionPanel() {
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [activeForChat, setActiveForChat] = useState<Set<string>>(new Set());

  // Load connections from localStorage (same source as APIManager)
  useEffect(() => {
    const loadConnections = () => {
      try {
        const saved = localStorage.getItem("api_connections");
        if (saved) {
          const parsed = JSON.parse(saved);
          setCategories(parsed);
        }
      } catch (e) {
        console.error("Failed to load API connections:", e);
      }
    };

    loadConnections();
    
    // Reload every 60 seconds to stay in sync with APIManager (reduced from 30s to reduce load)
    // Staggered start: 10 second delay to avoid simultaneous checks
    const initialDelay = 10000;
    let intervalId: NodeJS.Timeout | null = null;
    
    const timeoutId = setTimeout(() => {
      intervalId = setInterval(loadConnections, 600000); // 10 minutes (reduced to minimize backend load)
    }, initialDelay);
    
    return () => {
      clearTimeout(timeoutId);
      if (intervalId) {
        clearInterval(intervalId);
      }
    };
  }, []);

  // Load active-for-chat state from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem("api_active_for_chat");
      if (saved) {
        setActiveForChat(new Set(JSON.parse(saved)));
      }
    } catch (e) {
      console.error("Failed to load active-for-chat state:", e);
    }
  }, []);

  // Copy URL to clipboard
  const copyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      // Visual feedback could be added here (toast notification)
    } catch (e) {
      console.error("Failed to copy URL:", e);
    }
  };

  // Test connection (call health check)
  const testConnection = async (connection: ApiConnection) => {
    try {
      // Update status to testing
      const updatedCategories = categories.map(cat => ({
        ...cat,
        connections: cat.connections.map(conn =>
          conn.id === connection.id
            ? { ...conn, status: "testing" as const, lastChecked: Date.now() }
            : conn
        )
      }));
      setCategories(updatedCategories);
      localStorage.setItem("api_connections", JSON.stringify(updatedCategories));

      // Perform health check
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001";
      let testUrl = connection.url;
      
      // Special handling for LM Studio
      if (connection.name.toLowerCase().includes("lm studio") || connection.url.includes("1234")) {
        testUrl = `${apiUrl}/api/llm/health`;
      } else {
        // Try direct health check
        testUrl = `${connection.url}/health` || `${connection.url}/healthz`;
      }

      const response = await fetch(testUrl, {
        method: "GET",
        signal: AbortSignal.timeout(10000), // Increased to 10s for more reliable health checks
      });

      const finalStatus = response.ok ? "connected" : "error";
      const finalCategories = categories.map(cat => ({
        ...cat,
        connections: cat.connections.map(conn =>
          conn.id === connection.id
            ? {
                ...conn,
                status: finalStatus,
                lastChecked: Date.now(),
                error: response.ok ? undefined : `HTTP ${response.status}`
              }
            : conn
        )
      }));
      setCategories(finalCategories);
      localStorage.setItem("api_connections", JSON.stringify(finalCategories));
    } catch (e) {
      // Update status to error
      let errorMessage = "Connection failed";
      if (e instanceof Error) {
        if (e.name === "AbortError" || e.message.includes("aborted")) {
          errorMessage = "Request timeout - service may be slow or unavailable";
        } else {
          errorMessage = e.message;
        }
      }
      
      const errorCategories = categories.map(cat => ({
        ...cat,
        connections: cat.connections.map(conn =>
          conn.id === connection.id
            ? {
                ...conn,
                status: "error" as const,
                lastChecked: Date.now(),
                error: errorMessage
              }
            : conn
        )
      }));
      setCategories(errorCategories);
      localStorage.setItem("api_connections", JSON.stringify(errorCategories));
    }
  };

  // Toggle "Use in Chat" for a connection
  const toggleUseInChat = (connectionId: string) => {
    const newActive = new Set(activeForChat);
    if (newActive.has(connectionId)) {
      newActive.delete(connectionId);
    } else {
      newActive.add(connectionId);
    }
    setActiveForChat(newActive);
    localStorage.setItem("api_active_for_chat", JSON.stringify(Array.from(newActive)));
    
    // If this is LM Studio, also update lm_studio_active
    const connection = categories
      .flatMap(cat => cat.connections)
      .find(conn => conn.id === connectionId);
    if (connection && (connection.name.toLowerCase().includes("lm studio") || connection.url.includes("1234"))) {
      localStorage.setItem("lm_studio_active", newActive.has(connectionId) ? "true" : "false");
    }
  };

  // Get all connections across all categories
  const allConnections = categories.flatMap(cat => cat.connections);

  // Sort by status (connected first) then by name
  const sortedConnections = [...allConnections].sort((a, b) => {
    const statusWeights = { connected: 0, testing: 1, error: 2, disconnected: 3 };
    const statusDiff = (statusWeights[a.status] || 3) - (statusWeights[b.status] || 3);
    if (statusDiff !== 0) return statusDiff;
    return a.name.localeCompare(b.name);
  });

  return (
    <div className="bg-white/5 rounded-xl p-4 border border-white/10">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-white/90 uppercase tracking-wide">
          API Collection
        </h3>
        <span className="text-xs text-white/60">
          {sortedConnections.length} {sortedConnections.length === 1 ? "endpoint" : "endpoints"}
        </span>
      </div>

      {sortedConnections.length === 0 ? (
        <div className="text-center text-white/60 text-sm py-4">
          No APIs configured. Add them in "CALL APIs" dropdown.
        </div>
      ) : (
        <div className="space-y-2 max-h-[400px] overflow-y-auto" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
          {sortedConnections.map((connection) => (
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
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    {/* Status Indicator */}
                    <div className="relative flex-shrink-0">
                      <div
                        className={`w-2 h-2 rounded-full ${
                          connection.status === "connected"
                            ? "bg-green-400"
                            : connection.status === "testing"
                            ? "bg-yellow-400 animate-pulse"
                            : "bg-red-400"
                        }`}
                      />
                      {connection.status === "connected" && (
                        <div className="absolute inset-0 w-2 h-2 rounded-full bg-green-400 animate-ping opacity-75" />
                      )}
                    </div>
                    
                    {/* Name */}
                    <span className="text-sm font-medium text-white/90 truncate">
                      {connection.name}
                    </span>
                    
                    {/* Type Badge */}
                    <span className="text-xs px-2 py-0.5 bg-white/10 text-white/60 rounded-full flex-shrink-0">
                      {connection.type === "going_in" ? "In" : connection.type === "going_out" ? "Out" : "Other"}
                    </span>
                  </div>
                  
                  {/* URL (truncated) */}
                  <div className="text-xs text-white/60 truncate" title={connection.url}>
                    {connection.url}
                  </div>
                  
                  {/* Error Message */}
                  {connection.error && (
                    <div className="text-xs text-red-400 mt-1 truncate" title={connection.error}>
                      {connection.error}
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 mt-2">
                {/* Copy URL Button */}
                <button
                  onClick={() => copyUrl(connection.url)}
                  className="flex-1 px-2 py-1 bg-white/10 hover:bg-white/20 text-white/90 text-xs rounded transition-colors"
                  title="Copy URL to clipboard"
                >
                  Copy
                </button>
                
                {/* Test Button */}
                <button
                  onClick={() => testConnection(connection)}
                  disabled={connection.status === "testing"}
                  className="flex-1 px-2 py-1 bg-blue-600/50 hover:bg-blue-600/70 disabled:bg-white/10 disabled:text-white/40 text-white text-xs rounded transition-colors"
                  title="Test connection"
                >
                  {connection.status === "testing" ? "..." : "Test"}
                </button>
                
                {/* Use in Chat Toggle */}
                <button
                  onClick={() => toggleUseInChat(connection.id)}
                  className={`px-2 py-1 text-xs rounded transition-colors ${
                    activeForChat.has(connection.id)
                      ? "bg-green-600/50 hover:bg-green-600/70 text-white"
                      : "bg-white/10 hover:bg-white/20 text-white/60"
                  }`}
                  title={activeForChat.has(connection.id) ? "Active for chat" : "Use in chat"}
                >
                  {activeForChat.has(connection.id) ? "✓" : "○"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

