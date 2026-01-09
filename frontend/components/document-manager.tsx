"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { useApi } from "@/lib/api-client"
import { Folder, File, FolderOpen, Settings } from "lucide-react"

interface DocumentFile {
  name: string
  path: string
  is_directory: boolean
  size?: number
  modified: number
}

interface DocumentManagerProps {
  onClose: () => void
}

export function DocumentManager({ onClose }: DocumentManagerProps) {
  const { get, post } = useApi()
  const [allowedPaths, setAllowedPaths] = useState<string[]>([])
  const [currentPath, setCurrentPath] = useState<string | null>(null)
  const [contents, setContents] = useState<DocumentFile[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedPath, setSelectedPath] = useState("")

  useEffect(() => {
    loadDocumentPaths()
  }, [])

  const loadDocumentPaths = async () => {
    try {
      const response = await get("/api/documents/paths")
      setAllowedPaths(response.allowed_paths || [])
      setCurrentPath(response.current_path)

      if (response.current_path) {
        await loadDirectoryContents(response.current_path)
      }
    } catch (error) {
      console.error("Failed to load document paths:", error)
    } finally {
      setLoading(false)
    }
  }

  const loadDirectoryContents = async (path?: string) => {
    try {
      const response = await get(`/api/documents/list${path ? `?path=${encodeURIComponent(path)}` : ""}`)
      setContents(response.contents || [])
    } catch (error) {
      console.error("Failed to load directory contents:", error)
      setContents([])
    }
  }

  const handleSetPath = async () => {
    if (!selectedPath) return

    try {
      await post("/api/documents/set-path", { path: selectedPath })
      setCurrentPath(selectedPath)
      await loadDirectoryContents(selectedPath)
    } catch (error) {
      console.error("Failed to set document path:", error)
    }
  }

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return ""
    const sizes = ["B", "KB", "MB", "GB"]
    const i = Math.floor(Math.log(bytes) / Math.log(1024))
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`
  }

  const formatDate = (timestamp: number) => {
    return new Date(timestamp * 1000).toLocaleDateString()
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
              <Settings className="h-5 w-5" />
              Document Manager
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              Select a folder to mount read-only in AI containers
            </CardDescription>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            ×
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Path Selection */}
        <div className="space-y-2">
          <label className="text-sm font-medium text-card-foreground">Select Document Path</label>
          <div className="flex gap-2">
            <Select value={selectedPath} onValueChange={setSelectedPath}>
              <SelectTrigger className="bg-input border-border">
                <SelectValue placeholder="Choose from allowed paths" />
              </SelectTrigger>
              <SelectContent>
                {allowedPaths.map((path) => (
                  <SelectItem key={path} value={path}>
                    {path}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={handleSetPath} disabled={!selectedPath} size="sm">
              Set Path
            </Button>
          </div>
        </div>

        {/* Current Path Status */}
        {currentPath && (
          <div className="p-3 bg-muted rounded border border-border">
            <div className="flex items-center gap-2 text-sm">
              <FolderOpen className="h-4 w-4 text-primary" />
              <span className="font-medium">Current Path:</span>
              <code className="text-xs bg-background px-2 py-1 rounded">{currentPath}</code>
              <Badge variant="secondary" className="text-xs">
                Read-Only
              </Badge>
            </div>
          </div>
        )}

        {/* Directory Contents */}
        {contents.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-medium text-card-foreground">Directory Contents</h4>
            <div className="max-h-64 overflow-y-auto border border-border rounded">
              {contents.map((item, index) => (
                <div
                  key={index}
                  className="flex items-center gap-3 p-2 hover:bg-muted/50 border-b border-border last:border-b-0"
                >
                  {item.is_directory ? (
                    <Folder className="h-4 w-4 text-blue-500" />
                  ) : (
                    <File className="h-4 w-4 text-gray-500" />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-card-foreground truncate">{item.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {!item.is_directory && item.size && formatFileSize(item.size)} • {formatDate(item.modified)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Help Text */}
        <div className="text-xs text-muted-foreground p-3 bg-muted/50 rounded border border-border">
          <p>
            Selected documents will be mounted read-only at <code>/user_docs</code> in AI model containers and{" "}
            <code>/host_docs</code> in workflow apps like n8n and Jupyter.
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
