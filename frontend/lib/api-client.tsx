"use client"

import { useAuth } from "./auth-context"
import { connectionManager } from "./connection-manager"

/**
 * Enhanced API client with connection management and retry logic
 */
export function useApi() {
  const { logout, isAuthenticated } = useAuth()

  const getAuthHeaders = () => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    }
    
    // Add JWT token if authenticated
    if (isAuthenticated) {
      const token = localStorage.getItem("auth_token")
      if (token) {
        headers["Authorization"] = `Bearer ${token}`
      } else {
        // Warn if authenticated but no token
        console.warn("[API] isAuthenticated=true but no auth_token in localStorage - requests will fail")
      }
    } else {
      // Warn if trying to make authenticated request without being logged in
      console.warn("[API] Making request without authentication - some endpoints require login")
    }
    
    return headers
  }

  const handleResponse = async (response: Response, url: string) => {
    // Handle 401 Unauthorized - token expired or invalid credentials
    if (response.status === 401) {
      console.warn("Authentication failed (401), logging out...")
      logout()
      throw new Error("Authentication required. Please log in again.")
    }
    
    // Handle 403 Forbidden - license invalid or expired
    if (response.status === 403) {
      let error: any = { error: "Access forbidden" }
      try {
        error = await response.json()
      } catch (e) {
        // If JSON parsing fails, use default error
      }
      const errorMessage = error.error || error.message || "Access forbidden"
      
      // Check if it's a license error
      if (errorMessage.toLowerCase().includes("license")) {
        throw new Error("Invalid or expired license. Please contact your administrator.")
      }
      
      throw new Error(errorMessage || "Access forbidden. You don't have permission to access this resource.")
    }
    
    // Handle network/server errors
    if (!response.ok) {
      let error: any = { error: "Request failed" }
      try {
        error = await response.json()
      } catch (e) {
        // If JSON parsing fails, try to get text
        try {
          const text = await response.text()
          if (text) {
            error = { error: text }
          }
        } catch (e2) {
          // If text parsing also fails, use default
        }
      }
      
      const errorMessage = error.error || error.message || `Request failed: ${response.status} ${response.statusText}`
      
      // Log disconnection
      if (response.status >= 500 || response.status === 0) {
        console.error(`[API] Connection error on ${url}:`, {
          status: response.status,
          statusText: response.statusText,
          error: errorMessage,
          fullError: error,
          timestamp: new Date().toISOString(),
        })
      }
      
      throw new Error(errorMessage)
    }

    try {
      return await response.json()
    } catch (e) {
      console.error(`[API] Failed to parse JSON response from ${url}:`, e)
      throw new Error("Invalid response format from server")
    }
  }

  /**
   * Fetch with retry logic and timeout
   */
  const fetchWithRetry = async (
    url: string,
    options: RequestInit,
    retries: number = 2,
    timeout: number = 10000
  ): Promise<Response> => {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), timeout)

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      })
      clearTimeout(timeoutId)
      return response
    } catch (error: any) {
      clearTimeout(timeoutId)
      
      // If it's an abort (timeout) or network error, retry
      if ((error.name === "AbortError" || !navigator.onLine) && retries > 0) {
        console.warn(`[API] Retrying ${url} (${retries} retries left)`)
        await new Promise(resolve => setTimeout(resolve, 1000)) // Wait 1s before retry
        return fetchWithRetry(url, options, retries - 1, timeout)
      }
      
      throw error
    }
  }

  const get = async (url: string) => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001"
    const fullUrl = `${apiUrl}${url}`
    
    try {
      const response = await fetchWithRetry(fullUrl, {
        method: "GET",
        headers: getAuthHeaders(),
      }, 1, 8000) // 1 retry, 8s timeout
      
      return handleResponse(response, url)
    } catch (error: any) {
      // Log disconnection
      const errorMessage = error.message || "Failed to fetch"
      console.error(`[API] GET ${url} failed:`, {
        error: errorMessage,
        name: error.name,
        timestamp: new Date().toISOString(),
      })
      
      // Provide user-friendly error messages
      if (error.name === "AbortError") {
        throw new Error("Request timeout - please try again")
      } else if (errorMessage.includes("Failed to fetch") || errorMessage.includes("NetworkError")) {
        // Check if backend is actually reachable
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001"
        throw new Error(`Connection failed - Backend at ${apiUrl} may be unreachable. Please check if the backend is running.`)
      } else {
        throw new Error(errorMessage)
      }
    }
  }

  const post = async (url: string, data?: any) => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001"
    const fullUrl = `${apiUrl}${url}`
    
    const startTime = Date.now()
    const authHeaders = getAuthHeaders()
    const hasAuth = !!authHeaders["Authorization"]
    
    try {
      console.log(`[API] POST ${url} to ${fullUrl}`, {
        hasData: !!data,
        dataSize: data ? JSON.stringify(data).length : 0,
        hasAuth: hasAuth,
        isAuthenticated: isAuthenticated,
        authTokenExists: !!localStorage.getItem("auth_token"),
        model: data?.model,
        headers: { ...authHeaders, Authorization: hasAuth ? "Bearer ***" : "none" } // Don't log full token
      })
      
      // CRITICAL: Warn if no auth token for protected endpoints
      if (!hasAuth && (url.includes('/chat') || url.includes('/llm'))) {
        console.error(`[API] ⚠️ WARNING: No auth token for protected endpoint ${url}! Request will fail with 401.`)
      }
      
      const response = await fetchWithRetry(fullUrl, {
        method: "POST",
        headers: authHeaders,
        body: data ? JSON.stringify(data) : undefined,
      }, 1, 300000) // 1 retry, 300s (5 minutes) timeout for POST - LM Studio can take a long time
      
      console.log(`[API] POST ${url} response:`, {
        status: response.status,
        statusText: response.statusText,
        ok: response.ok,
        hasAuth: hasAuth
      })
      
      // Log auth issues immediately
      if (response.status === 401) {
        console.error(`[API] 401 Unauthorized on ${url} - Token missing or expired`, {
          isAuthenticated,
          hasAuth,
          tokenExists: !!localStorage.getItem("auth_token")
        })
      } else if (response.status === 403) {
        console.error(`[API] 403 Forbidden on ${url} - Permission denied`, {
          isAuthenticated,
          hasAuth,
          tokenExists: !!localStorage.getItem("auth_token")
        })
      }
      
      const latency = Date.now() - startTime
      const result = await handleResponse(response, url)
      
      return result
    } catch (error: any) {
      const latency = Date.now() - startTime
      
      // Better error message extraction
      let errorMessage = "Failed to fetch"
      if (error) {
        if (typeof error === 'string') {
          errorMessage = error
        } else if (error.message) {
          errorMessage = error.message
        } else if (error.error) {
          errorMessage = typeof error.error === 'string' ? error.error : JSON.stringify(error.error)
        } else if (typeof error === 'object') {
          // Try to extract meaningful info from error object
          if (error.response) {
            errorMessage = `HTTP ${error.response.status}: ${error.response.statusText || 'Request failed'}`
          } else {
            errorMessage = error.toString() || JSON.stringify(error)
          }
        }
      }
      
      console.error(`[API] POST ${url} failed:`, {
        error: errorMessage,
        name: error?.name,
        type: typeof error,
        fullError: error,
        latency: `${latency}ms`,
        timestamp: new Date().toISOString(),
      })
      
      // Provide user-friendly error messages
      if (error?.name === "AbortError" || errorMessage.includes("timeout") || errorMessage.includes("aborted")) {
        throw new Error("Request timeout - the model may be taking too long to respond. Please try again.")
      } else if (errorMessage.includes("Failed to fetch") || errorMessage.includes("NetworkError") || errorMessage.includes("Network request failed")) {
        // Check if backend is actually reachable
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001"
        throw new Error(`Cannot connect to backend at ${apiUrl}. Please check if the backend is running.`)
      } else if (errorMessage.includes("401") || errorMessage.includes("Unauthorized")) {
        throw new Error("Authentication failed. Please log in again.")
      } else if (errorMessage.includes("403") || errorMessage.includes("Forbidden")) {
        throw new Error("Access forbidden. You don't have permission to access this resource.")
      } else {
        throw new Error(errorMessage)
      }
    }
  }

  return { get, post }
}
