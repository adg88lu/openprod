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
 * WorkflowLauncher Component
 * 
 * Displays list of n8n workflows and allows execution via webhook.
 * Shows execution status and results.
 */
export function WorkflowLauncher() {
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [loading, setLoading] = useState(false);
  const [executing, setExecuting] = useState<Set<string>>(new Set());
  const [results, setResults] = useState<Record<string, any>>({});
  const { get, post } = useApi();

  const fetchWorkflows = async () => {
    try {
      setLoading(true);
      const data = await get("/api/workflows");
      setWorkflows(data.workflows || []);
    } catch (err) {
      console.error("Failed to fetch workflows:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Only fetch on mount/reload - no auto-refresh
    fetchWorkflows();
  }, []);

  const executeWorkflow = async (workflowId: string) => {
    if (executing.has(workflowId)) return;

    try {
      setExecuting((prev) => new Set(prev).add(workflowId));
      
      // Send empty payload by default - n8n webhooks can accept any payload
      // If workflow needs specific fields, they should be configured in n8n
      const response = await post(`/api/workflow/run/${workflowId}`, {});

      // Dispatch event for timeline if successful
      if (response.success && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('workflow-execution'));
        
        // Also log to backend for persistence
        try {
          await post('/api/logging/events', {
            type: 'workflow',
            data: {
              workflow_id: workflowId,
              success: true,
              timestamp: new Date().toISOString()
            }
          });
        } catch (e) {
          console.warn('Failed to log workflow event:', e);
        }
      }

      setResults((prev) => ({
        ...prev,
        [workflowId]: {
          success: response.success,
          response: response.response,
          error: response.error,
          timestamp: new Date(),
        },
      }));
    } catch (err: any) {
      setResults((prev) => ({
        ...prev,
        [workflowId]: {
          success: false,
          error: err.message || "Failed to execute workflow",
          timestamp: new Date(),
        },
      }));
    } finally {
      setExecuting((prev) => {
        const next = new Set(prev);
        next.delete(workflowId);
        return next;
      });
    }
  };

  return (
    <div className="bg-white/5 rounded-xl p-4 border border-white/10">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-white/90 uppercase tracking-wide">
          Workflows
        </h3>
        <button
          onClick={fetchWorkflows}
          disabled={loading}
          className="text-xs text-white/60 hover:text-white/90 transition-colors"
        >
          {loading ? "..." : "↻"}
        </button>
      </div>

      {loading && workflows.length === 0 ? (
        <div className="text-white/60 text-sm">Loading workflows...</div>
      ) : workflows.length === 0 ? (
        <div className="space-y-2">
          <div className="text-white/60 text-xs mb-2">Example Workflows:</div>
          {[
            { id: "test-1", name: "Test Workflow 1", active: true },
          ].map((workflow) => (
            <div
              key={workflow.id}
              className="bg-white/5 rounded-lg p-3 border border-white/10"
            >
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-sm font-medium text-white/90">
                      {workflow.name}
                    </span>
                    <span className="text-xs px-2 py-0.5 bg-green-500/20 text-green-400 rounded-full">
                      Active
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => executeWorkflow(workflow.id)}
                disabled={executing.has(workflow.id)}
                className="w-full px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white text-xs rounded-lg font-medium transition-colors"
              >
                {executing.has(workflow.id) ? "Executing..." : "Run"}
              </button>

              {results[workflow.id] && (
                <div
                  className={`mt-2 p-2 rounded text-xs ${
                    results[workflow.id].success
                      ? "bg-green-500/20 text-green-400"
                      : "bg-red-500/20 text-red-400"
                  }`}
                >
                  {results[workflow.id].success
                    ? "✓ Executed successfully"
                    : `✗ ${results[workflow.id].error}`}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2 max-h-[400px] overflow-y-auto">
          {workflows.map((workflow) => (
            <div
              key={workflow.id}
              className="bg-white/5 rounded-lg p-3 border border-white/10"
            >
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-sm font-medium text-white/90">
                      {workflow.name}
                    </span>
                    {workflow.active ? (
                      <span className="text-xs px-2 py-0.5 bg-green-500/20 text-green-400 rounded-full">
                        Active
                      </span>
                    ) : (
                      <span className="text-xs px-2 py-0.5 bg-gray-500/20 text-gray-400 rounded-full">
                        Inactive
                      </span>
                    )}
                  </div>
                  {workflow.description && (
                    <div className="text-xs text-white/60 mb-2">
                      {workflow.description}
                    </div>
                  )}
                </div>
              </div>

              <button
                onClick={() => executeWorkflow(workflow.id)}
                disabled={!workflow.active || executing.has(workflow.id)}
                className="w-full px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white text-xs rounded-lg font-medium transition-colors"
              >
                {executing.has(workflow.id)
                  ? "Executing..."
                  : workflow.active
                  ? "Run"
                  : "Inactive"}
              </button>

              {/* Show execution result */}
              {results[workflow.id] && (
                <div
                  className={`mt-2 p-2 rounded text-xs ${
                    results[workflow.id].success
                      ? "bg-green-500/20 text-green-400"
                      : "bg-red-500/20 text-red-400"
                  }`}
                >
                  {results[workflow.id].success
                    ? "✓ Executed successfully"
                    : `✗ ${results[workflow.id].error}`}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

