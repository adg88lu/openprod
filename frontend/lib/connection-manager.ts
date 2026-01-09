/**
 * Connection Manager
 * 
 * Centralized connection state management with logging and retry logic.
 * Tracks API connection status and provides hooks for components to use.
 */

export type ConnectionStatus = "connected" | "disconnected" | "reconnecting" | "unknown";

interface ConnectionState {
  status: ConnectionStatus;
  lastSuccess: number | null;
  lastFailure: number | null;
  failureCount: number;
  lastError: string | null;
}

class ConnectionManager {
  private state: ConnectionState = {
    status: "unknown",
    lastSuccess: null,
    lastFailure: null,
    failureCount: 0,
    lastError: null,
  };

  private listeners: Set<(state: ConnectionState) => void> = new Set();
  private apiUrl: string;
  private healthCheckInterval: NodeJS.Timeout | null = null;
  private readonly HEALTH_CHECK_INTERVAL = 30000; // 30 seconds
  private readonly MAX_FAILURES = 3;
  private readonly RETRY_DELAY = 5000; // 5 seconds

  constructor() {
    this.apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001";
    this.startHealthCheck();
  }

  /**
   * Log connection events with timestamp
   */
  private log(event: string, details?: any) {
    const timestamp = new Date().toISOString();
    const logEntry = {
      timestamp,
      event,
      ...details,
    };
    
    console.log(`[ConnectionManager] ${timestamp} - ${event}`, details || "");
    
    // Store in localStorage for debugging (keep last 50 entries)
    try {
      const logs = JSON.parse(localStorage.getItem("connection_logs") || "[]");
      logs.push(logEntry);
      if (logs.length > 50) {
        logs.shift();
      }
      localStorage.setItem("connection_logs", JSON.stringify(logs));
    } catch (e) {
      // Ignore localStorage errors
    }
  }

  /**
   * Update connection state and notify listeners
   */
  private updateState(updates: Partial<ConnectionState>) {
    const wasConnected = this.state.status === "connected";
    this.state = { ...this.state, ...updates };
    const isConnected = this.state.status === "connected";

    // Log state changes
    if (wasConnected !== isConnected) {
      if (isConnected) {
        this.log("CONNECTED", {
          failureCount: this.state.failureCount,
          timeSinceLastSuccess: this.state.lastSuccess 
            ? Date.now() - this.state.lastSuccess 
            : null,
        });
      } else {
        this.log("DISCONNECTED", {
          failureCount: this.state.failureCount,
          lastError: this.state.lastError,
          timeSinceLastFailure: this.state.lastFailure 
            ? Date.now() - this.state.lastFailure 
            : null,
        });
      }
    }

    // Notify all listeners
    this.listeners.forEach(listener => listener(this.state));
  }

  /**
   * Check API health
   */
  private async checkHealth(): Promise<boolean> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout (increased)

      const startTime = Date.now();
      const healthUrl = `${this.apiUrl}/api/health`;
      
      // Add mode: 'cors' explicitly and credentials
      const response = await fetch(healthUrl, {
        method: "GET",
        signal: controller.signal,
        mode: 'cors',
        credentials: 'include',
        headers: {
          "Content-Type": "application/json",
        },
      });

      clearTimeout(timeoutId);
      const latency = Date.now() - startTime;

      if (response.ok) {
        this.updateState({
          status: "connected",
          lastSuccess: Date.now(),
          failureCount: 0,
          lastError: null,
        });
        return true;
      } else {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
    } catch (error: any) {
      // More detailed error handling
      let errorMessage = error.message || "Connection failed";
      
      // Provide more specific error messages
      if (error.name === "AbortError") {
        errorMessage = "Request timeout - backend may be slow or unreachable";
      } else if (errorMessage.includes("Failed to fetch") || errorMessage.includes("NetworkError")) {
        errorMessage = `Network error - cannot reach ${this.apiUrl}. Check if backend is running.`;
      } else if (errorMessage.includes("CORS")) {
        errorMessage = "CORS error - check backend CORS configuration";
      }
      
      const failureCount = this.state.failureCount + 1;

      this.updateState({
        status: failureCount >= this.MAX_FAILURES ? "disconnected" : "reconnecting",
        lastFailure: Date.now(),
        failureCount,
        lastError: errorMessage,
      });

      this.log("HEALTH_CHECK_FAILED", {
        error: errorMessage,
        errorName: error.name,
        failureCount,
        willRetry: failureCount < this.MAX_FAILURES,
        apiUrl: this.apiUrl,
      });

      return false;
    }
  }

  /**
   * Start periodic health checks
   */
  private startHealthCheck() {
    // Initial check
    this.checkHealth();

    // Then check every HEALTH_CHECK_INTERVAL
    this.healthCheckInterval = setInterval(() => {
      this.checkHealth();
    }, this.HEALTH_CHECK_INTERVAL);
  }

  /**
   * Stop health checks
   */
  public stopHealthCheck() {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
    }
  }

  /**
   * Subscribe to connection state changes
   */
  public subscribe(listener: (state: ConnectionState) => void) {
    this.listeners.add(listener);
    // Immediately call with current state
    listener(this.state);
    
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Get current connection state
   */
  public getState(): ConnectionState {
    return { ...this.state };
  }

  /**
   * Force a health check (for manual refresh)
   */
  public async forceCheck(): Promise<boolean> {
    return this.checkHealth();
  }

  /**
   * Get connection logs (for debugging)
   */
  public getLogs(limit: number = 20): any[] {
    try {
      const logs = JSON.parse(localStorage.getItem("connection_logs") || "[]");
      return logs.slice(-limit);
    } catch {
      return [];
    }
  }
}

// Singleton instance
export const connectionManager = new ConnectionManager();

