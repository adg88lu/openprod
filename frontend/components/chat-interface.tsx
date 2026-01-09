"use client";

import React, { useState, useRef, useEffect } from "react";
import { useApi } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { ChatMessage } from "./chat-message";
import { ModelSelector } from "./model-selector";
import { ChatAccessBar } from "./chat-access-bar";

import { Brain, Settings, FileCode, Send } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Message Interface
 * 
 * Repräsentiert eine einzelne Chat-Nachricht mit:
 * - role: "user" oder "assistant" (wer hat die Nachricht gesendet)
 * - content: Der Nachrichtentext
 * - timestamp: Wann wurde die Nachricht gesendet
 * - metrics: Metriken für Assistant-Nachrichten (Latenz, Tokens)
 */
interface Message {
  role: "user" | "assistant";
  content: string;
  reasoning?: string;
  reasoningOnly?: boolean;
  timestamp: Date;
  metrics?: {
    latency_ms?: number;
    tokens_input?: number;
    tokens_output?: number;
  };
  // Image support
  image?: string; // Base64 encoded image or URL
  imageJobId?: string; // Job ID for generated images
  isImage?: boolean; // Flag to indicate this is an image message
}

/**
 * ChatInterface Component
 * 
 * Haupt-Chat-Interface für die Kommunikation mit LM Studio.
 * 
 * Features:
 * - Zeigt Konversations-Historie (User + Assistant Nachrichten)
 * - Eingabefeld für neue Nachrichten
 * - Automatisches Scrollen zu neuesten Nachrichten
 * - Metriken-Anzeige (Latenz, Tokens) für jede Assistant-Antwort
 * - Error-Handling mit visuellen Fehlermeldungen
 * - Loading-States während Requests
 * 
 * Ablauf beim Senden einer Nachricht:
 * 1. User tippt Nachricht und drückt Enter oder klickt "Send"
 * 2. Nachricht wird zu Messages-Array hinzugefügt (sofortiges Feedback)
 * 3. POST-Request an /api/llm/chat mit gesamter Konversations-Historie
 * 4. Backend leitet Request an LM Studio weiter
 * 5. Response wird geparst und als Assistant-Nachricht angezeigt
 * 6. Metriken werden an Parent-Component weitergegeben (für Sidebar)
 * 
 * @param onMetricsUpdate - Callback-Funktion, die mit Metriken aufgerufen wird
 *                          Wird verwendet um Metriken in Sidebar anzuzeigen
 * @param selectedModel - Ausgewähltes Model-ID (z.B. "openai/gpt-oss-20b")
 *                        Wird für Chat-Requests verwendet
 */
export function ChatInterface({ 
  onMetricsUpdate, 
  selectedModel: propSelectedModel,
  onModelSelect,
  isDeveloperMode = false,
  conversationId: propConversationId,
  onConversationChange
}: { 
  onMetricsUpdate?: (metrics: any) => void;
  selectedModel?: string | null;
  onModelSelect?: (modelId: string) => void;
  isDeveloperMode?: boolean;
  conversationId?: string | null;
  onConversationChange?: (conversationId: string | null) => void;
}) {
  // Use prop if provided
  const selectedModel = propSelectedModel;
  
  // State für alle Chat-Nachrichten (Konversations-Historie)
  // Wird beim Senden erweitert, bleibt über Session erhalten
  // WICHTIG: Wird aus Backend-Datenbank geladen beim Mount (für Persistenz + Audit)
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(propConversationId || null);
  
  // Ref for textarea to ensure focus
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  
  // Sync conversationId with prop and reset when null
  useEffect(() => {
    if (propConversationId !== undefined) {
      setConversationId(propConversationId);
      // If conversationId is null (new chat), clear messages and input
      if (propConversationId === null) {
        setMessages([]);
        setInput("");
        setError(null);
        setLoading(false);
        setMessageQueue([]);
        // Focus textarea after clearing - simplified to reduce CPU load
        setTimeout(() => {
          if (textareaRef.current) {
            textareaRef.current.focus();
            textareaRef.current.setSelectionRange(0, 0);
          }
        }, 100); // Reduced timeout and removed nested timeouts
      }
    }
  }, [propConversationId]);
  
  // Chat-Parameter State (für LM Studio Parity)
  const [temperature, setTemperature] = useState(0.7);
  const [maxTokens, setMaxTokens] = useState(-1); // Default: -1 (unbegrenzt)
  const [systemPrompt, setSystemPrompt] = useState("");
  
  // File path state for document context
  const [filePath, setFilePath] = useState("");
  const [fileMetadata, setFileMetadata] = useState<{
    path: string;
    size: number;
    truncated: boolean;
    is_binary: boolean;
  } | null>(null);
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  
  // State für Input-Feld (was der User gerade tippt)
  const [input, setInput] = useState("");
  
  // Loading-State: true während Request läuft
  // Verhindert mehrfaches Senden und zeigt Loading-Indikator
  const [loading, setLoading] = useState(false);
  
  // Message Queue: Warteschlange für Nachrichten während das Modell denkt
  const [messageQueue, setMessageQueue] = useState<string[]>([]);
  
  // Error-State: Fehlermeldung falls Request fehlschlägt
  // Wird als Banner über Input-Feld angezeigt
  const [error, setError] = useState<string | null>(null);
  
  // Ref für automatisches Scrollen
  // Wird verwendet um nach neuen Nachrichten automatisch nach unten zu scrollen
  const messagesEndRef = useRef<HTMLDivElement>(null);
  // Ref für System Prompt Textarea (auto-resize)
  const systemPromptRef = useRef<HTMLTextAreaElement>(null);
  
  // API-Client für Backend-Kommunikation
  // post() sendet POST-Requests an Backend-Endpoints
  const { post, get } = useApi();
  const { isAuthenticated } = useAuth();
  
  // Prüfe ob LM Studio aktiv ist
  const [lmStudioActive, setLmStudioActive] = useState(false);
  
  useEffect(() => {
    // Prüfe localStorage ob LM Studio aktiv ist
    const active = localStorage.getItem("lm_studio_active") === "true";
    setLmStudioActive(active);
    
    // Höre auf Änderungen (wenn API Manager LM Studio aktiviert)
    // REDUCED: Check every 5 seconds instead of every 1 second to reduce CPU load
    const interval = setInterval(() => {
      const newActive = localStorage.getItem("lm_studio_active") === "true";
      if (newActive !== lmStudioActive) {
        setLmStudioActive(newActive);
      }
    }, 5000); // Reduced from 1000ms to 5000ms
    
    return () => clearInterval(interval);
  }, [lmStudioActive]);
  
  const getRef = useRef(get);
  useEffect(() => {
    getRef.current = get;
  }, [get]);

  const onConversationChangeRef = useRef(onConversationChange);
  useEffect(() => {
    onConversationChangeRef.current = onConversationChange;
  }, [onConversationChange]);

  // Load conversation history from backend on mount or when conversationId changes
  useEffect(() => {
    const loadConversation = async () => {
      if (!isAuthenticated) return;
      
      // If conversationId is null, clear everything immediately and focus textarea
      if (conversationId === null) {
        setMessages([]);
        setInput("");
        setError(null);
        setLoading(false);
        setMessageQueue([]);
        // Focus textarea after clearing - use longer timeout to ensure DOM is ready
        setTimeout(() => {
          if (textareaRef.current) {
            textareaRef.current.focus();
            textareaRef.current.click(); // Also click to ensure it's active
            // Force selection to ensure it's editable
            textareaRef.current.setSelectionRange(0, 0);
          }
        }, 300);
        return;
      }
      
      try {
        let response;
        if (conversationId) {
          // Load specific conversation
          response = await getRef.current(`/api/chats?conversation_id=${conversationId}`);
        } else {
          // Load latest conversation for authenticated user
          response = await getRef.current("/api/chats");
        }
        
        if (response.messages && Array.isArray(response.messages) && response.messages.length > 0) {
          // Convert database messages to Message format
          const loadedMessages: Message[] = response.messages.map((msg: any) => ({
            role: msg.role,
            content: msg.content || "",
            reasoning: msg.reasoning || undefined,
            reasoningOnly: Boolean(msg.reasoning && !msg.content),
            timestamp: new Date(msg.timestamp),
            metrics: msg.latency_ms ? {
              latency_ms: msg.latency_ms,
              tokens_input: msg.tokens_input,
              tokens_output: msg.tokens_output,
            } : undefined,
          }));
          
          setMessages(loadedMessages);
          if (response.conversation_id) {
            setConversationId(response.conversation_id);
            onConversationChangeRef.current?.(response.conversation_id);
          }
          if (response.system_prompt) {
            setSystemPrompt(response.system_prompt);
          }
          if (response.temperature !== undefined) {
            setTemperature(response.temperature);
          }
          if (response.max_tokens !== undefined) {
            setMaxTokens(response.max_tokens);
          }
          // Focus textarea after loading conversation
          setTimeout(() => {
            if (textareaRef.current) {
              textareaRef.current.focus();
              textareaRef.current.setSelectionRange(0, 0);
            }
          }, 200);
        } else {
          // No conversation found - start fresh
          setMessages([]);
          setInput("");
          setError(null);
          if (!conversationId) {
            setConversationId(null);
            onConversationChangeRef.current?.(null);
          }
          // Focus textarea
          setTimeout(() => {
            if (textareaRef.current) {
              textareaRef.current.focus();
              textareaRef.current.setSelectionRange(0, 0);
            }
          }, 200);
        }
      } catch (e) {
        console.error("Failed to load conversation from backend:", e);
        // Start with empty conversation if loading fails
        setMessages([]);
        setInput("");
        setError(null);
        if (!conversationId) {
          setConversationId(null);
          onConversationChangeRef.current?.(null);
        }
        // Focus textarea even on error
        setTimeout(() => {
          if (textareaRef.current) {
            textareaRef.current.focus();
            textareaRef.current.setSelectionRange(0, 0);
          }
        }, 200);
      }
    };
    
    loadConversation();
  }, [isAuthenticated, conversationId]);
  
  // Persistiere Chat-Historie in localStorage bei jeder Änderung (Fallback)
  useEffect(() => {
    try {
      localStorage.setItem("chat_history", JSON.stringify(messages));
    } catch (e) {
      console.error("Failed to save chat history:", e);
    }
  }, [messages]);
  
  // Lade Chat-Parameter aus localStorage beim Mount
  useEffect(() => {
    try {
      const savedTemp = localStorage.getItem("chat_temperature");
      if (savedTemp) setTemperature(parseFloat(savedTemp));
      
      const savedMaxTokens = localStorage.getItem("chat_max_tokens");
      if (savedMaxTokens) setMaxTokens(parseInt(savedMaxTokens, 10));
      
      const savedSystemPrompt = localStorage.getItem("chat_system_prompt");
      if (savedSystemPrompt) setSystemPrompt(savedSystemPrompt);
    } catch (e) {
      console.error("Failed to load chat parameters:", e);
    }
  }, []);
  
  // Speichere Chat-Parameter in localStorage bei Änderung
  useEffect(() => {
    localStorage.setItem("chat_temperature", temperature.toString());
  }, [temperature]);
  
  useEffect(() => {
    localStorage.setItem("chat_max_tokens", maxTokens.toString());
  }, [maxTokens]);
  
  useEffect(() => {
    localStorage.setItem("chat_system_prompt", systemPrompt);
  }, [systemPrompt]);

  // Auto-resize System Prompt Textarea
  useEffect(() => {
    if (systemPromptRef.current) {
      systemPromptRef.current.style.height = 'auto';
      systemPromptRef.current.style.height = `${systemPromptRef.current.scrollHeight}px`;
    }
  }, [systemPrompt]);

  /**
   * Automatisches Scrollen zu neuesten Nachrichten
   * 
   * Wird ausgeführt wenn:
   * - Neue Nachricht hinzugefügt wird (User oder Assistant)
   * - Messages-Array sich ändert
   * 
   * Verwendet smooth scrolling für bessere UX.
   */
  useEffect(() => {
    // Use requestAnimationFrame for smoother scrolling
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    });
  }, [messages]);

  /**
   * Load file content from path
   */
  const loadFileContent = async () => {
    if (!filePath.trim()) {
      setFileError("Please enter a file path");
      return;
    }
    
    setFileLoading(true);
    setFileError(null);
    
    try {
      const response = await post("/api/documents/read", { path: filePath.trim() });
      
      if (response.error) {
        setFileError(response.error);
        setFileMetadata(null);
      } else {
        // Store only metadata, not full content
        setFileMetadata({
          path: response.path || filePath.trim(),
          size: response.size || 0,
          truncated: response.truncated || false,
          is_binary: response.is_binary || false
        });
        setFileError(null);
      }
    } catch (err: any) {
      setFileError(err.message || "Failed to load file");
      setFileMetadata(null);
    } finally {
      setFileLoading(false);
    }
  };
  
  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
  };

  /**
   * Verarbeitet eine Nachricht (intern, wird von sendMessage oder Queue aufgerufen)
   */
  const processMessage = async (messageContent: string, currentMessages: Message[]) => {
    console.log("🎯 processMessage START:", { messageContent, selectedModel });
    
    // Check if this is an image generation request
    const isImageRequest = messageContent.trim().startsWith("/image") || messageContent.trim().startsWith("/img");
    
    if (isImageRequest) {
      // Extract prompt (remove /image prefix)
      const imagePrompt = messageContent.replace(/^\/image\s*/i, "").replace(/^\/img\s*/i, "").trim();
      
      if (!imagePrompt) {
        setError("Please provide a prompt for image generation. Usage: /image <your prompt>");
        return;
      }
      
      // User message
      const userMessage: Message = {
        role: "user",
        content: `Generate image: ${imagePrompt}`,
        timestamp: new Date(),
      };
      
      setMessages((prev) => [...prev, userMessage]);
      setLoading(true);
      setError(null);
      
      try {
        // Call image generation endpoint
        const response = await post("/api/image/generate", {
          prompt: imagePrompt,
          steps: 20,
          width: 512,
          height: 512,
        });
        
        if (response.images && response.images.length > 0) {
          // Display generated image
          const imageMessage: Message = {
            role: "assistant",
            content: `Generated image: ${imagePrompt}`,
            image: response.images[0],
            imageJobId: response.job_id,
            isImage: true,
            timestamp: new Date(),
            metrics: {
              latency_ms: (response.generation_time || 0) * 1000,
            }
          };
          
          setMessages((prev) => [...prev, imageMessage]);
          
          // Update metrics
          if (onMetricsUpdate) {
            onMetricsUpdate({
              latency_ms: (response.generation_time || 0) * 1000,
              model_used: response.model_id,
            });
          }
        } else {
          throw new Error("No image generated");
        }
      } catch (err: any) {
        console.error("Image generation error:", err);
        setError(err?.message || "Failed to generate image");
        const errorMessage: Message = {
          role: "assistant",
          content: `Error: ${err?.message || "Failed to generate image"}`,
          timestamp: new Date(),
        };
        setMessages((prev) => [...prev, errorMessage]);
      } finally {
        setLoading(false);
      }
      
      return;
    }
    
    // Check if model is selected
    if (!selectedModel) {
      setError("Please select a model from the dropdown first.");
      return;
    }

    // User-Nachricht erstellen
    const userMessage: Message = {
      role: "user",
      content: messageContent.trim(),
      timestamp: new Date(),
    };

    // SOFORT zu Messages hinzufügen (optimistic update) - für flüssige UI
    // Use functional update to ensure we have the latest state
    setMessages((prev) => {
      // Check if this message is already in the array (avoid duplicates)
      const isDuplicate = prev.some(
        (msg) => msg.role === "user" && 
                 msg.content === userMessage.content && 
                 Math.abs(msg.timestamp.getTime() - userMessage.timestamp.getTime()) < 1000
      );
      if (isDuplicate) {
        return prev;
      }
      return [...prev, userMessage];
    });
    
    // Dispatch event for timeline
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('chat-request'));
    }
    
    // Loading-State aktivieren (nachdem Message hinzugefügt wurde)
    setLoading(true);
    
    // Error-State zurücksetzen
    setError(null);
    
    // Force scroll to bottom immediately after adding user message
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 50);

    console.log("🚀 processMessage called:", { 
      messageContent: userMessage.content,
      selectedModel,
      conversationId,
      currentMessagesCount: currentMessages.length
    });
    
    try {
      // Load conversation history from backend if conversation_id exists
      let conversationHistory: Message[] = currentMessages;
      if (conversationId) {
        try {
          const convResponse = await getRef.current(`/api/chats?conversation_id=${conversationId}`);
          if (convResponse?.messages && Array.isArray(convResponse.messages)) {
            // Use backend conversation history (more complete)
            conversationHistory = convResponse.messages.map((msg: any) => ({
              role: msg.role,
              content: msg.content || "",
              timestamp: new Date(msg.timestamp),
            }));
          }
        } catch (e) {
          console.warn("Failed to load conversation history, using local messages:", e);
          // Fallback to current messages
        }
      }
      
      // Konversations-Historie für API vorbereiten (inkl. neuer User-Nachricht)
      const apiMessages = [
        ...conversationHistory.map((m) => ({ role: m.role, content: m.content })),
        { role: "user", content: userMessage.content },
      ];

      const requestPayload = {
        messages: apiMessages,
        model: selectedModel || undefined,
        model_port: localStorage.getItem("selected_model_port") ? parseInt(localStorage.getItem("selected_model_port") || "0") : undefined,
        temperature: temperature,
        max_tokens: maxTokens,
        system_prompt: systemPrompt || undefined,
        conversation_id: conversationId || undefined,
        document_path: filePath && filePath.trim() ? filePath.trim() : undefined,
        source: "chat-interface",
        stream: false
      };
      
      console.log("📤 Sending chat request:", { 
        model: selectedModel,
        messages: apiMessages.length,
        payload: requestPayload,
        apiUrl: process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001"
      });
      
      let response;
      try {
        response = await post("/api/llm/chat", requestPayload);
        console.log("📥 Received response:", { 
          has_choices: !!response.choices, 
          content: response.choices?.[0]?.message?.content,
          has_error: !!response.error,
          error: response.error,
          full_response: response
        });
      } catch (error: any) {
        // Better error logging
        let errorMsg = "Unknown error";
        if (error) {
          if (typeof error === 'string') {
            errorMsg = error;
          } else if (error.message) {
            errorMsg = error.message;
          } else if (error.error) {
            errorMsg = typeof error.error === 'string' ? error.error : JSON.stringify(error.error);
          } else if (typeof error === 'object') {
            errorMsg = error.toString() || JSON.stringify(error);
          }
        }
        
        // CRITICAL: Better error extraction to avoid [object Object]
        let displayError = errorMsg;
        if (error?.response) {
          try {
            const errorData = await error.response.json().catch(() => ({}));
            displayError = errorData.error || errorData.message || errorMsg;
          } catch (e) {
            displayError = errorMsg;
          }
        }
        
        console.error("❌ POST request failed:", {
          error: errorMsg,
          displayError: displayError,
          error_name: error?.name,
          error_type: typeof error,
          full_error: error,
          stack: error?.stack,
          model: selectedModel,
          payload: requestPayload
        });
        // CRITICAL: Better error extraction for [object Object] errors
        let finalError = displayError || errorMsg;
        if (error?.response) {
          try {
            const errorData = await error.response.json().catch(() => ({}));
            finalError = errorData.error || errorData.message || finalError;
          } catch (e) {
            // Ignore JSON parse errors
          }
        }
        
        setError(finalError || errorMsg);
        return; // Don't continue if request failed
      }

      // Prüfen ob Response einen Error enthält
      if (response.error) {
        let errorMessage = response.error;
        // Remove LM Studio references
        errorMessage = errorMessage.replace(/LM Studio/gi, "model service");
        if (errorMessage.includes("No model loaded") || errorMessage.includes("no model")) {
          errorMessage = "No model loaded. Please load a model first.";
        }
        // Check if model is still loading
        if (errorMessage.includes("loading") || errorMessage.includes("starting")) {
          errorMessage = "Model is still loading. Please wait a moment and try again.";
        }
        throw new Error(errorMessage);
      }
      
      // Handle OpenAI-compatible format (choices[].message.content)
      // Backend returns OpenAI format: {choices: [{message: {content: "..."}}]}
      let content: string | null = null;
      let reasoning: string | null = null;
      const reasoningOnly = false;
      
      // CRITICAL: Check for OpenAI format first (choices[].message.content)
      if (response.choices && Array.isArray(response.choices) && response.choices.length > 0) {
        const choice = response.choices[0];
        if (choice.message) {
          content = choice.message.content || choice.message.text || '';
          reasoning = choice.message.reasoning; // If present
        }
      }
      
      // Fallback to legacy format
      if (!content) {
        content = response.content || response.answer || '';
        reasoning = response.reasoning;
      }
      
      // CRITICAL: Log what we extracted
      console.log("📥 Extracted from response:", {
        has_choices: !!response.choices,
        content_length: content ? content.length : 0,
        content_preview: content ? content.substring(0, 50) : 'EMPTY',
        has_reasoning: !!reasoning
      });
      
      // ALWAYS keep reasoning separate - don't merge it into content
      // If we only have reasoning, show it as reasoning-only message
      const hasContent = Boolean(content && content.trim());
      const hasReasoning = Boolean(reasoning);
      
      if (!hasContent && !hasReasoning) {
        console.error("❌ No content extracted from response:", response);
        throw new Error("No response from model. Please check if a model is loaded.");
      }

      // Assistant-Nachricht erstellen
      // reasoningOnly is true if we have reasoning but no content
      // If we have no content and no reasoning, use a fallback message
      const finalContent = content || (hasReasoning ? "" : "No response received from model.");
      
      const assistantMessage: Message = {
        role: "assistant",
        content: finalContent, // Always set content (empty string if only reasoning)
        reasoning: reasoning || undefined,
        reasoningOnly: hasReasoning && !hasContent, // Show warning if only reasoning, no content
        timestamp: new Date(),
        metrics: {
          latency_ms: response.latency_ms || response.latency_ms,
          tokens_input: response.usage?.prompt_tokens || response.usage?.prompt_tokens,
          tokens_output: response.usage?.completion_tokens || response.usage?.completion_tokens,
        },
      };

      // Conversation ID speichern
      if (response.conversation_id) {
        setConversationId(response.conversation_id);
        onConversationChangeRef.current?.(response.conversation_id);
      }
      
      // Assistant-Nachricht zu Messages hinzufügen
      // Use functional update to ensure we have the latest state
      setMessages((prev) => {
        // Remove any temporary loading messages if they exist
        const filtered = prev.filter((msg) => !(msg.role === "assistant" && msg.content === "Thinking..."));
        return [...filtered, assistantMessage];
      });
      
      // Force scroll to bottom after assistant message
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 50);
      
      // Metriken an Parent-Component weitergeben
      if (onMetricsUpdate) {
        onMetricsUpdate({
          latency_ms: response.latency_ms,
          tokens_input: response.usage?.prompt_tokens,
          tokens_output: response.usage?.completion_tokens,
          model_used: response.model,
          total_tokens: response.usage?.total_tokens,
        });
      }
    } catch (err: any) {
      // Error-Handling - besser formatieren
      console.error("❌ Chat error:", err);
      
      // Fehlermeldung richtig extrahieren
      let errorMessage = "Failed to send message";
      if (err) {
        if (typeof err === 'string') {
          errorMessage = err;
        } else if (err.message) {
          errorMessage = err.message;
        } else if (err.error) {
          errorMessage = typeof err.error === 'string' ? err.error : JSON.stringify(err.error);
        } else if (typeof err === 'object') {
          errorMessage = JSON.stringify(err);
        }
      }
      
      // User-friendly error messages
      if (errorMessage.includes("Failed to fetch") || errorMessage.includes("NetworkError") || errorMessage.includes("Connection failed")) {
        errorMessage = "Cannot connect to backend. Please check if the backend is running at http://localhost:5001";
      } else if (errorMessage.includes("timeout") || errorMessage.includes("AbortError")) {
        errorMessage = "Request timeout - the model may be taking too long to respond. Please try again.";
      } else if (errorMessage.includes("401") || errorMessage.includes("Authentication")) {
        errorMessage = "Authentication failed. Please log in again.";
      } else if (errorMessage.includes("403") || errorMessage.includes("forbidden")) {
        errorMessage = "Access forbidden. You don't have permission to use this feature.";
      }
      
      setError(errorMessage);
      const errorMsg: Message = {
        role: "assistant",
        content: `Error: ${errorMessage}`,
        timestamp: new Date(),
        reasoningOnly: true,
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      // Loading-State deaktivieren
      setLoading(false);
    }
  };

  // Verarbeite Queue wenn loading false wird
  useEffect(() => {
    if (!loading && messageQueue.length > 0) {
      const nextMessage = messageQueue[0];
      setMessageQueue((prev) => prev.slice(1));
      // Kurze Verzögerung bevor nächste Nachricht verarbeitet wird
      setTimeout(() => {
        setMessages((currentMsgs) => {
          processMessage(nextMessage, currentMsgs);
          return currentMsgs;
        });
      }, 100);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, messageQueue.length]);

  /**
   * Sendet eine Nachricht an LM Studio oder fügt sie zur Queue hinzu
   * 
   * Wenn das Modell noch denkt (loading), wird die Nachricht zur Queue hinzugefügt.
   * Andernfalls wird sie sofort verarbeitet.
   */
  const sendMessage = async () => {
    // Validierung: Input muss vorhanden sein
    if (!input.trim()) return;
    
    const messageContent = input.trim();
    
    // Input-Feld leeren
    setInput("");
    
    // Wenn bereits eine Nachricht verarbeitet wird, zur Queue hinzufügen
    if (loading) {
      setMessageQueue((prev) => [...prev, messageContent]);
      return;
    }
    
    // Andernfalls sofort verarbeiten
    processMessage(messageContent, messages);
  };

  /**
   * Keyboard-Handler für Input-Feld
   * 
   * Enter-Taste sendet Nachricht (wenn nicht leer)
   * Shift+Enter erzeugt neue Zeile (Standard-Verhalten)
   * 
   * @param e - Keyboard-Event
   */
  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault(); // Verhindert Standard-Verhalten (neue Zeile)
      sendMessage();
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#050505]/50 relative">
      <div className="flex-1 overflow-y-auto no-scrollbar p-6 space-y-8 pb-32" style={{ scrollbarWidth: 'none' }}>
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full -mt-20">
            <div className="w-16 h-16 bg-purple-500/10 rounded-[2rem] flex items-center justify-center border border-purple-500/20 mb-6">
              <Brain className="h-8 w-8 text-purple-300" />
            </div>
            <h1 className="text-2xl font-medium text-white/90 tracking-tight mb-2">LB danton Orchestrator</h1>
            <p className="text-sm text-white/40 max-w-sm text-center font-light leading-relaxed">
              {selectedModel ? (
                <>Ready with <span className="text-purple-300">{selectedModel}</span>. How can I assist you today?</>
              ) : (
                <>Please select a model from the intelligence selector above to begin.</>
              )}
            </p>
          </div>
        )}
        
        <div className="max-w-4xl mx-auto w-full space-y-8">
          {messages.map((msg, idx) => (
            <ChatMessage
              key={`${msg.role}-${idx}`}
              role={msg.role}
              content={msg.content}
              reasoning={msg.reasoning}
              reasoningOnly={msg.reasoningOnly}
              timestamp={msg.timestamp}
              metrics={msg.metrics}
            />
          ))}
          
          {loading && (
            <div className="flex justify-start">
              <div className="bg-white/[0.03] backdrop-blur-xl rounded-[2rem] px-6 py-4 border border-white/5 shadow-2xl">
                <div className="flex items-center gap-3">
                  <div className="flex gap-1">
                    <div className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                    <div className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                    <div className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-bounce"></div>
                  </div>
                  <span className="text-xs font-medium text-white/30 uppercase tracking-widest">Orchestrating</span>
                </div>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
      </div>

      {error && (
        <div className="absolute bottom-28 left-0 right-0 z-[60] px-8">
          <div className="mx-auto max-w-2xl w-full">
            <div className="px-6 py-3 bg-red-500/10 border border-red-500/20 rounded-[1.5rem] text-red-300 text-xs flex items-center gap-3 backdrop-blur-xl shadow-2xl">
              <div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse"></div>
              <span className="flex-1 font-medium">{error}</span>
            </div>
          </div>
        </div>
      )}

      {/* Modern GPT-style Input Area - Anchored to bottom */}
      <div className="absolute bottom-0 left-0 right-0 p-8 pt-0 z-50 bg-gradient-to-t from-[#050505] via-[#050505]/80 to-transparent">
        <div className="max-w-3xl mx-auto relative group">
          <div className="absolute inset-0 bg-purple-500/5 blur-2xl rounded-[3rem] opacity-0 group-focus-within:opacity-100 transition-opacity duration-1000"></div>
          <div className="relative glass border-white/[0.08] rounded-[2.5rem] p-2 flex flex-col gap-2 transition-all duration-500 group-focus-within:border-white/15 group-focus-within:bg-white/[0.05] shadow-[0_-10px_40px_rgba(0,0,0,0.5)]">
            
            {/* Context/Param bar */}
            <div className="flex items-center justify-between px-4 py-1 border-b border-white/5">
               <div className="flex items-center gap-4">
                  <details className="group/details">
                    <summary className="list-none cursor-pointer flex items-center gap-2 text-[10px] font-bold text-white/20 uppercase tracking-[0.2em] hover:text-white/40 transition-colors">
                      <Settings className="h-3 w-3" />
                      Parameters
                    </summary>
                    <div className="absolute bottom-full left-0 mb-4 p-6 bg-[#0a0a0a] backdrop-blur-3xl border border-white/10 rounded-[2rem] shadow-2xl w-80 space-y-6 animate-in fade-in slide-in-from-bottom-2">
                       <div className="space-y-3">
                          <div className="flex justify-between items-center">
                            <span className="text-[10px] font-bold text-white/40 uppercase tracking-widest">Temperature</span>
                            <span className="text-xs font-medium text-purple-300">{temperature.toFixed(1)}</span>
                          </div>
                          <input type="range" min="0" max="2" step="0.1" value={temperature} onChange={(e) => setTemperature(parseFloat(e.target.value))} className="w-full accent-purple-500" />
                       </div>
                       <div className="space-y-3">
                          <div className="flex justify-between items-center">
                            <span className="text-[10px] font-bold text-white/40 uppercase tracking-widest">Context Window</span>
                            <span className="text-xs font-medium text-purple-300">{maxTokens === -1 ? "Unlimited" : maxTokens}</span>
                          </div>
                          <input type="number" value={maxTokens} onChange={(e) => setMaxTokens(parseInt(e.target.value))} className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs outline-none focus:border-purple-500/50" />
                       </div>
                    </div>
                  </details>

                  <details className="group/details">
                    <summary className="list-none cursor-pointer flex items-center gap-2 text-[10px] font-bold text-white/20 uppercase tracking-[0.2em] hover:text-white/40 transition-colors">
                      <FileCode className="h-3 w-3" />
                      Context Path
                    </summary>
                    <div className="absolute bottom-full left-0 mb-4 p-4 bg-[#0a0a0a] backdrop-blur-3xl border border-white/10 rounded-[2rem] shadow-2xl w-96 animate-in fade-in slide-in-from-bottom-2">
                       <div className="flex gap-2">
                          <input 
                            type="text" 
                            value={filePath} 
                            onChange={(e) => setFilePath(e.target.value)} 
                            placeholder="File/folder path..." 
                            className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-xs outline-none focus:border-purple-500/50"
                          />
                          <Button onClick={loadFileContent} size="sm" className="bg-purple-600 rounded-xl">Load</Button>
                       </div>
                       {fileMetadata && <p className="mt-2 text-[10px] text-green-400/70 font-medium">✓ Context Loaded: {fileMetadata.path}</p>}
                    </div>
                  </details>
               </div>
               
               <div className="flex items-center gap-3">
                 <ModelSelector onModelSelect={onModelSelect} />
                 
                 {selectedModel && (
                   <div className="flex items-center gap-2 px-3 py-1 bg-purple-500/10 rounded-full border border-purple-500/20">
                      <div className="w-1 h-1 bg-purple-400 rounded-full animate-pulse"></div>
                      <span className="text-[9px] font-bold text-purple-300 uppercase tracking-widest">{selectedModel}</span>
                   </div>
                 )}
               </div>
            </div>

            <div className="flex items-end gap-3 px-2 pb-2">
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="Ask LB danton..."
                className="flex-1 bg-transparent border-none text-white/90 placeholder:text-white/20 resize-none px-4 py-3 text-sm outline-none font-light leading-relaxed min-h-[50px] max-h-[300px]"
                rows={1}
              />
              <Button
                onClick={sendMessage}
                disabled={!input.trim() || loading}
                className={`h-12 w-12 rounded-[1.5rem] transition-all duration-500 flex-shrink-0 ${
                  input.trim() ? 'bg-purple-600 hover:bg-purple-500 shadow-lg shadow-purple-900/30' : 'bg-white/5 text-white/10'
                }`}
              >
                <Send className="h-5 w-5" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
