"use client"

import type React from "react"

import { useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { useApi } from "@/lib/api-client"
import { AlertCircle, Code, Loader2, Info } from "lucide-react"

interface CustomModelDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onModelCreated: () => void
}

export function CustomModelDialog({ open, onOpenChange, onModelCreated }: CustomModelDialogProps) {
  const { get, post } = useApi()
  const [formData, setFormData] = useState({
    id: "",
    name: "",
    description: "",
    category: "custom",
    modelSize: "q4",
    dockerfile: "",
    ports: "",
    environment: "",
  })
  const [templates, setTemplates] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const loadTemplates = async () => {
    try {
      const response = await get("/api/models/templates")
      setTemplates(response.templates)
    } catch (error) {
      console.error("Failed to load templates:", error)
    }
  }

  const handleTemplateSelect = (templateType: string) => {
    if (templates[templateType]) {
      setFormData((prev) => ({ ...prev, dockerfile: templates[templateType] }))
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setLoading(true)

    try {
      const payload = {
        id: formData.id,
        name: formData.name,
        description: formData.description,
        category: formData.category,
        modelSize: formData.modelSize,
        dockerfile: formData.dockerfile,
        ports: formData.ports ? formData.ports.split(",").map((p) => p.trim()) : [],
        environment: formData.environment ? formData.environment.split("\n").filter((e) => e.trim()) : [],
      }

      await post("/api/models/custom", payload)
      onModelCreated()
      onOpenChange(false)
              setFormData({
          id: "",
          name: "",
          description: "",
          category: "custom",
          modelSize: "q4",
          dockerfile: "",
          ports: "",
          environment: "",
        })
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create custom model")
    } finally {
      setLoading(false)
    }
  }

  const handleOpenChange = (newOpen: boolean) => {
    if (newOpen && Object.keys(templates).length === 0) {
      loadTemplates()
    }
    onOpenChange(newOpen)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <TooltipProvider>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto bg-popover border-border">
        <DialogHeader>
          <DialogTitle className="text-popover-foreground flex items-center gap-2">
            <Code className="h-5 w-5" />
            Create Custom Model
          </DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Build a custom AI model container from a Dockerfile. This will create a Docker image that can be managed
            like other models.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="id">Model ID</Label>
              <Input
                id="id"
                value={formData.id}
                onChange={(e) => setFormData((prev) => ({ ...prev, id: e.target.value }))}
                placeholder="my-custom-model"
                className="bg-input border-border"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="category">Category</Label>
              <Select
                value={formData.category}
                onValueChange={(value) => setFormData((prev) => ({ ...prev, category: value }))}
              >
                <SelectTrigger className="bg-input border-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="custom">Custom</SelectItem>
                  <SelectItem value="llm">Language Model</SelectItem>
                  <SelectItem value="image">Image Generation</SelectItem>
                  <SelectItem value="audio">Audio Processing</SelectItem>
                  <SelectItem value="development">Development</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="modelSize" className="flex items-center gap-2">
                Model Size
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Info className="h-4 w-4 text-muted-foreground cursor-help" />
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>Choose quantization level for smaller, faster models</p>
                  </TooltipContent>
                </Tooltip>
              </Label>
              <Select
                value={formData.modelSize}
                onValueChange={(value) => setFormData((prev) => ({ ...prev, modelSize: value }))}
              >
                <SelectTrigger className="bg-input border-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="q2">Q2 (Smallest, Fastest)</SelectItem>
                  <SelectItem value="q3">Q3 (Small, Fast)</SelectItem>
                  <SelectItem value="q4">Q4 (Balanced)</SelectItem>
                  <SelectItem value="q5">Q5 (Better Quality)</SelectItem>
                  <SelectItem value="q6">Q6 (High Quality)</SelectItem>
                  <SelectItem value="q8">Q8 (Full Precision)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="name">Model Name</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="My Custom AI Model"
                className="bg-input border-border"
                required
              />
            </div>
          </div>



          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Input
              id="description"
              value={formData.description}
              onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="A custom AI model for specific tasks"
              className="bg-input border-border"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="ports">Ports (comma-separated)</Label>
              <Input
                id="ports"
                value={formData.ports}
                onChange={(e) => setFormData((prev) => ({ ...prev, ports: e.target.value }))}
                placeholder="8000:8000, 8001:8001"
                className="bg-input border-border"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="template">Dockerfile Template</Label>
              <Select onValueChange={handleTemplateSelect}>
                <SelectTrigger className="bg-input border-border">
                  <SelectValue placeholder="Choose a template" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="python">Python Application</SelectItem>
                  <SelectItem value="node">Node.js Application</SelectItem>
                  <SelectItem value="pytorch">PyTorch Model</SelectItem>
                  <SelectItem value="tensorflow">TensorFlow Model</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="environment">Environment Variables (one per line)</Label>
            <Textarea
              id="environment"
              value={formData.environment}
              onChange={(e) => setFormData((prev) => ({ ...prev, environment: e.target.value }))}
              placeholder="API_KEY=your-key&#10;MODEL_PATH=/app/models"
              className="bg-input border-border font-mono text-sm"
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="dockerfile">Dockerfile</Label>
            <Textarea
              id="dockerfile"
              value={formData.dockerfile}
              onChange={(e) => setFormData((prev) => ({ ...prev, dockerfile: e.target.value }))}
              placeholder="FROM python:3.11-slim&#10;WORKDIR /app&#10;..."
              className="bg-input border-border font-mono text-sm"
              rows={12}
              required
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 text-destructive text-sm">
              <AlertCircle className="h-4 w-4" />
              {error}
            </div>
          )}

          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="border-border">
              Cancel
            </Button>
            <Button type="submit" disabled={loading} className="bg-primary hover:bg-primary/90 text-primary-foreground">
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Building...
                </>
              ) : (
                "Create Model"
              )}
            </Button>
          </div>
        </form>
        </DialogContent>
      </TooltipProvider>
    </Dialog>
  )
}
