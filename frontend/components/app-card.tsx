"use client"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ExternalLink, Play, CheckCircle } from "lucide-react"

interface App {
  id: string
  name: string
  description: string
  url: string
}

interface AppCardProps {
  app: App
  onStart: () => void
  isRunning: boolean
}

export function AppCard({ app, onStart, isRunning }: AppCardProps) {
  return (
    <Card className="bg-card border-border hover:border-primary/50 transition-colors">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg text-card-foreground">{app.name}</CardTitle>
        <CardDescription className="text-sm text-muted-foreground">{app.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <div className="text-xs text-muted-foreground">
            <span className="font-medium">URL:</span> {app.url}
          </div>

          <div className="flex items-center gap-2">
            {isRunning ? (
              <>
                <div className="flex items-center gap-2 text-green-500">
                  <CheckCircle className="h-4 w-4" />
                  <span className="text-sm font-medium">Running</span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => window.open(app.url, "_blank")}
                  className="border-border"
                >
                  <ExternalLink className="h-4 w-4 mr-2" />
                  Open
                </Button>
              </>
            ) : (
              <Button onClick={onStart} className="bg-primary hover:bg-primary/90 text-primary-foreground" size="sm">
                <Play className="h-4 w-4 mr-2" />
                Start Service
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
