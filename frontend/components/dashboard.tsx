"use client";

import React, { useState } from "react";
import { Terminal } from "./terminal";
import { useApiConnections } from "@/hooks/use-api-connections";
import { ApiConnectionsPanel } from "./api-connections-panel";

const projects = [
  "Project", "Eenocator", "Seme", "Mathcice", "Srotiation",
  "Lodor Actios", "Cojatt", "Lopentation", "Loords", "LB",
];

const items = [
  "Data Pipeline", "Model Training", "API Gateway", "Web Scraper", "Analytics Engine"
];

export default function Dashboard() {
  const [inputValue, setInputValue] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [showTerminal, setShowTerminal] = useState(false);
  const [hoveredProject, setHoveredProject] = useState<string | null>(null);
  const [expandedItem, setExpandedItem] = useState<string | null>("Data Pipeline");
  
  // Lade API-Verbindungen aus zentraler Quelle
  const { connections } = useApiConnections();
  const apiConnectionsCount = connections.filter(c => c.status === "ok").length;

  return (
    <main className="p-4 md:p-6 lg:p-8 min-h-screen pt-20">
      <div className="max-w-7xl mx-auto">
        {/* Responsive Grid Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-[20rem_1fr_24rem] gap-4 md:gap-6 lg:gap-8 h-[90vh]">
          
          {/* Left Sidebar - Previous Projects */}
          <aside className="glass w-full lg:w-80 p-4 md:p-6 h-[90vh] overflow-hidden transition-all duration-300 hover:shadow-glass/50 order-1 lg:order-1">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-2 h-2 bg-gradient-to-r from-blue-400 to-cyan-400 rounded-full animate-pulse"></div>
              <h3 className="text-lg md:text-xl font-bold text-white/90 tracking-wide">Previous Projects</h3>
            </div>
            
            <div className="group hover:overflow-y-auto overflow-hidden pr-3 h-[calc(90vh-120px)] space-y-2">
              {projects.map((p, i) => (
                <div
                  key={p}
                  className={`flex items-center gap-3 px-3 md:px-4 py-3 rounded-xl
                             transition-all duration-300 cursor-pointer
                             ${hoveredProject === p 
                               ? 'bg-white/20 shadow-lg scale-105' 
                               : 'bg-white/5 hover:bg-white/10 hover:scale-105'
                             }`}
                  style={{ 
                    transform: `scale(${0.95 + (i === 4 ? 0.08 : 0)})`,
                    transitionDelay: `${i * 100}ms`
                  }}
                  onMouseEnter={() => setHoveredProject(p)}
                  onMouseLeave={() => setHoveredProject(null)}
                >
                  <div className={`w-3 h-3 rounded-full transition-all duration-300 ${
                    hoveredProject === p ? 'bg-gradient-to-r from-blue-400 to-cyan-400 scale-125' : 'bg-white/50'
                  }`} />
                  <span className="text-sm font-medium text-white/90 transition-colors duration-300">
                    {p}
                  </span>
                  {hoveredProject === p && (
                    <div className="ml-auto opacity-60">
                      <span className="text-xs text-white/60 animate-pulse">→</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </aside>

          {/* Center Section - Main Content */}
          <section className="relative flex flex-col items-center justify-center order-2 lg:order-2 min-h-[90vh] pt-10">
            <div className="glass w-full max-w-[720px] h-[300px] md:h-[420px] flex items-center justify-center mb-6 md:mb-8 rounded-2xl transition-all duration-500 hover:shadow-glass/50 hover:scale-[1.02] relative z-20">
              <div className="flex flex-col items-center gap-4 md:gap-6">
                <div className="text-4xl md:text-6xl lg:text-8xl font-black tracking-widest">
                  <span className="text-white/90 drop-shadow-lg">L</span>
                  <span className="text-white/90 drop-shadow-lg">B</span>
                </div>
                <div className="text-xl md:text-2xl lg:text-3xl font-bold text-white/90 tracking-wide">LBdanton</div>
                <div className="text-xs md:text-sm text-white/60 text-center max-w-xs">
                  AI Management & Workflow Platform
                </div>
              </div>
            </div>

            <div className={`w-full max-w-[600px] glass flex items-center px-4 md:px-6 py-3 md:py-4 gap-3 md:gap-4 rounded-2xl transition-all duration-300 relative z-20 ${
              isFocused ? 'shadow-glass/50 scale-105' : 'hover:shadow-glass/30 hover:scale-105'
            }`}>
              <input
                placeholder="Enter LOCAL AGENT command..."
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                className="bg-transparent outline-none flex-1 text-white/90 placeholder-white/50 text-base md:text-lg font-medium"
              />
              <button className="rounded-full w-10 h-10 md:w-12 md:h-12 glass hover:bg-white/10 transition-all duration-300 flex items-center justify-center hover:scale-105">
                <span className="text-white/80 text-base md:text-lg">➤</span>
              </button>
            </div>

            {/* Terminal Toggle Button */}
            <button 
              onClick={() => setShowTerminal(!showTerminal)}
              className="mt-4 md:mt-6 glass px-4 md:px-6 py-2 md:py-3 text-sm font-semibold hover:bg-white/10 transition-all duration-300 rounded-xl hover:scale-105"
            >
              {showTerminal ? 'Hide Terminal' : 'Open Terminal'}
            </button>

            {/* Terminal Panel */}
            {showTerminal && (
              <div className="mt-4 md:mt-6 w-full max-w-4xl">
                <Terminal onClose={() => setShowTerminal(false)} />
              </div>
            )}
          </section>

          {/* Right Sidebar - Workflows */}
          <aside className="glass w-full lg:w-80 p-4 md:p-6 h-[90vh] flex flex-col transition-all duration-300 hover:shadow-glass/50 order-3 lg:order-3 min-h-[90vh]">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg md:text-xl font-bold text-white/90 tracking-wide">Workflows</h3>
              <div className="flex gap-2 md:gap-4">
                {/* API Connections Panel - Shared Component */}
                <div className="glass rounded-xl transition-all duration-300 hover:scale-105 hover:shadow-glass/50 overflow-hidden">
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
                <div className="glass px-3 md:px-5 py-2 md:py-3 rounded-xl transition-all duration-300 hover:scale-105 hover:shadow-glass/50">
                  <div className="text-xs text-white/60 font-medium mb-1">Model Management</div>
                  <div className="text-base md:text-lg font-bold text-white/90">58</div>
                  <div className="w-full h-1 bg-white/10 rounded-full mt-2 overflow-hidden">
                    <div className="h-1 bg-gradient-to-r from-blue-400 to-cyan-400 rounded-full animate-pulse" style={{width: '85%'}}></div>
                  </div>
                </div>
              </div>
            </div>

            <div className="glass p-3 md:p-4 mb-4 md:mb-6 rounded-xl">
              <div className="text-xs text-white/60 font-medium mb-2 md:mb-3">Running Overview</div>
              <div className="w-full h-20 md:h-28 bg-gradient-to-br from-white/10 to-white/5 rounded-xl border border-white/10"></div>
            </div>

            <div className="space-y-2 md:space-y-3 overflow-auto flex-1">
              {items.map((name, index) => (
                <details 
                  key={name} 
                  className="group open:glass rounded-xl transition-all duration-300"
                  open={expandedItem === name}
                  onToggle={(e) => setExpandedItem(e.currentTarget.open ? name : null)}
                  style={{ animationDelay: `${index * 200}ms` }}
                >
                  <summary className="list-none cursor-pointer glass px-3 md:px-4 py-2 md:py-3 rounded-xl hover:bg-white/10 transition-all duration-300 hover:scale-105">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-white/90">{name}</span>
                      <span className={`text-white/60 transition-transform duration-300 ${expandedItem === name ? 'rotate-180' : ''}`}>
                        ▾
                      </span>
                    </div>
                  </summary>
                  <div className="px-3 md:px-4 pb-3 md:pb-4 pt-2 md:pt-3 text-sm text-white/80 space-y-2">
                    <div className="flex items-center gap-2 text-xs text-white/60">
                      <span>Status:</span>
                      <span className="px-2 py-1 bg-green-500/20 text-green-400 rounded-full text-xs">Active</span>
                    </div>
                    <div className="text-xs text-white/60">Controls, logs & actions available</div>
                  </div>
                </details>
              ))}
            </div>

            <button className="mt-4 md:mt-6 glass px-4 md:px-6 py-3 md:py-4 text-sm font-semibold hover:bg-white/10 transition-all duration-300 rounded-xl hover:scale-105">
              Submit Software Solution Requests
            </button>
          </aside>
        </div>
      </div>
    </main>
  );
}
