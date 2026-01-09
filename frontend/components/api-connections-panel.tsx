"use client";

import React, { useState } from "react";

/**
 * API Connection Interface
 * 
 * Zentrale Definition für API-Verbindungen.
 * Wird von allen Komponenten verwendet, die API-Status anzeigen.
 * 
 * @property id - Eindeutige Identifikation
 * @property name - Anzeigename (z.B. "LM Studio")
 * @property type - Kategorie (z.B. "LLM", "Workflow", "Infra")
 * @property status - Verbindungsstatus ("ok" | "degraded" | "down")
 * @property latencyMs - Latenz in Millisekunden (optional)
 * @property lastPing - Zeitpunkt des letzten Pings (optional)
 */
export interface ApiConnection {
  id: string;
  name: string;
  type: "LLM" | "Workflow" | "Infra" | "Other";
  status: "ok" | "degraded" | "down";
  latencyMs?: number;
  lastPing?: number;
}

/**
 * Status-Gewichtung für Sortierung
 * 
 * Wird verwendet um APIs nach Wichtigkeit zu sortieren:
 * - down (0): Kritisch - zuerst anzeigen
 * - degraded (1): Warnung - in der Mitte
 * - ok (2): OK - zuletzt
 */
const statusWeights: Record<"ok" | "degraded" | "down", number> = {
  down: 0,
  degraded: 1,
  ok: 2
};

/**
 * ApiConnectionsPanel Component
 * 
 * Zentrale Komponente für die Anzeige von API-Verbindungen.
 * 
 * Features:
 * - Sortiert nach Status-Gewichtung (kritische zuerst) + Name
 * - Glass-Styling konsistent mit Rest der App
 * - Subcards mit Badge für Status
 * - Mini-Progressbar für Latenz
 * - Filterchips für Kategorien (optional)
 * 
 * @param connections - Array von API-Verbindungen
 * @param onReconnect - Callback für Reconnect-Action (optional)
 * @param showFilters - Zeige Filter-Chips (optional, default: false)
 */
export function ApiConnectionsPanel({
  connections,
  onReconnect,
  showFilters = false
}: {
  connections: ApiConnection[];
  onReconnect?: (id: string) => void;
  showFilters?: boolean;
}) {
  // Filter-State für Kategorien
  const [activeFilter, setActiveFilter] = useState<ApiConnection["type"] | "All">("All");

  // Sortiere Verbindungen: Zuerst nach Status-Gewichtung, dann nach Name
  const sortedConnections = React.useMemo(() => {
    return [...connections]
      .filter(conn => activeFilter === "All" || conn.type === activeFilter)
      .sort((a, b) => {
        // Zuerst nach Status-Gewichtung (kritische zuerst)
        const statusDiff = statusWeights[a.status] - statusWeights[b.status];
        if (statusDiff !== 0) return statusDiff;
        // Dann alphabetisch nach Name
        return a.name.localeCompare(b.name);
      });
  }, [connections, activeFilter]);

  // Eindeutige Typen für Filter-Chips
  const types = React.useMemo(() => {
    const uniqueTypes = new Set(connections.map(c => c.type));
    return Array.from(uniqueTypes);
  }, [connections]);

  return (
    <div className="bg-transparent rounded-xl p-2">
      {/* Header mit Titel und optionalen Filtern */}
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-semibold text-white/90 uppercase tracking-wide">
          API Connections
        </h3>
        {showFilters && types.length > 0 && (
          <div className="flex gap-2">
            <button
              onClick={() => setActiveFilter("All")}
              className={`px-2 py-1 text-xs rounded ${
                activeFilter === "All"
                  ? "bg-blue-600 text-white"
                  : "bg-white/10 text-white/60 hover:text-white/90"
              }`}
            >
              All
            </button>
            {types.map(type => (
              <button
                key={type}
                onClick={() => setActiveFilter(type)}
                className={`px-2 py-1 text-xs rounded ${
                  activeFilter === type
                    ? "bg-blue-600 text-white"
                    : "bg-white/10 text-white/60 hover:text-white/90"
                }`}
              >
                {type}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Verbindungs-Liste - Kompakt für Dashboard */}
      <div className="space-y-1.5">
        {sortedConnections.length === 0 ? (
          <div className="text-center text-white/60 text-xs py-2">
            No connections
          </div>
        ) : (
          sortedConnections.slice(0, 5).map((connection) => (
            <div
              key={connection.id}
              className="bg-white/5 rounded-lg p-2 border border-white/10 hover:bg-white/10 transition-colors"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  {/* Name und Typ - Kompakt */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-medium text-white/90 truncate">
                      {connection.name}
                    </span>
                    {/* Status Badge - Kompakt */}
                    <span
                      className={`text-xs px-1.5 py-0.5 rounded-full flex-shrink-0 ${
                        connection.status === "ok"
                          ? "bg-green-500/20 text-green-400"
                          : connection.status === "degraded"
                          ? "bg-yellow-500/20 text-yellow-400"
                          : "bg-red-500/20 text-red-400"
                      }`}
                    >
                      {connection.status === "ok" ? "✓" : connection.status === "degraded" ? "⚠" : "✗"}
                    </span>
                  </div>

                  {/* Latenz - Kompakt (nur wenn vorhanden) */}
                  {connection.latencyMs !== undefined && (
                    <div className="text-xs text-white/40 mt-0.5">
                      {connection.latencyMs}ms
                    </div>
                  )}
                </div>

                {/* Reconnect Button */}
                {onReconnect && connection.status !== "ok" && (
                  <button
                    onClick={() => onReconnect(connection.id)}
                    className="text-xs text-blue-400 hover:text-blue-300 transition-colors ml-2"
                    title="Reconnect"
                  >
                    ↻
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

