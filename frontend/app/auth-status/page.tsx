"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth-context";

/**
 * Auth Status Page
 * 
 * Shows current authentication status, user info, and permissions.
 * Useful for debugging and diagnostics.
 */
export default function AuthStatusPage() {
  const { user, isAuthenticated, logout } = useAuth();
  const [authStatus, setAuthStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAuthStatus = async () => {
      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';
        const token = localStorage.getItem("auth_token");
        
        if (!token) {
          setLoading(false);
          return;
        }
        
        const response = await fetch(`${apiUrl}/api/auth/status`, {
          headers: {
            "Authorization": `Bearer ${token}`,
          },
        });
        
        if (response.ok) {
          const status = await response.json();
          setAuthStatus(status);
        }
      } catch (error) {
        console.error("Failed to fetch auth status:", error);
      } finally {
        setLoading(false);
      }
    };

    if (isAuthenticated) {
      fetchAuthStatus();
    } else {
      setLoading(false);
    }
  }, [isAuthenticated]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#230c49] via-[#0f0a1a] to-[#06070b] text-white flex items-center justify-center">
        <div className="text-white/60">Loading...</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#230c49] via-[#0f0a1a] to-[#06070b] text-white flex items-center justify-center">
        <div className="bg-white/5 rounded-xl p-8 border border-white/20">
          <h1 className="text-2xl font-bold mb-4">Not Authenticated</h1>
          <p className="text-white/60 mb-4">Please log in to view auth status.</p>
          <a href="/" className="text-blue-400 hover:text-blue-300">Go to Login</a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#230c49] via-[#0f0a1a] to-[#06070b] text-white p-8">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-3xl font-bold">Authentication Status</h1>
          <button
            onClick={logout}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
          >
            Logout
          </button>
        </div>

        {authStatus && (
          <div className="space-y-6">
            {/* User Info */}
            <div className="bg-white/5 rounded-xl p-6 border border-white/20">
              <h2 className="text-xl font-semibold mb-4">User Information</h2>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-white/60">Username:</span>
                  <span className="font-mono">{authStatus.user?.username}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/60">Email:</span>
                  <span className="font-mono">{authStatus.user?.email || "N/A"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/60">Name:</span>
                  <span className="font-mono">{authStatus.user?.name || "N/A"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/60">Token Expiry:</span>
                  <span className="font-mono">
                    {authStatus.token_expiry 
                      ? new Date(authStatus.token_expiry).toLocaleString()
                      : "N/A"}
                  </span>
                </div>
              </div>
            </div>

            {/* Groups & Roles */}
            <div className="bg-white/5 rounded-xl p-6 border border-white/20">
              <h2 className="text-xl font-semibold mb-4">Groups & Roles</h2>
              <div className="space-y-3">
                <div>
                  <div className="text-white/60 mb-2">Groups:</div>
                  <div className="flex flex-wrap gap-2">
                    {authStatus.user?.groups?.length > 0 ? (
                      authStatus.user.groups.map((group: string) => (
                        <span
                          key={group}
                          className="px-3 py-1 bg-blue-500/20 border border-blue-500/50 rounded text-sm"
                        >
                          {group}
                        </span>
                      ))
                    ) : (
                      <span className="text-white/40">No groups</span>
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-white/60 mb-2">Roles:</div>
                  <div className="flex flex-wrap gap-2">
                    {authStatus.user?.roles?.length > 0 ? (
                      authStatus.user.roles.map((role: string) => (
                        <span
                          key={role}
                          className="px-3 py-1 bg-purple-500/20 border border-purple-500/50 rounded text-sm"
                        >
                          {role}
                        </span>
                      ))
                    ) : (
                      <span className="text-white/40">No roles</span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Permissions */}
            <div className="bg-white/5 rounded-xl p-6 border border-white/20">
              <h2 className="text-xl font-semibold mb-4">Permissions</h2>
              <div className="flex flex-wrap gap-2">
                {authStatus.user?.permissions?.length > 0 ? (
                  authStatus.user.permissions.map((perm: string) => (
                    <span
                      key={perm}
                      className="px-3 py-1 bg-green-500/20 border border-green-500/50 rounded text-sm"
                    >
                      {perm}
                    </span>
                  ))
                ) : (
                  <span className="text-white/40">No permissions</span>
                )}
              </div>
            </div>

            {/* Access Control */}
            <div className="bg-white/5 rounded-xl p-6 border border-white/20">
              <h2 className="text-xl font-semibold mb-4">Access Control</h2>
              <div className="space-y-3">
                <div>
                  <div className="text-white/60 mb-2">Allowed Models:</div>
                  <div className="flex flex-wrap gap-2">
                    {authStatus.allowed_models?.length > 0 ? (
                      authStatus.allowed_models.map((model: string) => (
                        <span
                          key={model}
                          className="px-3 py-1 bg-yellow-500/20 border border-yellow-500/50 rounded text-sm font-mono"
                        >
                          {model}
                        </span>
                      ))
                    ) : (
                      <span className="text-white/40">No models allowed</span>
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-white/60 mb-2">Allowed Workflows:</div>
                  <div className="flex flex-wrap gap-2">
                    {authStatus.allowed_workflows?.length > 0 ? (
                      authStatus.allowed_workflows.map((workflow: string) => (
                        <span
                          key={workflow}
                          className="px-3 py-1 bg-orange-500/20 border border-orange-500/50 rounded text-sm font-mono"
                        >
                          {workflow}
                        </span>
                      ))
                    ) : (
                      <span className="text-white/40">No workflows allowed</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

