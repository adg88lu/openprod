"use client";

import React, { useState, useEffect, useRef } from "react";
import { useApi } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";

interface Conversation {
  conversation_id: string;
  user_id: string;
  created_at: string;
  updated_at: string;
  title?: string;
  model?: string;
}

interface ChatAccessBarProps {
  currentConversationId: string | null;
  onConversationSelect: (conversationId: string) => void;
  onNewConversation: () => void;
}

/**
 * Chat Access Bar Component
 * 
 * Small thin box above chat input showing:
 * - Current access status
 * - Previous chats (if no conversation loaded)
 * - Conversation browser with access control
 * - Admin: Filter by user
 */
export function ChatAccessBar({
  currentConversationId,
  onConversationSelect,
  onNewConversation
}: ChatAccessBarProps) {
  const { get } = useApi();
  const { user, isAdmin } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [filterUserId, setFilterUserId] = useState<string>("");
  const [availableUsers, setAvailableUsers] = useState<string[]>([]);
  
  const containerRef = useRef<HTMLDivElement>(null);
  
  const toggleDropdown = () => {
    setIsOpen((prev) => !prev);
  };
  
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        isOpen &&
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  // Load conversations
  const loadConversations = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.append('limit', '20');
      if (isAdmin && filterUserId) {
        params.append('user_id', filterUserId);
      }
      
      const response = await get(`/api/chats/list?${params.toString()}`);
      setConversations(response.conversations || []);
      
      // If admin, also get list of available users
      if (isAdmin && response.conversations) {
        const users = Array.from(new Set(response.conversations.map((c: Conversation) => c.user_id)));
        setAvailableUsers(users);
      }
    } catch (err) {
      console.error("Failed to load conversations:", err);
      setConversations([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConversations();
  }, [filterUserId, isAdmin]);
  
  // Reload when dropdown opens
  // Load conversations when dropdown opens
  useEffect(() => {
    if (isOpen) {
      loadConversations();
    }
  }, [isOpen]);

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

const formatConversationName = (conv: Conversation) => {
  const dateSource = conv.updated_at || conv.created_at;
  const date = dateSource ? new Date(dateSource) : new Date();
  const dateLabel = date.toLocaleDateString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
  const keyword = conv.title?.trim() || conv.model?.trim() || "Chat";
  return `${dateLabel} • ${keyword}`;
};

  const getAccessStatus = () => {
    if (!currentConversationId) {
      return "Previous chats";
    }
    if (isAdmin) {
      return "Admin access - All chats";
    }
    return "Your chats";
  };

  return (
    <div ref={containerRef} className="w-full relative z-10 flex-shrink-0">
      {/* Access Status Bar - Same style as Model Parameters button */}
      <button
        type="button"
        onClick={toggleDropdown}
        className="cursor-pointer text-white/60 hover:text-white/90 px-5 h-12 bg-blue-500/20 hover:bg-blue-500/30 rounded-lg border border-blue-500/30 w-full flex items-center justify-between text-sm font-medium transition-colors backdrop-blur-sm"
      >
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 bg-green-400 rounded-full"></div>
          <span>{getAccessStatus()}</span>
          {!currentConversationId && conversations.length > 0 && (
            <span className="text-white/50 text-xs">({conversations.length})</span>
          )}
        </div>
        <span className="text-white/60 text-xs">{isOpen ? "Hide" : "Browse"}</span>
      </button>
      
      {/* Dropdown: Conversation List - Opens downward with scrollbar */}
      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-2 w-full bg-white/10 backdrop-blur-xl rounded-lg border border-white/20 shadow-xl z-50 max-h-[60vh] overflow-y-auto custom-scrollbar">
          {/* Admin Filter */}
          {isAdmin && (
            <div className="p-3 border-b border-white/10">
              <label className="text-xs text-white/70 mb-1 block">Filter by User</label>
              <select
                value={filterUserId}
                onChange={(e) => setFilterUserId(e.target.value)}
                className="w-full bg-white/10 border border-white/20 rounded px-2 py-1 text-white/90 text-xs"
              >
                <option value="">All Users</option>
                {availableUsers.map((userId) => (
                  <option key={userId} value={userId}>
                    {userId}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* New Conversation Button */}
          <div className="p-2 border-b border-white/10">
            <button
              onClick={() => {
                onNewConversation();
                setIsOpen(false);
              }}
              className="w-full px-3 py-2 bg-blue-500/20 hover:bg-blue-500/30 text-white/90 rounded text-xs font-medium transition-colors border border-blue-500/30"
            >
              + New Conversation
            </button>
          </div>

          {/* Conversations List */}
          <div className="p-2">
            {loading ? (
              <div className="text-center py-4 text-white/50 text-xs">Loading...</div>
            ) : conversations.length === 0 ? (
              <div className="text-center py-4 text-white/50 text-xs">No conversations found</div>
            ) : (
              <div className="space-y-1">
                {conversations.map((conv) => (
                  <button
                    key={conv.conversation_id}
                    onClick={() => {
                      onConversationSelect(conv.conversation_id);
                      setIsOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded text-xs transition-colors ${
                      conv.conversation_id === currentConversationId
                        ? 'bg-blue-500/30 text-white border border-blue-500/50'
                        : 'bg-white/5 hover:bg-white/10 text-white/70 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1 gap-2">
                      <span className="font-medium truncate">
                        {formatConversationName(conv)}
                      </span>
                      {isAdmin && (
                        <span className="text-white/40 text-[10px] ml-2">{conv.user_id}</span>
                      )}
                    </div>
                    <div className="text-white/50 text-[10px]">
                      {formatDate(conv.updated_at)}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {currentConversationId && (
        <button
          onClick={() => {
            onNewConversation();
            setIsOpen(false);
          }}
          className="mt-2 w-full px-4 py-2 bg-blue-500/20 hover:bg-blue-500/30 text-white/90 rounded-lg border border-blue-500/30 text-sm font-medium transition-colors"
        >
          + New Conversation
        </button>
      )}
    </div>
  );
}

