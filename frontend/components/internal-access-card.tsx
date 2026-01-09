"use client"

import { useState, useEffect, useRef } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Brain, Send, Loader2, Minimize2, Maximize2, X, FileCode, Settings, RefreshCw } from "lucide-react"

interface Message {
  role: "user" | "assistant"
  content: string
}

interface RunningModel {
  filename: string;
  port: number;
  status: string;
}

export function InternalAccessCard({ onClose }: { onClose?: () => void }) {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [isMinimized, setIsMinimized] = useState(false)
  const [isVisible, setIsVisible] = useState(true)
  const [showSettings, setShowSettings] = useState(false)
  const [runningModels, setRunningModels] = useState<RunningModel[]>([])
  const [selectedModel, setSelectedModel] = useState<string>("meta-model")
  
  // Refs
  const cardRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  
  // Draggable state
  const [position, setPosition] = useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const dragInfoRef = useRef({ offsetX: 0, offsetY: 0 })

  // Initialize position and load running models
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setPosition({ x: window.innerWidth - 420, y: 100 })
    }
    fetchRunningModels()
  }, [])

  const fetchRunningModels = async () => {
    try {
      const response = await fetch('http://localhost:5001/api/gguf-models/scan')
      if (response.ok) {
        const data = await response.json()
        const running = data.models.filter((m: any) => m.status === 'running')
        setRunningModels(running)
      }
    } catch (error) {
      console.error("Failed to fetch running models:", error)
    }
  }

  const sendMessage = async () => {
    if (!input.trim() || loading) return

    const userMessage: Message = { role: "user", content: input }
    setMessages(prev => [...prev, userMessage])
    setInput("")
    setLoading(true)

    try {
      // Use the selected model port if it's not the default meta-model
      let targetUrl = 'http://localhost:5001/api/code-agent/chat'
      
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [...messages, userMessage],
          max_tokens: 2048,
          temperature: 0.7,
          // Optional: send target model if needed by backend
          model_id: selectedModel
        })
      })

      if (response.ok) {
        const data = await response.json()
        const content = data.choices[0]?.message?.content || "No response"
        const assistantMessage: Message = {
          role: "assistant",
          content: content
        }
        setMessages(prev => [...prev, assistantMessage])
      } else {
        throw new Error('Failed to get response')
      }
    } catch (error) {
      setMessages(prev => [...prev, {
        role: "assistant",
        content: `Error: ${error instanceof Error ? error.message : 'Failed to communicate'}`
      }])
    } finally {
      setLoading(false)
    }
  }

  const writeCode = async (filename: string, content: string) => {
    try {
      const response = await fetch('http://localhost:5001/api/code-agent/write-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename, content })
      })
      const result = await response.json()
      if (result.success) {
        alert(`File ${filename} written successfully!`)
      } else {
        alert(`Failed to write file: ${result.error}`)
      }
    } catch (error) {
      alert(`Error writing file: ${error}`)
    }
  }

  const handleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('.drag-handle')) {
      e.preventDefault()
      setIsDragging(true)
      dragInfoRef.current = {
        offsetX: e.clientX - position.x,
        offsetY: e.clientY - position.y
      }
    }
  }

  // Dragging effect
  useEffect(() => {
    if (!isDragging) return

    const handleMouseMove = (e: MouseEvent) => {
      setPosition({
        x: e.clientX - dragInfoRef.current.offsetX,
        y: e.clientY - dragInfoRef.current.offsetY
      })
    }

    const handleMouseUp = () => {
      setIsDragging(false)
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)

    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }
  }, [isDragging])

  if (!isVisible) return null

  return (
    <div
      ref={cardRef}
      style={{
        position: 'fixed',
        left: `${position.x}px`,
        top: `${position.y}px`,
        zIndex: 1000,
        width: isMinimized ? '220px' : '420px',
        transition: isDragging ? 'none' : 'all 0.5s cubic-bezier(0.16, 1, 0.3, 1)'
      }}
      className="purple-glow"
    >
      <div className="glass-card border-purple-500/30 flex flex-col h-full">
        <CardHeader 
          className="drag-handle cursor-move p-4 border-b border-white/5 bg-white/[0.02]"
          onMouseDown={handleMouseDown}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-purple-500/20 rounded-2xl">
                <Brain className="h-5 w-5 text-purple-300" />
              </div>
              {!isMinimized && (
                <div className="flex flex-col">
                  <span className="text-sm font-semibold text-white/90">Internal Access</span>
                  <span className="text-[10px] text-white/40 uppercase tracking-widest font-medium">System Orchestrator</span>
                </div>
              )}
            </div>
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-white/40 hover:text-white hover:bg-white/5 rounded-xl transition-all"
                onClick={(e) => {
                  e.stopPropagation()
                  setShowSettings(!showSettings)
                  if (!showSettings) fetchRunningModels()
                }}
              >
                <Settings className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-white/40 hover:text-white hover:bg-white/5 rounded-xl transition-all"
                onClick={(e) => {
                  e.stopPropagation()
                  setIsMinimized(!isMinimized)
                }}
              >
                {isMinimized ? <Maximize2 className="h-4 w-4" /> : <Minimize2 className="h-4 w-4" />}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-white/40 hover:text-red-400 hover:bg-red-500/10 rounded-xl transition-all"
                onClick={(e) => {
                  e.stopPropagation()
                  setIsVisible(false)
                  if (onClose) onClose()
                }}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        
        {!isMinimized && (
          <CardContent className="flex-1 flex flex-col p-4 overflow-hidden space-y-4">
            {/* Settings / Model Swap */}
            {showSettings && (
              <div className="p-4 bg-black/40 border border-white/5 rounded-[1.5rem] space-y-3 animate-in fade-in slide-in-from-top-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-purple-300 uppercase tracking-[0.2em]">Swap Agent Brain</span>
                  <Button variant="ghost" size="icon" className="h-6 w-6 text-white/40 hover:text-white" onClick={fetchRunningModels}>
                    <RefreshCw className="h-3 w-3" />
                  </Button>
                </div>
                <select 
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-purple-500/50 transition-all"
                >
                  <option value="meta-model" className="bg-[#050505]">Default (Meta-Model:8082)</option>
                  {runningModels.map(m => (
                    <option key={m.filename} value={m.filename} className="bg-[#050505]">
                      {m.filename.replace('.gguf', '')} (Port {m.port})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Messages */}
            <div className="flex-1 h-[300px] overflow-y-auto no-scrollbar space-y-4 pr-1">
              {messages.length === 0 && (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4">
                  <div className="w-16 h-16 bg-purple-500/10 rounded-[2rem] flex items-center justify-center border border-purple-500/20">
                    <Brain className="h-8 w-8 text-purple-300" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-white/80 tracking-tight">How can I assist your fleet?</p>
                    <p className="text-[11px] text-white/30 px-4 leading-relaxed font-light">I can manage containers, write code, and optimize your local AI workflows.</p>
                  </div>
                </div>
              )}
              {messages.map((m, i) => (
                <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] px-4 py-2.5 rounded-[1.5rem] text-sm ${
                    m.role === 'user' 
                      ? 'bg-purple-600 text-white shadow-lg shadow-purple-900/20' 
                      : 'bg-white/[0.03] text-white/90 border border-white/5 backdrop-blur-md'
                  }`}>
                    <p className="leading-relaxed font-light">{m.content}</p>
                    
                    {/* Code Save Button */}
                    {m.role === 'assistant' && m.content.includes('```') && (
                       <Button 
                         variant="ghost" 
                         size="sm" 
                         className="mt-3 w-full bg-white/5 hover:bg-white/10 text-[10px] uppercase tracking-widest gap-2 rounded-xl h-8 border border-white/5"
                         onClick={() => {
                           const matches = m.content.match(/```(?:\w+)?\n([\s\S]*?)```/)
                           if (matches && matches[1]) {
                             const filename = prompt("Enter filename to save:", "code.txt") || "code.txt"
                             writeCode(filename, matches[1])
                           }
                         }}
                       >
                         <FileCode className="h-3.5 w-3.5 text-purple-300" /> Save to Workspace
                       </Button>
                    )}
                  </div>
                </div>
              ))}
              {loading && (
                <div className="flex justify-start">
                  <div className="bg-white/5 px-4 py-2 rounded-[1.5rem] border border-white/5">
                    <Loader2 className="h-4 w-4 animate-spin text-purple-400" />
                  </div>
                </div>
              )}
              <div ref={scrollRef} />
            </div>

            {/* Input Area */}
            <div className="flex gap-2 pt-2">
              <div className="flex-1 relative group">
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      sendMessage()
                    }
                  }}
                  placeholder="Ask system..."
                  className="w-full bg-white/5 border border-white/10 rounded-[1.5rem] pl-4 pr-4 py-3 text-sm text-white placeholder:text-white/20 outline-none focus:border-purple-500/50 focus:bg-white/[0.08] transition-all font-light"
                />
              </div>
              <Button 
                onClick={sendMessage} 
                disabled={loading || !input.trim()}
                className="h-11 w-11 rounded-2xl bg-purple-600 hover:bg-purple-500 text-white shadow-lg shadow-purple-900/20 transition-all active:scale-95 flex-shrink-0"
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        )}
      </div>
    </div>
  )
}

