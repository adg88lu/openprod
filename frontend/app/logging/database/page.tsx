"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { useApi } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { useRouter } from "next/navigation";
import { Search, Calendar, Filter, Database, ArrowLeft, RefreshCw, ChevronLeft, ArrowRight, ChevronRight, Shield, Activity, Lock, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";

interface DatabaseRow {
  id: string;
  conversation_id: string;
  user_id: string;
  role: string;
  content?: string;
  reasoning?: string;
  timestamp: string;
  latency_ms?: number;
  tokens_input?: number;
  tokens_output?: number;
  total_tokens?: number;
  model?: string;
  status: string;
  access_level: string;
  input_type?: string; // This corresponds to the 'source' in the backend
}

/**
 * High-End Intelligence Ledger (Database View)
 * 
 * Optimized for local-first AI auditing with a glassy, high-end aesthetic.
 * Mirrors the robustness of copy 2 while maintaining the new tech stack.
 */
export default function DatabasePage() {
  const { isAuthenticated, loading: authLoading, isAdmin, user } = useAuth();
  const router = useRouter();
  const { get } = useApi();
  
  const [activeTab, setActiveTab] = useState<"logs" | "metrics">("logs");
  const [data, setData] = useState<DatabaseRow[]>([]);
  const [systemMetrics, setSystemMetrics] = useState<any>(null);
  const [rawPrometheus, setRawPrometheus] = useState<string>("");
  const [timeSeriesData, setTimeSeriesData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [previewMode, setPreviewMode] = useState(true);
  const limit = 50;

  // Filters
  const [filters, setFilters] = useState({
    start_date: "",
    end_date: "",
    user_id: "",
    role: "",
    access_level: "",
    search: ""
  });

  const getRef = useRef(get);
  useEffect(() => {
    getRef.current = get;
  }, [get]);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      // Use window.location.pathname + search to preserve full state
      const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
      router.push(`/login?returnUrl=${returnUrl}`);
    }
  }, [isAuthenticated, authLoading, router]);

  const fetchData = async () => {
    if (!isAuthenticated) return;
    
    try {
      setLoading(true);
      setError(null);
      
      if (activeTab === "logs") {
        const params = new URLSearchParams();
        if (filters.start_date) params.append('start_date', filters.start_date);
        if (filters.end_date) params.append('end_date', filters.end_date);
        if (filters.user_id) params.append('user_id', filters.user_id);
        if (filters.role) params.append('role', filters.role);
        if (filters.access_level) params.append('access_level', filters.access_level);
        if (filters.search) params.append('search', filters.search);
        params.append('limit', limit.toString());
        params.append('offset', offset.toString());
        params.append('preview', previewMode.toString());

        const response = await getRef.current(`/api/logging/database?${params.toString()}`);
        setData(response.data || []);
        setTotal(response.total || 0);
      } else {
        const [metrics, tsData, rawProm] = await Promise.all([
          getRef.current("/api/metrics/system"),
          getRef.current("/api/logging/metrics"),
          fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'}/metrics`).then(r => r.text()).catch(() => "")
        ]);
        setSystemMetrics(metrics);
        setTimeSeriesData(tsData);
        setRawPrometheus(rawProm);
      }
    } catch (err: any) {
      console.error("Failed to fetch database data:", err);
      setError(`Sync Error: ${err?.message || 'Unauthorized'}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchData();
      
      // Auto-refresh for metrics tab
      if (activeTab === "metrics") {
        const interval = setInterval(fetchData, 10000); // 10 seconds
        return () => clearInterval(interval);
      }
    }
  }, [offset, filters, previewMode, isAuthenticated, activeTab]);

  const handleFilterChange = (key: string, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setOffset(0);
  };

  const clearFilters = () => {
    setFilters({
      start_date: "",
      end_date: "",
      user_id: "",
      role: "",
      access_level: "",
      search: ""
    });
    setOffset(0);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#050505] text-white flex items-center justify-center">
        <div className="animate-pulse flex flex-col items-center gap-4">
          <div className="w-12 h-12 bg-purple-500/10 rounded-2xl border border-purple-500/20 flex items-center justify-center">
            <Lock className="h-6 w-6 text-purple-400" />
          </div>
          <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-white/40">Securing Ledger...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) return null;

  return (
    <div className="fixed inset-0 bg-[#050505] text-white overflow-hidden flex flex-col font-sans selection:bg-purple-500/30">
      {/* Dynamic Background */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vh] rounded-full blur-[120px] opacity-10 bg-purple-600 animate-pulse"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[50vw] h-[50vh] rounded-full blur-[120px] opacity-5 bg-blue-600 animate-pulse"></div>
        <div className="absolute inset-0 bg-[url('/images/grid.svg')] bg-repeat opacity-[0.03]"></div>
      </div>

      {/* Header - Glassmorphic */}
      <header className="relative z-10 h-24 px-10 flex items-center justify-between border-b border-white/5 bg-black/40 backdrop-blur-3xl shadow-2xl">
        <div className="flex items-center gap-8">
          <div className="flex items-center gap-4">
            <Button 
              variant="ghost" 
              size="icon" 
              onClick={() => router.back()}
              className="rounded-2xl h-12 w-12 bg-white/5 text-white/40 hover:text-white hover:bg-white/10 transition-all border border-white/5"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="h-8 w-[1px] bg-white/10 mx-2"></div>
            <div>
              <div className="flex items-center gap-3">
                <Database className="h-6 w-6 text-purple-400 drop-shadow-[0_0_8px_rgba(168,85,247,0.5)]" />
                <h1 className="text-2xl font-medium text-white/90 tracking-tight">Intelligence Ledger</h1>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <Shield className="h-3 w-3 text-white/20" />
                <span className="text-[10px] text-white/20 uppercase tracking-[0.2em] font-bold">
                  {isAdmin ? 'Corporate Audit Protocol' : `Private Ledger: ${user?.username}`}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-6">
          <div className="flex p-1 bg-white/[0.03] rounded-2xl border border-white/5 mr-4 shadow-inner">
            <button
              onClick={() => setActiveTab("logs")}
              className={`px-5 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all duration-500 ${
                activeTab === "logs" 
                  ? "bg-purple-500/20 text-purple-300 shadow-[0_0_15px_rgba(168,85,247,0.1)]" 
                  : "text-white/20 hover:text-white/40"
              }`}
            >
              Intelligence Logs
            </button>
            <button
              onClick={() => setActiveTab("metrics")}
              className={`px-5 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all duration-500 ${
                activeTab === "metrics" 
                  ? "bg-purple-500/20 text-purple-300 shadow-[0_0_15px_rgba(168,85,247,0.1)]" 
                  : "text-white/20 hover:text-white/40"
              }`}
            >
              Time Series
            </button>
          </div>

          <div className="flex flex-col items-end">
            <div className="flex items-center gap-4 px-5 py-2.5 bg-white/[0.03] border border-white/5 rounded-[1.5rem] shadow-inner">
               <div className="flex flex-col">
                 <span className="text-[9px] font-bold text-white/20 uppercase tracking-widest leading-none mb-1">Total Logs</span>
                 <span className="text-lg font-mono font-bold text-purple-300 leading-none">{total.toLocaleString()}</span>
               </div>
               <div className="h-6 w-[1px] bg-white/10 mx-1"></div>
               <div className="flex flex-col">
                 <span className="text-[9px] font-bold text-white/20 uppercase tracking-widest leading-none mb-1">Active Sync</span>
                 <div className="flex items-center gap-1.5">
                   <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(34,197,94,0.6)]"></div>
                   <span className="text-[10px] font-bold text-green-400 uppercase">Live</span>
                 </div>
               </div>
            </div>
          </div>
          
          <Button
            onClick={() => {
              setPreviewMode(!previewMode);
              setOffset(0);
            }}
            variant="ghost"
            className={`rounded-2xl h-12 px-6 transition-all border ${
              previewMode 
                ? 'bg-purple-500/10 border-purple-500/20 text-purple-300 shadow-[0_0_20px_rgba(168,85,247,0.1)]' 
                : 'bg-white/5 border-white/10 text-white/60 hover:text-white hover:bg-white/10'
            }`}
          >
            <Layers className="h-4 w-4 mr-2" />
            <span className="text-xs uppercase tracking-widest font-bold">{previewMode ? 'Preview Only' : 'Full Audit'}</span>
          </Button>
        </div>
      </header>

      {/* Advanced Filters Area */}
      <div className="relative z-10 p-8 border-b border-white/5 bg-black/20 backdrop-blur-2xl">
        <div className="max-w-[1700px] mx-auto grid grid-cols-1 md:grid-cols-6 gap-6">
          <div className="md:col-span-2 relative group">
            <Search className="absolute left-5 top-1/2 -translate-y-1/2 h-4 w-4 text-white/20 group-focus-within:text-purple-400 transition-colors" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => handleFilterChange('search', e.target.value)}
              placeholder="Search intelligence flow..."
              className="w-full pl-12 pr-6 py-4 bg-white/[0.03] border border-white/10 rounded-[1.5rem] text-sm outline-none focus:border-purple-500/50 focus:bg-white/[0.05] transition-all placeholder:text-white/10 shadow-inner"
            />
          </div>

          <div className="relative group">
            <Calendar className="absolute left-5 top-1/2 -translate-y-1/2 h-4 w-4 text-white/20 transition-colors" />
            <input
              type="date"
              value={filters.start_date}
              onChange={(e) => handleFilterChange('start_date', e.target.value)}
              className="w-full pl-12 pr-5 py-4 bg-white/[0.03] border border-white/10 rounded-[1.5rem] text-xs outline-none focus:border-purple-500/50 transition-all text-white/60 appearance-none cursor-pointer"
            />
          </div>

          <div className="relative group">
            <Filter className="absolute left-5 top-1/2 -translate-y-1/2 h-4 w-4 text-white/20 transition-colors" />
            <select
              value={filters.role}
              onChange={(e) => handleFilterChange('role', e.target.value)}
              className="w-full pl-12 pr-5 py-4 bg-white/[0.03] border border-white/10 rounded-[1.5rem] text-xs outline-none focus:border-purple-500/50 transition-all text-white/60 appearance-none cursor-pointer"
            >
              <option value="">Source Role: All</option>
              <option value="user">User Interactions</option>
              <option value="assistant">Model Responses</option>
              <option value="system">System Events</option>
            </select>
          </div>

          {isAdmin && (
            <div className="relative group">
              <Shield className="absolute left-5 top-1/2 -translate-y-1/2 h-4 w-4 text-white/20 transition-colors" />
              <input
                type="text"
                value={filters.user_id}
                onChange={(e) => handleFilterChange('user_id', e.target.value)}
                placeholder="Agent ID..."
                className="w-full pl-12 pr-5 py-4 bg-white/[0.03] border border-white/10 rounded-[1.5rem] text-xs outline-none focus:border-purple-500/50 transition-all text-white/60 shadow-inner"
              />
            </div>
          )}

          <div className={isAdmin ? "" : "md:col-span-2"}>
            <Button
              onClick={clearFilters}
              variant="ghost"
              className="w-full h-full rounded-[1.5rem] border border-white/10 bg-white/5 text-white/40 hover:text-white hover:bg-white/10 hover:border-white/20 transition-all text-[10px] uppercase tracking-[0.2em] font-bold"
            >
              Reset Protocol
            </Button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <main className="relative z-10 flex-1 overflow-hidden flex flex-col p-8 pt-4">
        <div className="max-w-[1700px] w-full mx-auto flex-1 flex flex-col bg-white/[0.02] border border-white/10 rounded-[2.5rem] overflow-hidden shadow-2xl backdrop-blur-xl">
          {error ? (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center bg-red-500/[0.02]">
              <div className="w-20 h-20 bg-red-500/10 rounded-[2.5rem] flex items-center justify-center border border-red-500/20 mb-8 shadow-[0_0_30px_rgba(239,68,68,0.1)]">
                <RefreshCw className="h-10 w-10 text-red-400" />
              </div>
              <h2 className="text-2xl font-medium text-white/90 mb-3 tracking-tight">Ledger Synchronization Failed</h2>
              <p className="text-sm text-white/30 max-w-sm mb-10 leading-relaxed font-light">{error}</p>
              <Button onClick={fetchData} className="bg-white/5 border border-white/10 hover:bg-white/10 hover:border-white/20 rounded-2xl px-12 h-14 text-xs uppercase tracking-widest font-bold transition-all">Retry Encryption handshake</Button>
            </div>
          ) : loading && data.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-12">
              <div className="relative mb-8">
                <RefreshCw className="h-14 w-14 text-purple-500/40 animate-spin" />
                <div className="absolute inset-0 bg-purple-500/20 blur-xl animate-pulse"></div>
              </div>
              <span className="text-[11px] font-bold text-white/20 uppercase tracking-[0.4em]">Deciphering Audit Stream...</span>
            </div>
          ) : data.length === 0 && activeTab === "logs" ? (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center opacity-30">
              <Database className="h-20 w-20 mb-6 text-white/20" />
              <p className="text-sm font-light uppercase tracking-[0.3em]">Vault is empty</p>
            </div>
          ) : activeTab === "metrics" ? (
            <div className="flex-1 overflow-auto p-10 space-y-10 no-scrollbar">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {/* Real-time Prometheus Style Gauges */}
                {[
                  { label: "CPU Compute", value: systemMetrics?.cpu_percent || 0, unit: "%", color: "from-blue-500 to-cyan-400" },
                  { label: "Memory Load", value: systemMetrics?.mem_percent || 0, unit: "%", color: "from-purple-500 to-pink-400" },
                  { label: "Disk I/O", value: systemMetrics?.disk_percent || 0, unit: "%", color: "from-orange-500 to-red-400" },
                  { label: "Neural Load", value: (systemMetrics?.load_avg?.[0] || 0) * 10, unit: "%", color: "from-green-500 to-emerald-400" }
                ].map((stat, i) => (
                  <div key={i} className="bg-white/[0.03] border border-white/5 rounded-3xl p-6 shadow-inner group hover:bg-white/[0.05] transition-all duration-500">
                    <div className="text-[10px] font-bold text-white/20 uppercase tracking-[0.2em] mb-4">{stat.label}</div>
                    <div className="flex items-end gap-2 mb-4">
                      <span className="text-3xl font-mono font-bold text-white group-hover:text-purple-300 transition-colors">{stat.value.toFixed(1)}</span>
                      <span className="text-sm font-bold text-white/20 mb-1">{stat.unit}</span>
                    </div>
                    <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
                      <div 
                        className={`h-full bg-gradient-to-r ${stat.color} transition-all duration-1000 ease-out shadow-[0_0_10px_rgba(0,0,0,0.5)]`}
                        style={{ width: `${Math.min(stat.value, 100)}%` }}
                      ></div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Time Series Simulation - Historical Data */}
              <div className="grid grid-cols-1 gap-8">
                <div className="bg-white/[0.03] border border-white/5 rounded-[2.5rem] p-8 shadow-inner">
                  <div className="flex items-center justify-between mb-8">
                    <div className="flex items-center gap-3">
                      <Activity className="h-5 w-5 text-purple-400" />
                      <h3 className="text-sm font-bold text-white/80 uppercase tracking-widest">Inference Distribution (Last 24h)</h3>
                    </div>
                    <div className="flex items-center gap-4 text-[10px] font-bold text-white/20 uppercase tracking-widest">
                      <div className="flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-blue-500"></div> User</div>
                      <div className="flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-purple-500"></div> Agent</div>
                      <div className="flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-green-500"></div> n8n</div>
                    </div>
                  </div>
                  
                  <div className="h-64 flex items-end gap-2 px-4 border-b border-white/5 pb-2">
                    {/* Time Series Bars - Using Real Data with fallback */}
                    {(timeSeriesData.length > 0 ? timeSeriesData : Array.from({ length: 24 }).map((_, i) => ({ hour: i.toString(), chat: 0, agent: 0, n8n: 0 }))).map((point, i) => {
                      const total = (point.chat || 0) + (point.agent || 0) + (point.n8n || 0) || 1;
                      const maxPossible = Math.max(...timeSeriesData.map(p => (p.chat || 0) + (p.agent || 0) + (p.n8n || 0)), 10);
                      
                      const h1 = ((point.chat || 0) / maxPossible) * 100;
                      const h2 = ((point.agent || 0) / maxPossible) * 100;
                      const h3 = ((point.n8n || 0) / maxPossible) * 100;
                      
                      return (
                        <div key={i} className="flex-1 flex flex-col justify-end gap-1 group relative">
                          <div className="absolute -top-12 left-1/2 -translate-x-1/2 bg-black/80 backdrop-blur-xl border border-white/10 rounded-lg px-2 py-1 opacity-0 group-hover:opacity-100 transition-opacity z-30 pointer-events-none whitespace-nowrap">
                            <div className="text-[9px] font-bold text-white/40 uppercase mb-1">{point.hour}:00 Protocol</div>
                            <div className="text-[10px] font-mono text-blue-400">U: {point.chat || 0}</div>
                            <div className="text-[10px] font-mono text-purple-400">A: {point.agent || 0}</div>
                            <div className="text-[10px] font-mono text-green-400">N: {point.n8n || 0}</div>
                          </div>
                          <div className="w-full bg-green-500/40 rounded-t-sm group-hover:bg-green-400 transition-all duration-500 shadow-[0_0_15px_rgba(34,197,94,0.1)]" style={{ height: `${h3}%` }}></div>
                          <div className="w-full bg-purple-500/40 group-hover:bg-purple-400 transition-all duration-500 shadow-[0_0_15px_rgba(168,85,247,0.1)]" style={{ height: `${h2}%` }}></div>
                          <div className="w-full bg-blue-500/40 group-hover:bg-blue-400 transition-all duration-500 shadow-[0_0_15px_rgba(59,130,246,0.1)]" style={{ height: `${h1}%` }}></div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex justify-between mt-4 text-[9px] font-bold text-white/10 uppercase tracking-widest">
                    <span>24h ago</span>
                    <span>18h ago</span>
                    <span>12h ago</span>
                    <span>6h ago</span>
                    <span>Real-time Sync</span>
                  </div>
                </div>
              </div>

              {/* Raw Prometheus Stream View */}
              <div className="bg-black/40 border border-white/5 rounded-[2rem] p-8 shadow-inner">
                <div className="flex items-center gap-3 mb-6">
                  <Layers className="h-4 w-4 text-white/20" />
                  <h3 className="text-[10px] font-bold text-white/40 uppercase tracking-[0.2em]">Raw Prometheus Data Stream</h3>
                </div>
                <div className="bg-[#050505] rounded-2xl p-6 border border-white/5 max-h-96 overflow-auto custom-scrollbar">
                  <pre className="text-[11px] font-mono text-green-400/70 leading-relaxed whitespace-pre">
                    {rawPrometheus || "No prometheus stream available"}
                  </pre>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="flex-1 overflow-auto no-scrollbar scroll-smooth">
                <table className="w-full border-collapse">
                  <thead className="sticky top-0 bg-[#0a0a0a]/90 backdrop-blur-2xl z-20 border-b border-white/5">
                    <tr>
                      <th className="px-8 py-5 text-left text-[10px] font-bold text-white/20 uppercase tracking-[0.25em]">Trace ID</th>
                      <th className="px-8 py-5 text-left text-[10px] font-bold text-white/20 uppercase tracking-[0.25em]">Protocol Sync</th>
                      <th className="px-8 py-5 text-left text-[10px] font-bold text-white/20 uppercase tracking-[0.25em]">Entity</th>
                      <th className="px-8 py-5 text-left text-[10px] font-bold text-white/20 uppercase tracking-[0.25em]">Intelligence Flow</th>
                      <th className="px-8 py-5 text-left text-[10px] font-bold text-white/20 uppercase tracking-[0.25em]">Model</th>
                      <th className="px-8 py-5 text-left text-[10px] font-bold text-white/20 uppercase tracking-[0.25em]">Perf-Metrics</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.03]">
                    {data.map((row) => (
                      <tr key={row.id} className="group hover:bg-white/[0.02] transition-all duration-300">
                        <td className="px-8 py-6 text-[11px] font-mono text-white/10 group-hover:text-purple-400/50 transition-colors">{row.id.substring(0, 8)}</td>
                        <td className="px-8 py-6">
                          <div className="text-[12px] font-medium text-white/80 group-hover:text-white transition-colors">
                            {new Date(row.timestamp).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })}
                          </div>
                          <div className="text-[10px] text-white/20 font-mono mt-1 group-hover:text-white/40 transition-colors">
                            {new Date(row.timestamp).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                          </div>
                        </td>
                        <td className="px-8 py-6">
                          <div className="flex flex-col gap-2">
                            <div className="flex items-center gap-2">
                              <span className={`inline-flex px-3 py-1 rounded-full text-[9px] font-bold uppercase tracking-wider border transition-all ${
                                row.role === 'user' 
                                  ? 'bg-blue-500/10 text-blue-400 border-blue-500/20 group-hover:bg-blue-500/20' 
                                  : row.role === 'assistant'
                                  ? 'bg-green-500/10 text-green-400 border-green-500/20 group-hover:bg-green-500/20'
                                  : 'bg-orange-500/10 text-orange-400 border-orange-500/20 group-hover:bg-orange-500/20'
                              }`}>
                                {row.role}
                              </span>
                              {row.input_type && row.input_type !== 'text' && (
                                <span className="text-[8px] font-bold text-white/30 uppercase tracking-widest px-2 py-0.5 border border-white/5 rounded-md">
                                  {row.input_type}
                                </span>
                              )}
                            </div>
                            {isAdmin && (
                              <div className="text-[10px] font-mono text-white/20 group-hover:text-white/40 truncate max-w-[100px] flex items-center gap-1.5" title={row.user_id}>
                                <div className="w-1 h-1 bg-white/20 rounded-full"></div>
                                {row.user_id}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-8 py-6 max-w-2xl">
                          {previewMode ? (
                            <div className="flex items-center gap-3">
                              <Lock className="h-3 w-3 text-white/10" />
                              <span className="text-[10px] text-white/10 italic tracking-widest uppercase font-bold group-hover:text-white/20 transition-colors">Encrypted Protocol Content</span>
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {row.content && (
                                <div className="text-xs text-white/70 line-clamp-3 font-light leading-relaxed group-hover:text-white/90 transition-colors" title={row.content}>
                                  {row.content}
                                </div>
                              )}
                              {row.reasoning && (
                                <div className="text-[10px] text-purple-400/40 italic line-clamp-2 border-l border-purple-400/20 pl-3 group-hover:text-purple-400/60 transition-colors" title={row.reasoning}>
                                  {row.reasoning}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-8 py-6">
                          <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-purple-500/5 border border-purple-500/10 rounded-xl group-hover:bg-purple-500/10 group-hover:border-purple-500/20 transition-all">
                             <div className="w-1.5 h-1.5 bg-purple-400/40 rounded-full"></div>
                             <span className="text-[11px] font-medium text-purple-300/60 group-hover:text-purple-300 transition-colors truncate max-w-[140px]">
                               {row.model || 'Autonomous Engine'}
                             </span>
                          </div>
                        </td>
                        <td className="px-8 py-6">
                          <div className="flex flex-col gap-2.5">
                            {row.total_tokens ? (
                              <div className="flex items-center gap-3">
                                <Activity className="h-3 w-3 text-white/20" />
                                <div className="flex flex-col">
                                  <span className="text-[9px] text-white/20 uppercase font-bold tracking-tighter">Throughput</span>
                                  <span className="text-[11px] font-mono text-white/60 group-hover:text-white/80 transition-colors">{row.total_tokens} tokens</span>
                                </div>
                              </div>
                            ) : null}
                            {row.latency_ms ? (
                              <div className="flex items-center gap-3">
                                <RefreshCw className="h-3 w-3 text-white/20" />
                                <div className="flex flex-col">
                                  <span className="text-[9px] text-white/20 uppercase font-bold tracking-tighter">Latency</span>
                                  <span className="text-[11px] font-mono text-white/60 group-hover:text-white/80 transition-colors">{row.latency_ms.toFixed(0)}ms</span>
                                </div>
                              </div>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Advanced Pagination Footer */}
              <div className="px-10 py-6 border-t border-white/5 bg-black/40 flex items-center justify-between backdrop-blur-3xl">
                <div className="flex items-center gap-4">
                  <div className="text-[10px] font-bold text-white/20 uppercase tracking-[0.3em]">
                    Displaying Trace <span className="text-white/60 font-mono">{offset + 1}—{Math.min(offset + limit, total)}</span> of <span className="text-white/60 font-mono">{total}</span>
                  </div>
                </div>
                
                <div className="flex items-center gap-3">
                  <Button
                    onClick={() => setOffset(Math.max(0, offset - limit))}
                    disabled={offset === 0}
                    variant="ghost"
                    className="h-12 w-12 rounded-2xl border border-white/5 bg-white/[0.02] text-white/40 disabled:opacity-10 hover:bg-white/10 hover:text-white transition-all shadow-inner"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </Button>
                  
                  <div className="flex gap-1.5 px-3">
                    {/* Simplified pagination indicators */}
                    {[0, 1, 2].map((i) => (
                      <div key={i} className={`w-1.5 h-1.5 rounded-full ${i === Math.floor(offset / limit) % 3 ? 'bg-purple-500 shadow-[0_0_8px_rgba(168,85,247,0.8)]' : 'bg-white/10'}`}></div>
                    ))}
                  </div>

                  <Button
                    onClick={() => setOffset(offset + limit)}
                    disabled={offset + limit >= total}
                    variant="ghost"
                    className="h-12 w-12 rounded-2xl border border-white/5 bg-white/[0.02] text-white/40 disabled:opacity-10 hover:bg-white/10 hover:text-white transition-all shadow-inner"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
