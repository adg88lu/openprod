"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { useAuth } from "@/lib/auth-context";
import { ChatInterface } from "@/components/chat-interface";
import { MetricsContainer } from "@/components/metrics-container";
import { APIStatusContainer } from "@/components/api-status-container";
import { WorkflowVisualizationContainer } from "@/components/workflow-visualization-container";
import { LoggingContainer } from "@/components/logging-container";
import { APIManager } from "@/components/api-manager";
import { DataflowPanel } from "@/components/dataflow-panel";
import { ConnectionDebug } from "@/components/connection-debug";
import { Button } from "@/components/ui/button";
import { ChatAccessBar } from "@/components/chat-access-bar";
import { RunningModelCard } from "@/components/running-model-card";
import { InternalAccessCard } from "@/components/internal-access-card";
import { RunningModelsSidebar } from "@/components/running-models-sidebar";
import { Brain, LayoutDashboard, Terminal, Shield, LogOut, Settings, User, Code, Activity } from "lucide-react";

/**
 * Chat Page - LB danton
 * 
 * Clean, Apple-style UI with bottom mode toggle.
 */
export default function ChatPage() {
  const { isAuthenticated, loading, logout, user } = useAuth();
  const router = useRouter();
  const [latestChatMetrics, setLatestChatMetrics] = useState<{
    latency_ms?: number;
    tokens_input?: number;
    tokens_output?: number;
    model_used?: string;
    total_tokens?: number;
  }>();
  const [selectedModel, setSelectedModel] = useState<string | null>(null);
  const [isDeveloperMode, setIsDeveloperMode] = useState(false);
  const [isRightSidebarOpen, setIsRightSidebarOpen] = useState(true);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [isInternalAccessOpen, setIsInternalAccessOpen] = useState(true);

  // Load selected model from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem("selected_model");
    if (saved) {
      setSelectedModel(saved);
    }
  }, []);

  // Save selected model to localStorage whenever it changes
  useEffect(() => {
    if (selectedModel) {
      localStorage.setItem("selected_model", selectedModel);
    }
  }, [selectedModel]);

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!loading && !isAuthenticated) {
      router.push("/login");
    }
  }, [isAuthenticated, loading, router]);

  // Show loading state while checking auth
  if (loading) {
    return (
      <div className="min-h-screen bg-[#050505] text-white flex items-center justify-center">
        <div className="animate-pulse text-lg font-light tracking-widest">LB danton</div>
      </div>
    );
  }

  if (!isAuthenticated) return null;

  return (
    <div className="fixed inset-0 bg-[#050505] text-white overflow-hidden flex flex-col">
      {/* Background Subtle Glows */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[40vw] h-[40vh] rounded-full blur-[120px] opacity-20 bg-purple-600"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[40vw] h-[40vh] rounded-full blur-[120px] opacity-10 bg-blue-600"></div>
      </div>

      <div className="relative z-10 flex flex-1 overflow-hidden h-full">
        {/* Left Sidebar - Navigation & Brand */}
        <aside className="w-72 sidebar-left flex flex-col p-6 overflow-hidden h-full shrink-0">
          <div className="flex items-center gap-3 mb-10 group cursor-pointer" onClick={() => router.push("/")}>
            <div className="w-10 h-10 relative transition-transform group-hover:scale-105">
              <Image src="/images/LogoWhite.png" alt="LB" fill className="object-contain" />
            </div>
            <span className="text-xl font-medium tracking-tight text-white/90">LB danton</span>
          </div>
          
          <div className="flex-1 overflow-y-auto no-scrollbar">
            <ChatAccessBar
              currentConversationId={conversationId}
              onConversationSelect={setConversationId}
              onNewConversation={() => setConversationId(null)}
            />
          </div>

          <div className="mt-6 pt-6 border-t border-white/5 space-y-2 shrink-0">
            <Button
              onClick={() => setIsInternalAccessOpen(!isInternalAccessOpen)}
              variant="ghost"
              className={`w-full justify-start gap-3 rounded-2xl h-12 transition-all bg-purple-500/10 text-purple-300 border border-purple-500/20 hover:bg-purple-500/20 shadow-[0_0_15px_rgba(168,85,247,0.1)]`}
            >
              <Brain className="h-5 w-5" />
              <span className="text-sm font-medium">{isInternalAccessOpen ? "Hide Agent" : "Show Agent"}</span>
            </Button>

            <Button
              onClick={() => router.push("/services")}
              variant="ghost"
              className="w-full justify-start gap-3 rounded-2xl h-12 text-white/40 hover:text-white hover:bg-white/5"
            >
              <LayoutDashboard className="h-5 w-5" />
              <span className="text-sm font-medium">Services</span>
            </Button>
          </div>
        </aside>

        {/* Main Content Area - Clean & Centered */}
        <div className="main-content relative overflow-hidden h-full">
          <header className="h-20 px-8 flex items-center justify-between shrink-0 border-b border-white/5 bg-black/20 backdrop-blur-md">
            <div className="flex items-center gap-6">
              <APIManager />
              <div className="h-4 w-[1px] bg-white/10"></div>
              {selectedModel && (
                <div className="flex items-center gap-2 px-3 py-1 bg-white/[0.02] border border-white/[0.05] rounded-full">
                  <div className="w-1.5 h-1.5 bg-green-500 rounded-full shadow-[0_0_8px_rgba(34,197,94,0.6)] animate-pulse"></div>
                  <span className="text-[10px] font-bold text-white/40 uppercase tracking-[0.2em]">{selectedModel}</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-4">
              <div className="flex items-center gap-3 px-4 py-2 bg-white/[0.02] rounded-2xl border border-white/[0.05]">
                <User className="h-3.5 w-3.5 text-white/30" />
                <span className="text-[11px] font-bold text-white/50 uppercase tracking-widest">{user?.username}</span>
                {user?.access_level === 'admin' && <Shield className="h-3 w-3 text-purple-400" />}
              </div>
              <Button
                onClick={() => { logout(); router.push("/login"); }}
                variant="ghost"
                size="icon"
                className="rounded-2xl h-10 w-10 text-white/20 hover:text-red-400 hover:bg-red-500/10 transition-colors"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          </header>

          <main className="flex-1 relative min-h-0 overflow-hidden">
            <ChatInterface 
              onMetricsUpdate={setLatestChatMetrics}
              selectedModel={selectedModel}
              onModelSelect={setSelectedModel}
              isDeveloperMode={isDeveloperMode}
              conversationId={conversationId}
              onConversationChange={setConversationId}
            />
            {isDeveloperMode && (
              <div className="absolute top-0 right-0 p-4 pointer-events-none">
                <ConnectionDebug />
              </div>
            )}
          </main>

          {/* Bottom Mode Toggle - GPT Style */}
          <footer className="h-24 flex flex-col items-center justify-center shrink-0 border-t border-white/5 bg-black/20 backdrop-blur-md">
            <div className="flex p-1 bg-white/[0.02] rounded-2xl border border-white/[0.05] shadow-2xl">
              <button
                onClick={() => { setIsDeveloperMode(false); setIsRightSidebarOpen(true); }}
                className={`flex items-center gap-2 px-6 py-2 rounded-xl text-[10px] font-bold uppercase tracking-[0.1em] transition-all duration-500 ${
                  !isDeveloperMode ? 'bg-white/5 text-white shadow-inner' : 'text-white/20 hover:text-white/40'
                }`}
              >
                <User className="h-3 w-3" />
                User
              </button>
              <button
                onClick={() => { setIsDeveloperMode(true); setIsRightSidebarOpen(true); }}
                className={`flex items-center gap-2 px-6 py-2 rounded-xl text-[10px] font-bold uppercase tracking-[0.1em] transition-all duration-500 ${
                  isDeveloperMode ? 'bg-purple-500/10 text-purple-300 shadow-[0_0_15px_rgba(168,85,247,0.05)]' : 'text-white/20 hover:text-white/40'
                }`}
              >
                <Code className="h-3 w-3" />
                Developer
              </button>
            </div>
          </footer>
        </div>

        {/* Right Sidebar - Tools & Intelligence */}
        <aside className={`${isRightSidebarOpen ? 'w-80' : 'w-0'} sidebar-right flex flex-col transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] h-full shrink-0`}>
          <div className="h-20 flex items-center px-8 border-b border-white/5 shrink-0 bg-black/10">
            <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-white/20">Active Flotte</span>
          </div>
          
          <div className="flex-1 overflow-y-auto no-scrollbar p-6">
            <RunningModelsSidebar />
            
            <div className="mt-12 pt-8 border-t border-white/5 space-y-6">
              <MetricsContainer chatMetrics={latestChatMetrics} />
              <LoggingContainer />
            </div>
          </div>
        </aside>
      </div>
      
      {isInternalAccessOpen && (
        <InternalAccessCard onClose={() => setIsInternalAccessOpen(false)} />
      )}
    </div>
  );
}


