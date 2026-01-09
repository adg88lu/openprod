"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useAuth } from "@/lib/auth-context";
import { Play, Square, Trash2, RefreshCw, Download, ExternalLink, Copy, Check, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";

interface GGUFModel {
  filename: string;
  path: string;
  size_mb: number;
  container_name: string | null;
  port: number | null;
  status: string;
}

export default function ModelsPage() {
  const { isAuthenticated, loading } = useAuth();
  const router = useRouter();
  const [models, setModels] = useState<GGUFModel[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [startingModel, setStartingModel] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!loading && !isAuthenticated) {
      router.push("/login");
    }
  }, [isAuthenticated, loading, router]);

  const fetchModels = async () => {
    try {
      setIsLoading(true);
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001";
      const response = await fetch(`${apiUrl}/api/gguf-models/scan`);
      if (response.ok) {
        const data = await response.json();
        setModels(data.models || []);
      }
    } catch (error) {
      console.error("Failed to fetch models:", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) fetchModels();
  }, [isAuthenticated]);

  const startModel = async (filename: string) => {
    setStartingModel(filename);
    try {
      const usedPorts = models.filter(m => m.port).map(m => m.port!);
      let port = 9200;
      while (usedPorts.includes(port)) port++;

      const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001";
      const response = await fetch(`${apiUrl}/api/gguf-models/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename, port }),
      });

      if (response.ok) await fetchModels();
      else {
        const error = await response.json();
        alert(`Error: ${error.detail}`);
      }
    } catch (error) {
      alert("Failed to start model");
    } finally {
      setStartingModel(null);
    }
  };

  const stopModel = async (containerName: string) => {
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001";
      await fetch(`${apiUrl}/api/gguf-models/stop/${containerName}`, { method: "POST" });
      await fetchModels();
    } catch (error) {
      console.error("Error stopping model:", error);
    }
  };

  const deleteContainer = async (containerName: string) => {
    if (!confirm("Delete container?")) return;
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001";
      await fetch(`${apiUrl}/api/gguf-models/${containerName}`, { method: "DELETE" });
      await fetchModels();
    } catch (error) {
      console.error("Error deleting container:", error);
    }
  };

  const copyApiUrl = (port: number) => {
    const url = `http://localhost:${port}/v1/chat/completions`;
    navigator.clipboard.writeText(url);
    setCopiedUrl(url);
    setTimeout(() => setCopiedUrl(null), 2000);
  };

  if (loading || !isAuthenticated) return null;

  return (
    <div className="min-h-screen bg-[#050505] text-white flex flex-col overflow-hidden">
      {/* Background Glows */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-[-20%] left-[-10%] w-[60vw] h-[60vh] rounded-full blur-[140px] opacity-10 bg-blue-600"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[50vw] h-[50vh] rounded-full blur-[140px] opacity-10 bg-purple-600"></div>
      </div>

      {/* Header */}
      <header className="relative z-10 h-24 border-b border-white/5 flex items-center justify-between px-12 backdrop-blur-3xl bg-black/20">
        <div className="flex items-center gap-6 cursor-pointer group" onClick={() => router.push("/chat")}>
           <div className="w-12 h-12 relative transition-transform group-hover:scale-105">
              <Image src="/images/LogoWhite.png" alt="LB" fill className="object-contain" />
           </div>
           <div className="flex flex-col">
              <h1 className="text-xl font-medium tracking-tight">Intelligence Services</h1>
              <p className="text-[10px] text-white/30 uppercase tracking-[0.2em] font-bold">Fleet Management</p>
           </div>
        </div>

        <div className="flex items-center gap-4">
          <Button
            onClick={fetchModels}
            disabled={isLoading}
            variant="ghost"
            className="rounded-2xl gap-3 text-white/40 hover:text-white hover:bg-white/5 border border-white/5"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
            Sync Fleet
          </Button>
          <Button
            onClick={() => router.push("/chat")}
            className="bg-purple-600 hover:bg-purple-500 rounded-2xl px-6"
          >
            Back to Chat
          </Button>
        </div>
      </header>

      <main className="relative z-10 flex-1 overflow-y-auto no-scrollbar p-12">
        <div className="max-w-6xl mx-auto space-y-12">
          
          {/* Stats Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="glass-card p-8 flex flex-col gap-2">
              <span className="text-[10px] font-bold text-white/20 uppercase tracking-[0.2em]">Available Models</span>
              <div className="text-4xl font-light tracking-tighter">{models.length}</div>
            </div>
            <div className="glass-card p-8 flex flex-col gap-2">
              <span className="text-[10px] font-bold text-green-400/40 uppercase tracking-[0.2em]">Active Inference</span>
              <div className="text-4xl font-light tracking-tighter text-green-400/80">
                {models.filter(m => m.status === "running").length}
              </div>
            </div>
            <div className="glass-card p-8 flex flex-col gap-2">
              <span className="text-[10px] font-bold text-purple-400/40 uppercase tracking-[0.2em]">Total Footprint</span>
              <div className="text-4xl font-light tracking-tighter text-purple-400/80">
                {(models.reduce((sum, m) => sum + m.size_mb, 0) / 1024).toFixed(1)} GB
              </div>
            </div>
          </div>

          {/* Model Fleet */}
          <div className="space-y-6">
            <div className="flex items-center gap-4 px-2">
               <h2 className="text-sm font-semibold uppercase tracking-[0.3em] text-white/20">The Fleet</h2>
               <div className="h-[1px] flex-1 bg-white/5"></div>
            </div>

            {isLoading ? (
              <div className="py-20 text-center animate-pulse text-white/20 tracking-widest uppercase text-xs">Scanning Models...</div>
            ) : models.length === 0 ? (
              <div className="glass-card py-32 text-center">
                <Download className="w-12 h-12 mx-auto mb-6 text-white/10" />
                <p className="text-white/40 font-light">No model files found in <code className="text-white/60">models/files/</code></p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {models.map((model) => (
                  <div key={model.filename} className="glass-card group hover:bg-white/[0.04]">
                    <div className="p-8 flex items-center justify-between gap-8">
                       <div className="flex-1 flex items-center gap-8">
                          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border transition-colors ${
                            model.status === "running" ? "bg-green-500/10 border-green-500/30" : "bg-white/5 border-white/10"
                          }`}>
                             <Terminal className={`w-6 h-6 ${model.status === "running" ? "text-green-400" : "text-white/20"}`} />
                          </div>
                          
                          <div className="flex flex-col gap-1">
                             <h3 className="text-lg font-medium tracking-tight text-white/90">{model.filename}</h3>
                             <div className="flex items-center gap-4">
                                <span className="text-[10px] font-bold text-white/20 uppercase tracking-widest">
                                   {(model.size_mb / 1024).toFixed(1)} GB
                                </span>
                                {model.port && (
                                  <span className="text-[10px] font-bold text-purple-400/60 uppercase tracking-widest">
                                     Port {model.port}
                                  </span>
                                )}
                             </div>
                          </div>
                       </div>

                       <div className="flex items-center gap-3">
                          {model.status === "running" ? (
                            <div className="flex items-center gap-2">
                               <Button
                                 onClick={() => stopModel(model.container_name!)}
                                 variant="ghost"
                                 className="rounded-xl h-12 px-6 text-white/40 hover:text-white hover:bg-white/5 border border-white/5"
                               >
                                 <Square className="w-4 h-4 mr-2" /> Stop
                               </Button>
                               <Button
                                 onClick={() => deleteContainer(model.container_name!)}
                                 variant="ghost"
                                 size="icon"
                                 className="rounded-xl h-12 w-12 text-white/20 hover:text-red-400 hover:bg-red-500/10"
                               >
                                 <Trash2 className="w-4 h-4" />
                               </Button>
                            </div>
                          ) : (
                            <Button
                              onClick={() => startModel(model.filename)}
                              disabled={startingModel === model.filename}
                              className="bg-white/10 hover:bg-white/20 text-white rounded-xl h-12 px-8 border border-white/10 transition-all active:scale-95"
                            >
                              {startingModel === model.filename ? (
                                <RefreshCw className="w-4 h-4 animate-spin" />
                              ) : (
                                <Play className="w-4 h-4 mr-2" />
                              )}
                              {startingModel === model.filename ? "Initializing" : "Start Inference"}
                            </Button>
                          )}
                       </div>
                    </div>

                    {model.status === "running" && model.port && (
                      <div className="px-8 pb-8 animate-in slide-in-from-top-2 duration-500">
                         <div className="p-6 bg-black/40 rounded-[2rem] border border-white/5 flex items-center justify-between gap-4 group/api">
                            <div className="flex-1 overflow-hidden">
                               <span className="text-[9px] font-bold text-white/20 uppercase tracking-widest block mb-2">Endpoint URL</span>
                               <code className="text-xs text-white/60 block truncate font-mono">http://localhost:{model.port}/v1/chat/completions</code>
                            </div>
                            <div className="flex gap-2">
                               <button
                                 onClick={() => copyApiUrl(model.port!)}
                                 className="p-3 bg-white/5 hover:bg-white/10 rounded-xl transition-all"
                               >
                                 {copiedUrl ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4 text-white/40" />}
                               </button>
                               <a
                                 href={`http://localhost:${model.port}`}
                                 target="_blank"
                                 rel="noopener noreferrer"
                                 className="p-3 bg-white/5 hover:bg-white/10 rounded-xl transition-all"
                               >
                                 <ExternalLink className="w-4 h-4 text-white/40" />
                               </a>
                            </div>
                         </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

