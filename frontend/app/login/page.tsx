"use client";

import { LoginForm } from "@/components/login-form";

/**
 * Login Page
 * 
 * Dedicated login page for user authentication.
 */
export default function LoginPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#230c49] via-[#0f0a1a] to-[#06070b]">
      <LoginForm />
    </div>
  );
}

