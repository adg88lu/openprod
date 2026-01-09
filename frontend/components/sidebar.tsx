"use client"

import { ScrollArea } from "@/components/ui/scroll-area"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { LucideContainer, Trash2, ExternalLink } from "lucide-react"

interface Container {
  id: string
  name: string
  image: string
  status: string
}

interface SidebarProps {
  containers: Container[]
  onRemoveContainer: (container: Container) => void
}

export function Sidebar({ containers, onRemoveContainer }: SidebarProps) {
  const runningContainers = containers.filter((c) => c.status === "running")
  const stoppedContainers = containers.filter((c) => c.status !== "running")

  return (
    <aside className="w-80 bg-sidebar border-r border-sidebar-border p-4">
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-sidebar-foreground mb-2">Active Projects</h2>
        <p className="text-sm text-muted-foreground">Running containers and services</p>
      </div>

      <ScrollArea className="h-[calc(100vh-120px)]">
        <div className="space-y-4">
          {runningContainers.length > 0 && (
            <div>
              <h3 className="text-sm font-medium text-sidebar-foreground mb-3 flex items-center gap-2">
                <LucideContainer className="h-4 w-4" />
                Running ({runningContainers.length})
              </h3>
              <div className="space-y-2">
                {runningContainers.map((container) => (
                  <Card key={container.id} className="p-3 bg-sidebar-primary border-sidebar-border">
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-sidebar-primary-foreground truncate">
                          {container.name.replace(/^[^_]*_/, "")}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">{container.image}</p>
                        <Badge variant="secondary" className="mt-1 text-xs">
                          {container.status}
                        </Badge>
                      </div>
                      <div className="flex gap-1 ml-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onRemoveContainer(container)}
                          className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {stoppedContainers.length > 0 && (
            <div>
              <h3 className="text-sm font-medium text-sidebar-foreground mb-3">Stopped ({stoppedContainers.length})</h3>
              <div className="space-y-2">
                {stoppedContainers.map((container) => (
                  <Card key={container.id} className="p-3 bg-card border-border opacity-60">
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-card-foreground truncate">
                          {container.name.replace(/^[^_]*_/, "")}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">{container.image}</p>
                        <Badge variant="outline" className="mt-1 text-xs">
                          {container.status}
                        </Badge>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onRemoveContainer(container)}
                        className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {containers.length === 0 && (
            <div className="text-center py-8">
              <LucideContainer className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-sm text-muted-foreground">No active projects</p>
              <p className="text-xs text-muted-foreground mt-1">Install a model or start an app to get started</p>
            </div>
          )}
        </div>
      </ScrollArea>
    </aside>
  )
}
