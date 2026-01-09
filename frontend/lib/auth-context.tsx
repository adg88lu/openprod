"use client";

import { createContext, useContext, useState, useEffect } from "react";

interface User {
  username: string;
  role: string;
  roles?: string[];
  groups?: string[];
  permissions?: string[];
  email?: string;
  access_level?: string; // 'user', 'developer', 'admin'
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  loading: boolean;
  isAdmin: boolean; // Helper to check if user is admin
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Check for existing token on mount and validate it
  useEffect(() => {
    const checkAuth = async () => {
      const token = localStorage.getItem("auth_token");
      if (token) {
        // Try to validate token by checking license endpoint
        try {
          const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';
          // Check auth status (includes token validation)
      const response = await fetch(`${apiUrl}/api/auth/status`, {
            headers: {
              "Authorization": `Bearer ${token}`,
            },
          });
          
          if (response.ok) {
            // Token is valid, extract user info from auth status
            const authData = await response.json();
            const userData = authData.user || {};
            // Extract access_level from JWT claims if available
            const accessLevel = authData.access_level || userData.access_level || "user";
            setUser({
              username: userData.username || "user",
              role: userData.roles?.[0] || "user",
              roles: userData.roles || ["user"],
              groups: userData.groups || [],
              permissions: userData.permissions || ["chat"],
              email: userData.email,
              access_level: accessLevel
            });
          } else {
            // Token invalid, remove it
            localStorage.removeItem("auth_token");
            setUser(null);
          }
        } catch (err) {
          // If validation fails, clear token
          localStorage.removeItem("auth_token");
          setUser(null);
        }
      }
      setLoading(false);
    };
    
    checkAuth();
  }, []);

  const login = async (username: string, password: string) => {
    setLoading(true);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';
      console.log("Attempting login to:", `${apiUrl}/api/login`);
      
      const response = await fetch(`${apiUrl}/api/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ username, password }),
      });

      console.log("Login response status:", response.status);

      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: "Login failed" }));
        console.error("Login error response:", error);
        
        // Distinguish between 401 (invalid credentials) and 403 (license issue)
        if (response.status === 403) {
          const errorMessage = error.error || "Access forbidden";
          if (errorMessage.toLowerCase().includes("license")) {
            throw new Error("Invalid or expired license. Please contact your administrator.");
          }
          throw new Error(errorMessage || "Access forbidden. License may be invalid or expired.");
        } else if (response.status === 401) {
          throw new Error("Invalid username or password. Please check your credentials.");
        } else {
          throw new Error(error.error || `Login failed: ${response.status}`);
        }
      }

      const data = await response.json();
      console.log("Login successful, user data:", data.user);
      
      // Store token
      if (data.access_token) {
        localStorage.setItem("auth_token", data.access_token);
      }

      // Set user from response (includes groups, roles, permissions)
      const userData = data.user || { username, roles: ["user"] };
      // Extract access_level from response if available
      const accessLevel = data.access_level || userData.access_level || "user";
      setUser({
        username: userData.username || username,
        role: userData.roles?.[0] || userData.role || "user",
        roles: userData.roles || ["user"],
        groups: userData.groups || [],
        permissions: userData.permissions || ["chat"],
        email: userData.email,
        access_level: accessLevel
      });
    } catch (err: any) {
      console.error("Login exception:", err);
      setUser(null);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem("auth_token");
  };

  const isAuthenticated = user !== null;
  const isAdmin = user?.access_level === 'admin' || user?.role === 'admin';

  return (
    <AuthContext.Provider value={{ user, isAuthenticated, login, logout, loading, isAdmin }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
