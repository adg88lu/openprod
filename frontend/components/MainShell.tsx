"use client";

import { useState } from "react";
import { useApiConnections } from "@/hooks/use-api-connections";
import { ApiConnectionsPanel } from "./api-connections-panel";

// SidebarCircular - categories + circular focus scroll for "Previous Projects"
function SidebarCircular() {
  const [focusedIndex, setFocusedIndex] = useState(0);
  const categories = [
    "Project Alpha", "Project Beta", "Project Gamma", 
    "Project Delta", "Project Epsilon", "Project Zeta"
  ];

  return (
    <div className="glass p-4 h-full">
      <div className="text-sm font-semibold text-white/80 mb-4">Previous Projects</div>
      <div className="space-y-2 max-h-[calc(100vh-200px)] overflow-auto">
        {categories.map((category, index) => (
          <div
            key={index}
            className={`flex items-center gap-2 p-2 rounded-lg cursor-pointer transition-all duration-300 ${
              index === focusedIndex 
                ? 'bg-white/20 scale-105' 
                : 'bg-white/5 hover:bg-white/10 scale-95'
            }`}
            onClick={() => setFocusedIndex(index)}
          >
            <span className={`size-2 rounded-full transition-all ${
              index === focusedIndex ? 'bg-blue-400' : 'bg-white/40'
            }`}></span>
            <span className={`text-sm transition-all ${
              index === focusedIndex ? 'text-white font-medium' : 'text-white/70'
            }`}>
              {category}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// StatsBar - compact headline stats in the top bar
function StatsBar() {
  // Lade API-Verbindungen aus zentraler Quelle
  const { connections } = useApiConnections();
  
  const stats = [
    { label: "Models", value: "12", color: "bg-blue-500" },
    { label: "Runs", value: "1.2k", color: "bg-purple-500" },
    { label: "Active", value: "3", color: "bg-orange-500" }
  ];

  return (
    <div className="space-y-3 mb-4">
      {/* API Connections Panel - Shared Component */}
      <div className="glass rounded-lg overflow-hidden">
        <ApiConnectionsPanel 
          connections={connections.map(c => ({
            id: c.id,
            name: c.name,
            type: c.type,
            status: c.status,
            latencyMs: c.latencyMs,
            lastPing: c.lastPing
          }))}
          showFilters={false}
        />
      </div>
      
      {/* Other Stats */}
      <div className="glass px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-6">
            {stats.map((stat, index) => (
              <div key={index} className="flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full ${stat.color}`}></div>
                <span className="text-sm text-white/60">{stat.label}:</span>
                <span className="text-sm font-semibold text-white">{stat.value}</span>
              </div>
            ))}
          </div>
          <div className="text-sm text-white/40">LBdanton AI Manager</div>
        </div>
      </div>
    </div>
  );
}

// WorkflowsPanel - right-side cards with status, bars, and micro-interactions
function WorkflowsPanel() {
  const workflows = [
    { name: "Data Pipeline", status: "running", progress: 75, color: "bg-blue-500" },
    { name: "Model Training", status: "completed", progress: 100, color: "bg-emerald-500" },
    { name: "API Gateway", status: "pending", progress: 0, color: "bg-orange-500" },
    { name: "Web Scraper", status: "error", progress: 45, color: "bg-red-500" }
  ];

  return (
    <div className="glass p-4 h-full">
      <div className="text-sm font-semibold text-white/80 mb-4">Workflows</div>
      <div className="space-y-3">
        {workflows.map((workflow, index) => (
          <div key={index} className="glass p-3 hover:bg-white/10 transition-colors">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-white">{workflow.name}</span>
              <span className={`text-xs px-2 py-1 rounded-full ${
                workflow.status === 'running' ? 'bg-blue-500/20 text-blue-300' :
                workflow.status === 'completed' ? 'bg-emerald-500/20 text-emerald-300' :
                workflow.status === 'pending' ? 'bg-orange-500/20 text-orange-300' :
                'bg-red-500/20 text-red-300'
              }`}>
                {workflow.status}
              </span>
            </div>
            <div className="w-full bg-white/10 rounded-full h-1.5">
              <div 
                className={`h-1.5 rounded-full ${workflow.color} transition-all duration-500`}
                style={{ width: `${workflow.progress}%` }}
              ></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// AgentGraph - center glossy logo + radial connections
function AgentGraph() {
  return (
    <div className="flex flex-col items-center justify-center h-full">
      {/* Glossy LBdanton Logo */}
      <div className="text-center mb-8">
        <div className="text-6xl md:text-8xl font-black tracking-tight drop-shadow-lg" style={{ letterSpacing: '1px' }}>
          <span className="text-blue-400">LB</span>danton
        </div>
        <div className="mt-2 text-white/60 text-lg">AI Zugriff</div>
      </div>

      {/* Radial Connections SVG */}
      <div className="relative w-64 h-64">
        <svg className="w-full h-full" viewBox="0 0 256 256">
          {/* Center node */}
          <circle cx="128" cy="128" r="20" fill="url(#centerGradient)" stroke="rgba(59, 130, 246, 0.5)" strokeWidth="2"/>
          
          {/* Connection lines */}
          <line x1="128" y1="128" x2="50" y2="50" stroke="rgba(59, 130, 246, 0.3)" strokeWidth="1"/>
          <line x1="128" y1="128" x2="206" y2="50" stroke="rgba(59, 130, 246, 0.3)" strokeWidth="1"/>
          <line x1="128" y1="128" x2="206" y2="206" stroke="rgba(59, 130, 246, 0.3)" strokeWidth="1"/>
          <line x1="128" y1="128" x2="50" y2="206" stroke="rgba(59, 130, 246, 0.3)" strokeWidth="1"/>
          
          {/* Peripheral nodes */}
          <circle cx="50" cy="50" r="8" fill="rgba(16, 185, 129, 0.8)" className="animate-pulse"/>
          <circle cx="206" cy="50" r="8" fill="rgba(139, 92, 246, 0.8)" className="animate-pulse"/>
          <circle cx="206" cy="206" r="8" fill="rgba(245, 158, 11, 0.8)" className="animate-pulse"/>
          <circle cx="50" cy="206" r="8" fill="rgba(239, 68, 68, 0.8)" className="animate-pulse"/>
          
          {/* Gradient definitions */}
          <defs>
            <radialGradient id="centerGradient">
              <stop offset="0%" stopColor="rgba(59, 130, 246, 0.9)"/>
              <stop offset="100%" stopColor="rgba(59, 130, 246, 0.3)"/>
            </radialGradient>
          </defs>
        </svg>
      </div>
    </div>
  );
}

// ChatDock - bottom GPT-like input with model selector + send button
function ChatDock() {
  const [selectedModel, setSelectedModel] = useState("local");
  const [input, setInput] = useState("");

  return (
    <div className="glass p-4 mt-4">
      <div className="flex items-center gap-3">
        {/* Model Selector */}
        <select 
          value={selectedModel}
          onChange={(e) => setSelectedModel(e.target.value)}
          className="bg-white/10 border border-white/20 rounded-lg px-3 py-2 text-sm text-white outline-none focus:ring-2 focus:ring-blue-500/40"
        >
          <option value="local">Local Agent</option>
          <option value="gpt-4">GPT-4</option>
          <option value="claude">Claude</option>
          <option value="gemini">Gemini</option>
        </select>

        {/* Input Field */}
        <div className="flex-1">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Enter command..."
            className="w-full bg-white/10 border border-white/20 rounded-lg px-4 py-2 text-white placeholder-white/40 outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>

        {/* Send Button */}
        <button className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg transition-colors">
          ➜
        </button>
      </div>
    </div>
  );
}

// Main Shell Component
export default function MainShell() {
  return (
    <div className="min-h-screen p-4">
      {/* Top Stats Bar */}
      <StatsBar />
      
      {/* Main Content Grid */}
      <div className="grid grid-cols-1 md:grid-cols-[20rem_1fr_18rem] gap-4 min-h-[calc(100vh-200px)]">
        {/* Left: Circular Sidebar */}
        <aside>
          <SidebarCircular />
        </aside>

        {/* Center: Agent Graph */}
        <main>
          <AgentGraph />
        </main>

        {/* Right: Workflows Panel */}
        <aside>
          <WorkflowsPanel />
        </aside>
      </div>

      {/* Bottom: Chat Dock */}
      <ChatDock />
    </div>
  );
}
