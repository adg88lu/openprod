"use client";

import { useState } from "react";
import { Terminal } from "./terminal";
import "./dashboard-custom.css";
import { useApiConnections } from "@/hooks/use-api-connections";
import { ApiConnectionsPanel } from "./api-connections-panel";

const projects = [
  "Project", "Eenocator", "Seme", "Mathcice", "Srotiation",
  "Lodor Actios", "Cojatt", "Lopentation", "Loords", "LB",
];

const workflowItems = [
  "Data Pipeline", "Model Training", "API Gateway", "Web Scraper", "Analytics Engine"
];

export default function DashboardPure() {
  const [inputValue, setInputValue] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [showTerminal, setShowTerminal] = useState(false);
  const [hoveredProject, setHoveredProject] = useState<string | null>(null);
  const [expandedWorkflow, setExpandedWorkflow] = useState<string | null>("Data Pipeline");
  
  // Lade API-Verbindungen aus zentraler Quelle
  const { connections } = useApiConnections();
  const apiConnectionsCount = connections.filter(c => c.status === "ok").length;

  return (
    <div className="dashboard-container">
      {/* Background Effects */}
      <div className="dashboard-background">
        <div className="bg-effect-1"></div>
        <div className="bg-effect-2"></div>
      </div>

      <div className="dashboard-wrapper">
        <div className="dashboard-grid">
          
          {/* Left Sidebar - Previous Projects */}
          <aside className="glass sidebar">
            <div className="sidebar-header">
              <div className="status-indicator"></div>
              <h3 className="sidebar-title">Previous Projects</h3>
            </div>
            
            <div className="project-list">
              {projects.map((project, index) => (
                <div
                  key={project}
                  className={`project-item ${hoveredProject === project ? 'active' : ''}`}
                  style={{ 
                    transform: `scale(${0.95 + (index === 4 ? 0.08 : 0)})`,
                    transitionDelay: `${index * 100}ms`
                  }}
                  onMouseEnter={() => setHoveredProject(project)}
                  onMouseLeave={() => setHoveredProject(null)}
                >
                  <div className="project-dot"></div>
                  <span className="project-name">{project}</span>
                  {hoveredProject === project && (
                    <div style={{ marginLeft: 'auto', opacity: 0.6 }}>
                      <span style={{ fontSize: '0.75rem', color: 'rgba(255, 255, 255, 0.6)', animation: 'pulse 1s infinite' }}>→</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </aside>

          {/* Center Section - Main Content */}
          <section className="center-section">
            <div className="glass logo-container">
              <div className="logo-content">
                <div className="logo-text">
                  <span>L</span>
                  <span>B</span>
                </div>
                <div className="brand-name">LBdanton</div>
                <div className="brand-subtitle">
                  AI Management & Workflow Platform
                </div>
              </div>
            </div>

            <div className={`glass input-container ${isFocused ? 'focused' : ''}`}>
              <input
                type="text"
                placeholder="Enter LOCAL AGENT command..."
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                className="input-field"
              />
              <button className="glass submit-button">
                <span className="submit-arrow">➤</span>
              </button>
            </div>

            {/* Terminal Toggle Button */}
            <button 
              onClick={() => setShowTerminal(!showTerminal)}
              className="glass terminal-button"
            >
              {showTerminal ? 'Hide Terminal' : 'Open Terminal'}
            </button>

            {/* Terminal Panel */}
            {showTerminal && (
              <div style={{ marginTop: '1.5rem', width: '100%', maxWidth: '64rem' }}>
                <Terminal onClose={() => setShowTerminal(false)} />
              </div>
            )}
          </section>

          {/* Right Sidebar - Workflows */}
          <aside className="glass workflows-panel">
            <div className="workflows-header">
              <h3 className="workflows-title">Workflows</h3>
              <div className="status-cards">
                {/* API Connections Panel - Shared Component */}
                <div className="glass status-card overflow-hidden">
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
                <div className="glass status-card">
                  <div className="status-label">Model Management</div>
                  <div className="status-value">58</div>
                  <div className="status-bar">
                    <div className="status-progress" style={{ width: '85%' }}></div>
                  </div>
                </div>
              </div>
            </div>

            <div className="glass running-overview">
              <div className="overview-title">Running Overview</div>
              <div className="overview-chart">
                {/* Chart visualization would go here */}
                <div style={{
                  position: 'absolute',
                  bottom: '8px',
                  left: '8px',
                  right: '8px',
                  display: 'flex',
                  alignItems: 'end',
                  justifyContent: 'space-between',
                  height: '80px'
                }}>
                  <div style={{ width: '4px', height: '64px', background: 'rgba(59, 130, 246, 0.6)', borderRadius: '2px' }}></div>
                  <div style={{ width: '4px', height: '48px', background: 'rgba(59, 130, 246, 0.4)', borderRadius: '2px' }}></div>
                  <div style={{ width: '4px', height: '80px', background: 'rgba(59, 130, 246, 0.8)', borderRadius: '2px' }}></div>
                  <div style={{ width: '4px', height: '32px', background: 'rgba(59, 130, 246, 0.3)', borderRadius: '2px' }}></div>
                </div>
                {/* Line graph overlay */}
                <svg style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} viewBox="0 0 100 100" preserveAspectRatio="none">
                  <path d="M0,80 L25,60 L50,40 L75,20 L100,10" stroke="rgba(59,130,246,0.6)" strokeWidth="2" fill="none"/>
                </svg>
              </div>
            </div>

            <div className="workflow-list">
              {workflowItems.map((name, index) => (
                <details 
                  key={name} 
                  className="glass workflow-item"
                  open={expandedWorkflow === name}
                  onToggle={(e) => setExpandedWorkflow(e.currentTarget.open ? name : null)}
                  style={{ animationDelay: `${index * 200}ms` }}
                >
                  <summary className="workflow-summary">
                    <span className="workflow-name">{name}</span>
                    <span className="workflow-arrow">▾</span>
                  </summary>
                  <div className="workflow-details">
                    <div className="workflow-status">
                      <span style={{ fontSize: '0.75rem', color: 'rgba(255, 255, 255, 0.6)' }}>Status:</span>
                      <span className="status-badge">Active</span>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'rgba(255, 255, 255, 0.6)' }}>
                      Controls, logs & actions available
                    </div>
                  </div>
                </details>
              ))}
            </div>

            <button className="submit-button-large">
              Submit Software Solution Requests
            </button>
          </aside>
        </div>
      </div>
    </div>
  );
}
