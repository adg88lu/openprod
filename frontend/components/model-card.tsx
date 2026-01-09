"use client"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Download, CheckCircle, Trash2, ExternalLink } from "lucide-react"

interface Model {
  id: string
  name: string
  description: string
  image: string
  category: string
  modelSize?: string
  ports?: string[]
  dockerfile?: string // For custom models
}

interface ModelCardProps {
  model: Model
  onInstall: () => void
  onDelete?: () => void
  isRunning: boolean
}

export function ModelCard({ model, onInstall, onDelete, isRunning }: ModelCardProps) {
  const getCategoryColor = (category: string) => {
    switch (category) {
      case "llm":
        return "bg-blue-500/10 text-blue-500 border-blue-500/20"
      case "image":
        return "bg-purple-500/10 text-purple-500 border-purple-500/20"
      case "audio":
        return "bg-green-500/10 text-green-500 border-green-500/20"
      case "development":
        return "bg-orange-500/10 text-orange-500 border-orange-500/20"
      case "custom":
        return "bg-pink-500/10 text-pink-500 border-pink-500/20"
      default:
        return "bg-gray-500/10 text-gray-500 border-gray-500/20"
    }
  }

  const getModelUrl = (model: Model) => {
    if (!model.ports || model.ports.length === 0) return null
    const firstPort = model.ports[0].split(":")[0]
    return `http://localhost:${firstPort}`
  }

  return (
    <Card className="bg-card border-border hover:border-primary/50 transition-colors">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <CardTitle className="text-lg text-card-foreground">{model.name}</CardTitle>
              {model.dockerfile && (
                <Badge variant="outline" className="text-xs">
                  Custom
                </Badge>
              )}
            </div>
            <CardDescription className="text-sm text-muted-foreground">{model.description}</CardDescription>
          </div>
          <Badge className={getCategoryColor(model.category)}>{model.category.toUpperCase()}</Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <div className="text-xs text-muted-foreground">
            <span className="font-medium">Image:</span> {model.image}
          </div>

          {model.modelSize && (
            <div className="text-xs text-muted-foreground">
              <span className="font-medium">Size:</span> {model.modelSize.toUpperCase()}
            </div>
          )}

          {model.ports && (
            <div className="text-xs text-muted-foreground">
              <span className="font-medium">Ports:</span> {model.ports.join(", ")}
            </div>
          )}

          <div className="flex items-center gap-2 flex-wrap">
            {isRunning ? (
              <>
                <div className="flex items-center gap-2 text-green-500">
                  <CheckCircle className="h-4 w-4" />
                  <span className="text-sm font-medium">Running</span>
                </div>
                {getModelUrl(model) && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => window.open(getModelUrl(model)!, "_blank")}
                    className="border-border"
                  >
                    <ExternalLink className="h-4 w-4 mr-2" />
                    Open
                  </Button>
                )}
              </>
            ) : (
              <Button onClick={onInstall} className="bg-primary hover:bg-primary/90 text-primary-foreground" size="sm">
                <Download className="h-4 w-4 mr-2" />
                Install & Start
              </Button>
            )}

            {onDelete && (
              <Button
                variant="outline"
                size="sm"
                onClick={onDelete}
                className="border-destructive text-destructive hover:bg-destructive hover:text-destructive-foreground bg-transparent"
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Delete
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
