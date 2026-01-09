"use client";

import React, { useState } from "react";
import { MarkdownRenderer } from "./markdown-renderer";

interface ChatMessageProps {
  role: "user" | "assistant";
  content: string;
  reasoning?: string;
  reasoningOnly?: boolean;
  timestamp?: Date;
  metrics?: {
    latency_ms?: number;
    tokens_input?: number;
    tokens_output?: number;
  };
  // Image support
  image?: string; // Base64 encoded image or URL
  imageJobId?: string;
  isImage?: boolean;
}

/**
 * ChatMessage Component
 * 
 * Displays a single chat message (user or assistant).
 * For assistant messages with reasoning:
 * - Shows content in main bubble (green background if content exists)
 * - Shows reasoning in collapsible section (different background)
 * - Shows "reasoning only" badge if no content
 * Shows metrics (latency, tokens) for assistant messages.
 */
export function ChatMessage({ role, content, reasoning, reasoningOnly, timestamp, metrics, image, imageJobId, isImage }: ChatMessageProps) {
  const isUser = role === "user";
  const [showReasoning, setShowReasoning] = useState(false);
  const hasReasoning = Boolean(reasoning);
  
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"} group animate-in fade-in slide-in-from-bottom-4 duration-500`}>
      <div className={`max-w-[85%] flex flex-col gap-3 ${isUser ? "items-end" : "items-start"}`}>
        {/* Image Display */}
        {image && (
          <div className="glass-card p-2 group-hover:border-white/20 transition-all duration-500">
            <img
              src={image.startsWith('data:') ? image : `data:image/png;base64,${image}`}
              alt={content || "Generated image"}
              className="max-w-full h-auto rounded-[1.5rem]"
              style={{ maxHeight: '500px' }}
            />
          </div>
        )}
        
        {/* Main Content Bubble */}
        {content && !isImage && (
          <div
            className={`px-6 py-4 rounded-[2rem] transition-all duration-500 ${
              isUser
                ? "bg-purple-600 text-white shadow-xl shadow-purple-900/20 border border-purple-500/30"
                : "bg-white/[0.03] text-white/90 border border-white/5 backdrop-blur-3xl"
            }`}
          >
            <div className={`text-[15px] leading-relaxed font-light ${isUser ? "font-medium" : ""}`}>
              <MarkdownRenderer content={content} />
            </div>
            
            {!isUser && metrics && (
              <div className="mt-4 pt-3 border-t border-white/5 flex gap-4 text-[10px] font-bold text-white/20 uppercase tracking-widest group-hover:text-white/40 transition-colors">
                {metrics.latency_ms && <span>{metrics.latency_ms}ms</span>}
                {metrics.tokens_output && <span>{metrics.tokens_output} tokens</span>}
              </div>
            )}
          </div>
        )}
        
        {/* Reasoning (Apple Style Collapsible) */}
        {hasReasoning && (
          <div className="w-full glass-card border-white/5 bg-white/[0.01]">
            <button
              onClick={() => setShowReasoning(!showReasoning)}
              className="w-full px-6 py-3 text-left text-[11px] font-bold text-white/30 hover:text-white/60 flex items-center justify-between transition-all"
            >
              <div className="flex items-center gap-2">
                 <div className="w-1.5 h-1.5 bg-purple-500/40 rounded-full"></div>
                 <span className="uppercase tracking-[0.2em]">Reasoning Process</span>
              </div>
              <span className={`transition-transform duration-500 ${showReasoning ? 'rotate-180' : ''}`}>↓</span>
            </button>
            
            {showReasoning && (
              <div className="px-6 pb-6 text-sm font-light leading-relaxed text-white/50 border-t border-white/5 pt-4 animate-in fade-in slide-in-from-top-2">
                <MarkdownRenderer content={reasoning || ''} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

