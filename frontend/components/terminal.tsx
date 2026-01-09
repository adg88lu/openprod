"use client"

import type React from "react"
import dynamic from "next/dynamic"
import { useEffect, useRef, useState } from "react"
import { io, type Socket } from "socket.io-client"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { X, Send, RotateCcw } from "lucide-react"

// Dynamically import xterm to avoid SSR issues
const XTerm = dynamic(() => import("@xterm/xterm").then(mod => ({ default: mod.Terminal })), { ssr: false })
const FitAddon = dynamic(() => import("@xterm/addon-fit").then(mod => ({ default: mod.FitAddon })), { ssr: false })

interface TerminalProps {
  onClose: () => void
}

export function Terminal({ onClose }: TerminalProps) {
  const terminalRef = useRef<HTMLDivElement>(null)
  const xtermRef = useRef<XTerm | null>(null)
  const fitAddonRef = useRef<FitAddon | null>(null)
  const socketRef = useRef<Socket | null>(null)
  const [command, setCommand] = useState("")
  const [isConnected, setIsConnected] = useState(false)
  const [isExecuting, setIsExecuting] = useState(false)

  useEffect(() => {
    if (!terminalRef.current) return

    // Initialize xterm.js with dynamic imports
    const initTerminal = async () => {
      try {
        const { Terminal } = await import("@xterm/xterm")
        const { FitAddon } = await import("@xterm/addon-fit")
        
        const terminal = new Terminal({
      theme: {
        background: "#1f2937",
        foreground: "#f9fafb",
        cursor: "#8b5cf6",
        selection: "#374151",
        black: "#1f2937",
        red: "#ef4444",
        green: "#10b981",
        yellow: "#f59e0b",
        blue: "#3b82f6",
        magenta: "#8b5cf6",
        cyan: "#06b6d4",
        white: "#f9fafb",
        brightBlack: "#374151",
        brightRed: "#f87171",
        brightGreen: "#34d399",
        brightYellow: "#fbbf24",
        brightBlue: "#60a5fa",
        brightMagenta: "#a78bfa",
        brightCyan: "#22d3ee",
        brightWhite: "#ffffff",
      },
      fontFamily: "var(--font-geist-mono), 'Courier New', monospace",
      fontSize: 14,
      lineHeight: 1.2,
      cursorBlink: true,
      cursorStyle: "block",
      scrollback: 1000,
    })

    const fitAddon = new FitAddon()
    terminal.loadAddon(fitAddon)
    terminal.open(terminalRef.current)
    fitAddon.fit()

        xtermRef.current = terminal
        fitAddonRef.current = fitAddon

        // Initialize WebSocket connection
        const token = localStorage.getItem("auth_token")
    const socket = io(process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:5000", {
      auth: {
        token,
      },
      transports: ["websocket"],
    })

    socketRef.current = socket

    socket.on("connect", () => {
      setIsConnected(true)
      terminal.writeln("\x1b[32m✓ Connected to AI Manager Terminal\x1b[0m")
      terminal.writeln("\x1b[36mType commands to execute in the runner container\x1b[0m")
      terminal.writeln("")
    })

    socket.on("disconnect", () => {
      setIsConnected(false)
      terminal.writeln("\x1b[31m✗ Disconnected from terminal\x1b[0m")
    })

    socket.on("term_out", (data) => {
      if (data.output) {
        terminal.write(data.output)
      }
      if (data.error) {
        terminal.writeln(`\x1b[31mError: ${data.error}\x1b[0m`)
      }
      setIsExecuting(false)
    })

    socket.on("connect_error", (error) => {
      terminal.writeln(`\x1b[31mConnection error: ${error.message}\x1b[0m`)
      setIsConnected(false)
    })

            // Handle window resize
        const handleResize = () => {
          fitAddon.fit()
        }
        window.addEventListener("resize", handleResize)

        return () => {
          window.removeEventListener("resize", handleResize)
          socket.disconnect()
          terminal.dispose()
        }
      } catch (error) {
        console.error("Failed to initialize terminal:", error)
      }
    }

    initTerminal()
  }, [])

  const executeCommand = () => {
    if (!command.trim() || !socketRef.current || !xtermRef.current || isExecuting) return

    const terminal = xtermRef.current
    const socket = socketRef.current

    // Display the command being executed
    terminal.writeln(`\x1b[36m$ ${command}\x1b[0m`)

    setIsExecuting(true)
    socket.emit("term_exec", { command })
    setCommand("")
  }

  const clearTerminal = () => {
    if (xtermRef.current) {
      xtermRef.current.clear()
      xtermRef.current.writeln("\x1b[32m✓ Terminal cleared\x1b[0m")
    }
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      executeCommand()
    }
  }

  return (
    <Card className="bg-card border-border h-96 flex flex-col">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg text-card-foreground flex items-center gap-2">
            Terminal
            <div className={`w-2 h-2 rounded-full ${isConnected ? "bg-green-500" : "bg-red-500"}`} />
          </CardTitle>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={clearTerminal} className="h-8 w-8 p-0">
              <RotateCcw className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={onClose} className="h-8 w-8 p-0">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col gap-4 p-4">
        {/* Terminal Display */}
        <div
          ref={terminalRef}
          className="flex-1 bg-gray-900 rounded border border-border overflow-hidden"
          style={{ minHeight: "200px" }}
        />

        {/* Command Input */}
        <div className="flex gap-2">
          <Input
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Enter command..."
            className="bg-input border-border font-mono text-sm"
            disabled={!isConnected || isExecuting}
          />
          <Button
            onClick={executeCommand}
            disabled={!command.trim() || !isConnected || isExecuting}
            size="sm"
            className="bg-primary hover:bg-primary/90 text-primary-foreground"
          >
            {isExecuting ? (
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary-foreground" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>

        {/* Status */}
        <div className="text-xs text-muted-foreground">
          Status: {isConnected ? "Connected" : "Disconnected"}
          {isExecuting && " • Executing command..."}
        </div>
      </CardContent>
    </Card>
  )
}
