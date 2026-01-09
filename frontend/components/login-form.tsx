"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { RefreshCw } from "lucide-react";
import { GGUFModelSelector } from "./gguf-model-selector";

export function LoginForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [showModelSelection, setShowModelSelection] = useState(false);
  const [selectedModel, setSelectedModel] = useState<string | null>(null);
  
  const { login, user } = useAuth();
  const router = useRouter();

  // Redirect if user is already logged in (and has selected a model)
  useEffect(() => {
    if (user && !showModelSelection) {
      // Check for returnUrl in query params
      const params = new URLSearchParams(window.location.search);
      const returnUrl = params.get("returnUrl");
      
      if (returnUrl) {
        router.push(returnUrl);
        return;
      }

      const savedModel = localStorage.getItem("selected_model");
      if (savedModel) {
        router.push("/chat");
      } else {
        setShowModelSelection(true);
      }
    }
  }, [user, router, showModelSelection]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await login(username, password);
      
      // After login, check for returnUrl
      const params = new URLSearchParams(window.location.search);
      const returnUrl = params.get("returnUrl");
      
      if (returnUrl) {
        router.push(returnUrl);
        return;
      }

      // Check if any models are already running to skip selection
      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';
        const response = await fetch(`${apiUrl}/api/services/apis`, {
          headers: {
            "Authorization": `Bearer ${localStorage.getItem("auth_token")}`
          }
        });
        
        if (response.ok) {
          const data = await response.json();
          const runningGGUF = data.apis.find((api: any) => api.type === "llm" && api.status === "running" && api.port);
          
          if (runningGGUF) {
            localStorage.setItem("selected_model", runningGGUF.model_file);
            localStorage.setItem("selected_model_port", runningGGUF.port.toString());
            router.push("/chat");
            return;
          }
        }
      } catch (err) {
        console.error("Error checking running models:", err);
        // Fallback to showing selection if check fails
      }

      // Login successful - now show model selection if no model is running
      setShowModelSelection(true);
      setLoading(false);
    } catch (err: any) {
      console.error("Login error:", err);
      setError(err?.message || "Invalid credentials. Please try again.");
      setLoading(false);
    }
  };

  const handleModelSelect = (filename: string, port: number) => {
    setSelectedModel(filename);
    localStorage.setItem("selected_model", filename);
    localStorage.setItem("selected_model_port", port.toString());
    
    // Redirect to chat after model is selected/started
    router.push("/chat");
  };

  if (showModelSelection) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#050505]">
        <div className="fixed inset-0 pointer-events-none">
          <div className="absolute top-[-10%] left-[-10%] w-[40vw] h-[40vh] rounded-full blur-[120px] opacity-20 bg-purple-600"></div>
        </div>
        <div className="glass-card w-full max-w-xl p-12 transition-all duration-1000 animate-in fade-in zoom-in-95">
          <div className="text-center mb-12">
            <h1 className="text-3xl font-medium text-white/90 tracking-tight mb-3">Welcome back, {user?.username}</h1>
            <p className="text-sm text-white/30 uppercase tracking-[0.2em] font-bold">Intelligence Selection</p>
          </div>
          
          <div className="space-y-8">
            <GGUFModelSelector 
              selectedModel={selectedModel}
              onModelSelect={handleModelSelect}
            />
            
            <p className="text-[10px] text-center text-white/20 uppercase tracking-widest font-bold">
              Autonomous port allocation active
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[#050505]">
      {/* Background Subtle Glow */}
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute bottom-[-10%] right-[-10%] w-[40vw] h-[40vh] rounded-full blur-[120px] opacity-10 bg-purple-600"></div>
      </div>

      <div className="glass-card w-full max-w-lg p-12 transition-all duration-1000 animate-in fade-in slide-in-from-bottom-8">
        <div className="text-center mb-12">
          <div className="flex justify-center mb-8">
             <div className="w-20 h-20 relative">
                <Image src="/images/LogoWhite.png" alt="LB" fill className="object-contain" />
             </div>
          </div>
          <h1 className="text-4xl font-light tracking-tighter text-white/90 mb-2">LB danton</h1>
          <p className="text-[10px] text-white/30 uppercase tracking-[0.3em] font-bold">Private Intelligence Hub</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-6 py-4 bg-white/5 border border-white/10 rounded-[1.5rem] text-white/90 placeholder:text-white/20 outline-none focus:border-purple-500/50 focus:bg-white/[0.08] transition-all font-light"
              placeholder="Username"
              required
            />
          </div>

          <div className="space-y-2">
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-6 py-4 bg-white/5 border border-white/10 rounded-[1.5rem] text-white/90 placeholder:text-white/20 outline-none focus:border-purple-500/50 focus:bg-white/[0.08] transition-all font-light"
              placeholder="Password"
              required
            />
          </div>

          {error && (
            <div className="text-red-400 text-[11px] font-bold uppercase tracking-widest text-center py-2 animate-pulse">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !username || !password}
            className="w-full h-14 bg-purple-600 hover:bg-purple-500 text-white font-medium rounded-[1.5rem] transition-all duration-500 disabled:opacity-30 disabled:cursor-not-allowed shadow-lg shadow-purple-900/20 active:scale-95 flex items-center justify-center gap-3"
          >
            {loading ? (
              <RefreshCw className="h-5 w-5 animate-spin" />
            ) : (
              "Initialize Session"
            )}
          </button>
        </form>

        <div className="mt-12 text-center">
          <p className="text-[10px] text-white/10 uppercase tracking-widest leading-relaxed">
            Admin access required for fleet management
          </p>
        </div>
      </div>
    </div>
  );
}
