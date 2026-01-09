"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

/**
 * Main Page - Redirects to /chat if authenticated, /login if not
 */
export default function HomePage() {
  const router = useRouter();
  const { isAuthenticated, loading } = useAuth();

  useEffect(() => {
    if (!loading) {
      if (isAuthenticated) {
        router.push("/chat");
      } else {
        router.push("/login");
      }
    }
  }, [isAuthenticated, loading, router]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#230c49] via-[#0f0a1a] to-[#06070b] text-white flex items-center justify-center">
      <div className="text-center">
        <div className="text-lg">Loading...</div>
      </div>
    </div>
  );
}
