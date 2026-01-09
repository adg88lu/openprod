"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { useApi } from "@/lib/api-client"
import { Workflow, ExternalLink, Download, CheckCircle, AlertCircle } from "lucide-react"

interface WorkflowTemplate {
  id: string
  name: string
  description: string
  requires: string[]
  category: string
}

interface N8nStatus {
  running: boolean
  url: string
  status: string
  error?: string
}

interface WorkflowManagerProps {
  onClose: () => void
}

export function WorkflowManager({ onClose }: WorkflowManagerProps) {
  const { get, post } = useApi()
  const [workflows, setWorkflows] = useState<WorkflowTemplate[]>([])
  const [n8nStatus, setN8nStatus] = useState<N8nStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [creatingWorkflow, setCreatingWorkflow] = useState<string | null>(null)

  useEffect(() => {
    loadWorkflows()
  }, [])

  const loadWorkflows = async () => {
    try {
      const response = await get("/api/workflows")
      setWorkflows(response.workflows || [])
      setN8nStatus(response.n8n_status)
    } catch (error) {
      console.error("Failed to load workflows:", error)
    } finally {
      setLoading(false)
    }
  }

  const handleCreateWorkflow = async (workflowId: string, importToN8n = false) => {
    setCreatingWorkflow(workflowId)
    try {
      await post("/api/workflows/create", {
        workflow_id: workflowId,
        import_to_n8n: importToN8n,
      })
      // Optionally show success message
    } catch (error) {
      console.error("Failed to create workflow:", error)
    } finally {
      setCreatingWorkflow(null)
    }
  }

  const getCategoryColor = (category: string) => {
    switch (category) {
      case "ai":
        return "bg-blue-500/10 text-blue-500 border-blue-500/20"
      case "automation":
        return "bg-green-500/10 text-green-500 border-green-500/20"
      default:
        return "bg-gray-500/10 text-gray-500 border-gray-500/20"
    }
  }

  if (loading) {
    return (
      <Card className="bg-card border-border">
        <CardContent className="flex items-center justify-center p-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="bg-card border-border">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-card-foreground flex items-center gap-2">
              <Workflow className="h-5 w-5" />
              Workflow Manager
            </CardTitle>
            <CardDescription className="text-muted-foreground">Create and manage automation workflows</CardDescription>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            ×
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* n8n Status */}
        <div className="p-3 bg-muted rounded border border-border">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {n8nStatus?.running ? (
                <CheckCircle className="h-4 w-4 text-green-500" />
              ) : (
                <AlertCircle className="h-4 w-4 text-red-500" />
              )}
              <span className="font-medium text-sm">n8n Status:</span>
              <Badge variant={n8nStatus?.running ? "default" : "destructive"} className="text-xs">
                {n8nStatus?.status || "unknown"}
              </Badge>
            </div>
            {n8nStatus?.running && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.open(n8nStatus.url, "_blank")}
                className="border-border"
              >
                <ExternalLink className="h-4 w-4 mr-2" />
                Open n8n
              </Button>
            )}
          </div>
          {n8nStatus?.error && <p className="text-xs text-destructive mt-2">{n8nStatus.error}</p>}
        </div>

        {/* Workflow Templates */}
        <div className="space-y-3">
          <h4 className="text-sm font-medium text-card-foreground">Available Workflow Templates</h4>
          {workflows.map((workflow) => (
            <Card key={workflow.id} className="bg-muted border-border">
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <h5 className="font-medium text-card-foreground">{workflow.name}</h5>
                      <Badge className={getCategoryColor(workflow.category)} variant="outline">
                        {workflow.category}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground mb-3">{workflow.description}</p>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">Requires:</span>
                      {workflow.requires.map((req) => (
                        <Badge key={req} variant="secondary" className="text-xs">
                          {req}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-2 ml-4">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleCreateWorkflow(workflow.id, false)}
                      disabled={creatingWorkflow === workflow.id}
                      className="border-border"
                    >
                      <Download className="h-4 w-4 mr-2" />
                      Create
                    </Button>
                    {n8nStatus?.running && (
                      <Button
                        size="sm"
                        onClick={() => handleCreateWorkflow(workflow.id, true)}
                        disabled={creatingWorkflow === workflow.id}
                        className="bg-primary hover:bg-primary/90 text-primary-foreground"
                      >
                        {creatingWorkflow === workflow.id ? "Creating..." : "Create & Import"}
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Help Text */}
        <div className="text-xs text-muted-foreground p-3 bg-muted/50 rounded border border-border">
          <p>
            Workflows can access your documents at <code>/host_docs</code> and communicate with AI models through the
            internal network. Start n8n from the Apps section to import workflows directly.
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
