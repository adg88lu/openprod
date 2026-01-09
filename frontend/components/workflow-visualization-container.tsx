"use client";

import React, { useState, useEffect } from "react";
import { useApi } from "@/lib/api-client";

interface Workflow {
  id: string;
  name: string;
  active: boolean;
  webhook_url?: string;
  description?: string;
}

/**
 * WorkflowVisualizationContainer Component
 * 
 * Displays workflows as visual cards/images for easy oversight.
 * Each workflow has its own visual representation.
 * Runs continuously even when sidebar is closed.
 */
export function WorkflowVisualizationContainer() {
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [loading, setLoading] = useState(false);
  const [lastCheck, setLastCheck] = useState<Date | null>(null);
  const { get } = useApi();

  const fetchWorkflows = async () => {
    try {
      setLoading(true);
      const data = await get("/api/workflows");
      setWorkflows(data.workflows || []);
      setLastCheck(new Date());
    } catch (err) {
      console.error("Failed to fetch workflows:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Initial fetch only
    fetchWorkflows();
  }, []);

  // Generate a visual representation for each workflow
  const getWorkflowVisual = (workflow: Workflow) => {
    // Use workflow name to generate a consistent color
    const hash = workflow.name.split('').reduce((acc, char) => {
      return char.charCodeAt(0) + ((acc << 5) - acc);
    }, 0);
    
    const hue = Math.abs(hash) % 360;
    const bgColor = `hsl(${hue}, 70%, 20%)`;
    const borderColor = workflow.active ? `hsl(${hue}, 70%, 50%)` : `hsl(${hue}, 30%, 30%)`;

    return { bgColor, borderColor };
  };

  return (
    <div className="bg-white/5 rounded-xl p-4 border border-white/10">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-white/90 uppercase tracking-wide">
          Workflows
        </h3>
        <div className="flex items-center gap-2">
          {lastCheck && (
            <span className="text-xs text-white/50">
              {lastCheck.toLocaleTimeString()}
            </span>
          )}
          <button
            onClick={fetchWorkflows}
            disabled={loading}
            className="text-xs text-white/60 hover:text-white/90 transition-colors px-2 py-1 rounded bg-white/10 hover:bg-white/20"
          >
            {loading ? "..." : "Refresh"}
          </button>
        </div>
      </div>

      {loading && workflows.length === 0 ? (
        <div className="text-white/60 text-sm">Loading workflows...</div>
      ) : workflows.length === 0 ? (
        <div className="text-white/60 text-sm">No workflows found</div>
      ) : (
        <div className="space-y-2">
          {workflows.map((workflow) => {
            const { bgColor, borderColor } = getWorkflowVisual(workflow);
            return (
              <div
                key={workflow.id}
                className="p-3 rounded-lg bg-white/5 hover:bg-white/10 transition-colors border border-white/10"
                style={{
                  backgroundColor: bgColor,
                  borderColor: borderColor
                }}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <div
                        className={`w-2 h-2 rounded-full ${
                          workflow.active ? "bg-green-400" : "bg-gray-400"
                        }`}
                      />
                      {workflow.active && (
                        <div className="absolute inset-0 w-2 h-2 rounded-full bg-green-400 animate-ping opacity-75" />
                      )}
                    </div>
                    <span className="text-sm font-medium text-white/90 line-clamp-1">
                      {workflow.name}
                    </span>
                  </div>
                  <span className="text-xs text-white/60">
                    {workflow.active ? "Active" : "Inactive"}
                  </span>
                </div>
                {workflow.description && (
                  <div className="text-xs text-white/60 mt-1 line-clamp-2">
                    {workflow.description}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

