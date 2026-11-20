/**
 * =================================================================================================
 * Memento — Chat Workspace & Transparent Context View (ChatWorkspace.tsx)
 * Tagline: "Re-live your memories through a different lens"
 * =================================================================================================
 *
 * PURPOSE & RESPONSIBILITY:
 * The primary interactive chat canvas for Memento. It manages:
 * 1. Conversational Feed: Renders chat messages with role distinction (User vs AI Assistant).
 * 2. Real-Time Streaming Indicator: Smooth visual token streaming with pulsating cursor.
 * 3. Transparent Memory Recall Trays: Collapsible per-message accordion ("▸ Used X memories")
 *    showing the exact profile facts that were injected into that specific turn's prompt context.
 * 4. Developer / Code Inspector Bridge: A dedicated "View Generation Code" button on every AI
 *    bubble that summons `DevInspectorModal` to review raw system instructions and LLM configs.
 * 5. Stacked FIFO Auto-Learned Memory Notifications: Floating real-time toast queue that stacks
 *    consecutive background memory captures cleanly with 5s auto-dismiss and manual close.
 * 6. Right-Hand Collapsible Conversations Panel: Start, switch, and delete separate chat threads
 *    per profile without losing isolated memory context.
 * 7. Plain-Text Bubble Sanitization: Strips raw Markdown syntax (###, **, backticks) from assistant
 *    bubbles while preserving complete markdown code in the developer inspector.
 * 8. Dynamic Starter Prompts: Synthesizes starter prompt chips dynamically from active profile facts,
 *    hiding them cleanly once messages are present.
 * =================================================================================================
 */

import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Send,
  Sparkles,
  Bot,
  User,
  Copy,
  Check,
  Trash2,
  Brain,
  X,
  ChevronRight,
  ChevronDown,
  Lightbulb,
  Cpu,
  Code,
  MessageSquare,
  Plus
} from 'lucide-react';
import {
  Persona,
  ChatMessage,
  MemoryItem,
  Profile,
  ExtractedFact,
  ConversationThread
} from '../types';
import { stripMarkdown } from '../lib/personaLogic';
import { DevInspectorModal } from './DevInspectorModal';

export interface ChatWorkspaceProps {
  activePersona: Persona;
  activeProfile?: Profile | null;
  messages: ChatMessage[];
  threads?: ConversationThread[];
  activeThreadId?: string;
  onSelectThread?: (threadId: string) => void;
  onCreateThread?: (title?: string) => string;
  onDeleteThread?: (threadId: string) => void;
  onSendMessage: (content: string) => void;
  onClearChat: () => void;
  isSending: boolean;
  streamingText: string | null;
  activeMemories: MemoryItem[];
  modelName: string;
  hasApiKey: boolean;
  onOpenBYOKModal: () => void;
  onOpenMemoryDrawer: () => void;
  isContextDrawerOpen: boolean;
  onCloseContextDrawer: () => void;
  autoLearnedNotice?: {
    profileName: string;
    facts: ExtractedFact[];
  } | null;
  onClearAutoLearnedNotice?: () => void;
  userQuota?: {
    messageCount: number;
    maxMessages: number;
    remaining: number;
    limitReached: boolean;
  };
  isUserBYOK?: boolean;
}

interface MemoryToastItem {
  id: string;
  profileName: string;
  facts: ExtractedFact[];
}

export const ChatWorkspace: React.FC<ChatWorkspaceProps> = ({
  activePersona,
  activeProfile,
  messages,
  threads = [],
  activeThreadId = 'main',
  onSelectThread,
  onCreateThread,
  onDeleteThread,
  onSendMessage,
  onClearChat,
  isSending,
  streamingText,
  activeMemories,
  modelName,
  hasApiKey,
  onOpenBYOKModal,
  onOpenMemoryDrawer,
  isContextDrawerOpen,
  onCloseContextDrawer,
  autoLearnedNotice,
  onClearAutoLearnedNotice,
  userQuota,
  isUserBYOK = false
}) => {
  const [inputText, setInputText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedDevMessage, setSelectedDevMessage] = useState<ChatMessage | null>(null);
  const [expandedMemoryMsgIds, setExpandedMemoryMsgIds] = useState<Record<string, boolean>>({});
  const [isThreadsPanelOpen, setIsThreadsPanelOpen] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 1024;
    }
    return true;
  });
  const [toasts, setToasts] = useState<MemoryToastItem[]>([]);
  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingText, isSending]);

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const dismissToast = (id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Handle autoLearnedNotice into stacked FIFO toasts queue
  useEffect(() => {
    if (autoLearnedNotice && autoLearnedNotice.facts && autoLearnedNotice.facts.length > 0) {
      const toastId = `toast_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const newToast: MemoryToastItem = {
        id: toastId,
        profileName: autoLearnedNotice.profileName,
        facts: autoLearnedNotice.facts
      };

      setToasts((prev) => [...prev, newToast]);
      if (onClearAutoLearnedNotice) {
        onClearAutoLearnedNotice();
      }

      // Independent 5-second dismiss timer tracked by toastId (not cancelled by autoLearnedNotice state reset)
      const timer = setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== toastId));
        toastTimersRef.current.delete(toastId);
      }, 5000);

      toastTimersRef.current.set(toastId, timer);
    }
  }, [autoLearnedNotice, onClearAutoLearnedNotice]);

  const handleSend = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim() || isSending) return;

    onSendMessage(inputText);
    setInputText('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSelectSuggestedPrompt = (prompt: string) => {
    setInputText(prompt);
    textareaRef.current?.focus();
  };

  const toggleMemoryAccordion = (msgId: string) => {
    setExpandedMemoryMsgIds((prev) => ({
      ...prev,
      [msgId]: !prev[msgId]
    }));
  };

  // Synthesize dynamic starter prompts from active profile memories
  const dynamicSuggestedPrompts = useMemo(() => {
    if (activeMemories.length === 0) {
      return activePersona.suggestedPrompts || [];
    }

    const generated: string[] = [];
    const sampleFacts = activeMemories.slice(0, 2);

    for (const mem of sampleFacts) {
      const snippet = mem.content.length > 35 ? `${mem.content.slice(0, 35)}...` : mem.content;
      if (mem.category === 'stack') {
        generated.push(`Help me design an architecture using ${snippet}`);
      } else if (mem.category === 'preference') {
        generated.push(`Plan my next step respecting ${snippet}`);
      } else if (mem.category === 'constraint') {
        generated.push(`Review my task keeping in mind ${snippet}`);
      } else {
        generated.push(`What do you know about ${snippet}?`);
      }
    }

    generated.push(`Summarize all my saved ${activePersona.name} facts`);

    for (const defPrompt of activePersona.suggestedPrompts) {
      if (generated.length < 4 && !generated.includes(defPrompt)) {
        generated.push(defPrompt);
      }
    }

    return generated.slice(0, 4);
  }, [activeMemories, activePersona]);

  const activeThread = useMemo(() => {
    return threads.find((t) => t.id === activeThreadId) || threads[0];
  }, [threads, activeThreadId]);

  return (
    <div className="flex-1 flex overflow-hidden relative bg-white h-[calc(100vh-3.5rem)]">
      {/* Left-Hand Collapsible Conversations Panel */}
      {isThreadsPanelOpen && (
        <div className="fixed inset-0 z-40 lg:relative lg:inset-auto flex">
          {/* Mobile backdrop */}
          <div
            className="fixed inset-0 bg-black/20 lg:hidden"
            onClick={() => setIsThreadsPanelOpen(false)}
          />
          <aside className="relative mr-auto lg:mr-0 w-72 sm:w-80 shrink-0 border-r border-gray-200 bg-[#fafafa] flex flex-col h-full z-40 shadow-xl lg:shadow-none animate-in slide-in-from-left duration-150">
            {/* Sticky Conversations Header with + New Chat */}
            <div className="p-3.5 border-b border-gray-200 flex items-center justify-between bg-white shrink-0 sticky top-0 z-10">
              <div className="flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-gray-700" />
                <h3 className="text-xs font-semibold text-gray-900">Conversations</h3>
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-gray-100 text-gray-600">
                  {threads.length}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const newId = onCreateThread?.(`Chat ${threads.length + 1}`);
                    if (newId && onSelectThread) onSelectThread(newId);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gray-900 hover:bg-black text-white text-xs font-medium transition cursor-pointer min-h-[44px]"
                  title="Start a new conversation thread"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Chat</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsThreadsPanelOpen(false)}
                  className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
                  title="Close Conversations Panel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Independent Scrollable Thread List */}
            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
              {threads.map((thread) => {
                const isActive = thread.id === activeThreadId;
                const msgCount = thread.messages?.length || 0;
                return (
                  <div
                    key={thread.id}
                    onClick={() => onSelectThread?.(thread.id)}
                    className={`group relative flex items-center justify-between p-2.5 rounded-xl border transition cursor-pointer min-h-[44px] ${
                      isActive
                        ? 'bg-white border-gray-400 shadow-xs'
                        : 'bg-white/60 hover:bg-white border-gray-200/80 text-gray-700'
                    }`}
                  >
                    <div className="flex-1 min-w-0 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-[#9333EA]' : 'bg-gray-300'}`} />
                        <span className={`text-xs truncate block ${isActive ? 'font-semibold text-gray-900' : 'font-medium text-gray-700'}`}>
                          {thread.title || 'Untitled Chat'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 text-[10px] text-gray-400 font-mono">
                        <span>{msgCount} {msgCount === 1 ? 'msg' : 'msgs'}</span>
                        <span>•</span>
                        <span>{new Date(thread.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}</span>
                      </div>
                    </div>

                    {thread.id !== 'main' && onDeleteThread && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteThread(thread.id);
                        }}
                        title="Delete thread"
                        aria-label={`Delete ${thread.title}`}
                        className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 p-1.5 text-gray-400 hover:text-red-600 rounded transition min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>
        </div>
      )}

      {/* Main Chat Feed Area */}
      <main className="flex-1 flex flex-col bg-white relative overflow-hidden min-w-0 h-full">
        {/* Chat Header Sub-Bar */}
        <div className="px-4 sm:px-8 py-2 border-b border-gray-100 flex items-center gap-2 bg-white/90 backdrop-blur-xs shrink-0 overflow-x-auto no-scrollbar">
          {/* Group: Chats (X) and + New Chat side-by-side on the left */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Toggle Conversations Sidebar Button */}
            <button
              type="button"
              onClick={() => setIsThreadsPanelOpen(!isThreadsPanelOpen)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer min-h-[44px] ${
                isThreadsPanelOpen
                  ? 'bg-gray-900 text-white border-gray-900'
                  : 'bg-white hover:bg-gray-50 border-gray-200 text-gray-700'
              }`}
              title="Toggle conversations sidebar"
              aria-label="Toggle conversations sidebar"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Chats ({threads.length})</span>
            </button>

            {/* Quick New Chat Button directly next to Chats button */}
            <button
              type="button"
              onClick={() => {
                const newId = onCreateThread?.(`Chat ${threads.length + 1}`);
                if (newId && onSelectThread) onSelectThread(newId);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 border border-gray-200 text-gray-800 text-xs font-medium transition cursor-pointer min-h-[44px]"
              title="Start a new conversation thread"
              aria-label="Start a new conversation thread"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Chat</span>
            </button>
          </div>

          {/* Subtle Vertical Divider */}
          <div className="h-4 w-px bg-gray-200 mx-1 shrink-0" aria-hidden="true" />

          {/* Active Profile / Thread Breadcrumb */}
          <div className="flex items-center gap-1.5 min-w-0 truncate text-xs text-gray-700">
            <span className="text-base select-none shrink-0">{activePersona.emoji}</span>
            <span className="font-semibold text-gray-900 truncate">{activePersona.name}</span>
            {activeThread && (
              <>
                <span className="text-gray-400 select-none">/</span>
                <span className="text-[11px] text-gray-500 font-mono truncate">
                  {activeThread.title}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 space-y-6 w-full max-w-6xl mx-auto">
          {/* Welcome Intro if empty */}
          {messages.length === 0 && (
            <div className="my-8 sm:my-12 p-6 sm:p-8 rounded-2xl bg-gray-50 border border-gray-200 text-center space-y-3">
              <span className="text-4xl select-none" role="img" aria-label={activePersona.name}>
                {activePersona.emoji}
              </span>
              <h3 className="text-base font-semibold text-gray-900">
                {activePersona.name} Workspace
              </h3>
              <p className="text-xs text-gray-500 max-w-md mx-auto">
                {activePersona.description}
              </p>
              <div className="pt-2 text-[11px] text-gray-400 font-mono">
                {activeMemories.length} active facts injected into Memento context
              </div>
            </div>
          )}

          {/* Render Messages */}
          {messages.map((message) => {
            const isUser = message.role === 'user';
            const isMemoryExpanded = Boolean(expandedMemoryMsgIds[message.id]);
            const memoryCount = message.appliedMemories?.length || 0;
            const displayContent = isUser ? message.content : stripMarkdown(message.content);

            return (
              <div
                key={message.id}
                className={`flex gap-3 w-full ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {/* AI Avatar */}
                {!isUser && (
                  <div className="w-7 h-7 rounded-full bg-gray-900 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                    <Bot className="w-3.5 h-3.5" />
                  </div>
                )}

                {/* Message Bubble */}
                <div
                  className={`relative rounded-2xl p-4 text-sm leading-relaxed ${
                    isUser
                      ? 'bg-gray-100 text-gray-900 rounded-tr-sm border border-gray-200 max-w-[88%] sm:max-w-2xl'
                      : 'bg-[#f7f7f8] text-gray-900 rounded-tl-sm border border-gray-200/80 shadow-xs max-w-[95%] sm:max-w-5xl'
                  }`}
                >
                  {/* Top metadata for AI message */}
                  {!isUser && (
                    <div className="flex items-center justify-between gap-3 mb-2.5 pb-2 border-b border-gray-200 text-xs text-gray-500">
                      <div className="flex items-center gap-1.5 font-medium text-gray-900">
                        <span>{activePersona.emoji}</span>
                        <span>{activePersona.name}</span>
                        {message.modelUsed && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-gray-200 text-gray-500">
                            {message.modelUsed}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-gray-400 font-mono">
                          {new Date(message.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(displayContent, message.id)}
                          aria-label="Copy response text"
                          className="p-1.5 rounded text-gray-400 hover:text-gray-700 hover:bg-gray-200/60 transition min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer"
                        >
                          {copiedId === message.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Clean Plain-Text Message Body (no raw markdown formatting in bubbles) */}
                  <div className="whitespace-pre-wrap font-sans space-y-2 text-gray-900 leading-relaxed text-sm">
                    {displayContent}
                  </div>

                  {/* AI Assistant Actions Bar: Memory Accordion + Developer Inspector */}
                  {!isUser && (
                    <div className="mt-3 pt-2.5 border-t border-gray-200/80 flex flex-wrap items-center gap-2">
                      {memoryCount > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleMemoryAccordion(message.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-gray-600 hover:text-gray-900 bg-white border border-gray-200 shadow-xs transition cursor-pointer min-h-[36px]"
                          aria-expanded={isMemoryExpanded}
                        >
                          {isMemoryExpanded ? (
                            <ChevronDown className="w-3 h-3 text-gray-500" />
                          ) : (
                            <ChevronRight className="w-3 h-3 text-gray-500" />
                          )}
                          <span>
                            {isMemoryExpanded ? '▾' : '▸'} Used {memoryCount} {memoryCount === 1 ? 'memory' : 'memories'}
                          </span>
                        </button>
                      )}

                      {/* Developer Code Inspector Button */}
                      <button
                        type="button"
                        onClick={() => setSelectedDevMessage(message)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-indigo-700 hover:text-indigo-900 bg-indigo-50/70 hover:bg-indigo-100 border border-indigo-200/80 shadow-xs transition cursor-pointer min-h-[36px]"
                        title="View generation code, exact system prompt, and fact extraction logic"
                      >
                        <Code className="w-3 h-3 text-indigo-600" />
                        <span>View Generation Code</span>
                      </button>
                    </div>
                  )}

                  {/* Expandable Memory Tray */}
                  {!isUser && memoryCount > 0 && isMemoryExpanded && (
                    <div className="mt-2 p-2.5 rounded-lg bg-white border border-gray-200 space-y-1.5 animate-in fade-in duration-150">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 flex items-center gap-1">
                        <Brain className="w-3 h-3 text-gray-600" />
                        Injected Profile Facts
                      </div>
                      <ul className="space-y-1">
                        {message.appliedMemories!.map((fact, index) => (
                          <li
                            key={index}
                            className="text-xs text-gray-700 bg-gray-50 p-1.5 rounded border border-gray-200/60 font-mono text-[11px]"
                          >
                            {fact}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* User Avatar */}
                {isUser && (
                  <div className="w-7 h-7 rounded-full bg-gray-200 text-gray-700 flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>
            );
          })}

          {/* Active Streaming Response */}
          {isSending && (
            <div className="flex gap-3 w-full justify-start animate-in fade-in">
              <div className="w-7 h-7 rounded-full bg-gray-900 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                <Bot className="w-3.5 h-3.5 animate-pulse" />
              </div>

              <div className="rounded-2xl p-4 bg-[#f7f7f8] border border-gray-200 text-gray-900 rounded-tl-sm shadow-xs space-y-2 max-w-[95%] sm:max-w-5xl w-full">
                <div className="flex items-center justify-between text-xs text-gray-500 pb-2 border-b border-gray-200">
                  <span className="flex items-center gap-1.5 font-medium text-gray-800">
                    <Sparkles className="w-3 h-3 text-gray-500 animate-spin" />
                    Generating response...
                  </span>
                  <span className="text-[10px] font-mono text-gray-400">
                    {hasApiKey ? modelName : 'Local Engine'}
                  </span>
                </div>

                <div className="whitespace-pre-wrap font-sans text-sm text-gray-900 leading-relaxed">
                  {streamingText ? (
                    stripMarkdown(streamingText)
                  ) : (
                    <div className="flex items-center gap-1 text-gray-400 py-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-gray-600 animate-bounce" />
                      <span className="w-1.5 h-1.5 rounded-full bg-gray-600 animate-bounce [animation-delay:0.2s]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-gray-600 animate-bounce [animation-delay:0.4s]" />
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Dynamic Starter Prompts (Visible ONLY when thread has no messages) */}
        {messages.length === 0 && (
          <div className="w-full max-w-6xl mx-auto px-4 sm:px-8 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
            <span className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider shrink-0 flex items-center gap-1">
              <Lightbulb className="w-3 h-3 text-amber-500" /> Prompts:
            </span>
            {dynamicSuggestedPrompts.map((prompt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSelectSuggestedPrompt(prompt)}
                className="text-xs px-3 py-2 rounded-full bg-white hover:bg-gray-50 border border-gray-200 text-gray-700 whitespace-nowrap transition cursor-pointer min-h-[44px] flex items-center"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {/* Bottom-Pinned Chat Input Bar */}
        <div className="p-4 sm:p-8 pt-1 w-full max-w-6xl mx-auto shrink-0">
          <form
            onSubmit={handleSend}
            className="relative rounded-2xl bg-white border border-gray-300 shadow-xs focus-within:border-gray-500 focus-within:ring-1 focus-within:ring-gray-400 transition"
          >
            <textarea
              ref={textareaRef}
              rows={2}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={Boolean((userQuota?.limitReached && !isUserBYOK) || isSending)}
              placeholder={
                userQuota?.limitReached && !isUserBYOK
                  ? `Demo limit reached (${userQuota.maxMessages}/${userQuota.maxMessages} messages used). Thank you for testing Memento!`
                  : `Message ${activePersona.name} (Enter to send, Shift+Enter for newline)...`
              }
              className="w-full rounded-2xl bg-transparent p-3.5 pb-12 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none resize-none font-sans disabled:opacity-60 disabled:cursor-not-allowed"
            />

            {/* Input Bar Sub-Toolbar */}
            <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {/* Active Model Indicator Tag */}
                <button
                  type="button"
                  onClick={onOpenBYOKModal}
                  className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-gray-50 border border-gray-200 text-[11px] font-mono text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition cursor-pointer min-h-[36px]"
                  title="Configure Gemini Model"
                >
                  <Cpu className="w-3 h-3 text-gray-500" />
                  <span>{modelName}</span>
                </button>

                {/* Memory pill showing only the count of facts without 'in context' */}
                <button
                  type="button"
                  onClick={onOpenMemoryDrawer}
                  className="flex items-center gap-1 px-2 py-1 rounded-md bg-gray-50 border border-gray-200 text-[11px] font-mono text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition cursor-pointer min-h-[36px]"
                  title="View active persona memory facts"
                >
                  <Brain className="w-3 h-3 text-gray-500" />
                  <span>{activeMemories.length} facts</span>
                </button>
              </div>

              {/* Send Button */}
              <button
                type="submit"
                disabled={!inputText.trim() || isSending || Boolean(userQuota?.limitReached && !isUserBYOK)}
                aria-label="Send message"
                className="p-2.5 rounded-xl bg-gray-900 hover:bg-black text-white disabled:opacity-30 disabled:cursor-not-allowed shadow-xs transition flex items-center justify-center cursor-pointer min-h-[44px] min-w-[44px]"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>

          {/* Under-input notice */}
          <div className="mt-2 text-center text-[11px] text-gray-400 flex items-center justify-center gap-2">
            <span>Pure Memento Mode: Zero ghost memory.</span>
            {userQuota && !isUserBYOK && (
              <span className={`font-mono ${userQuota.limitReached ? 'text-red-500 font-semibold' : 'text-gray-500'}`}>
                • Demo: {userQuota.messageCount}/{userQuota.maxMessages}
              </span>
            )}
            {isUserBYOK && (
              <span className="font-mono text-emerald-600 font-medium">
                • BYOK Active (Unlimited)
              </span>
            )}
          </div>
        </div>
      </main>

      {/* Collapsible "Threads & Context" Drawer (Opens ONLY via settings gear ⚙️) */}
      {isContextDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="context-drawer-title"
          className="fixed inset-0 z-50 overflow-hidden bg-black/30 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseContextDrawer();
          }}
        >
          <div className="absolute inset-y-0 right-0 flex max-w-full pl-10">
            <div className="w-screen max-w-sm bg-white border-l border-gray-200 shadow-2xl flex flex-col text-gray-900">
              {/* Drawer Header */}
              <div className="p-4 border-b border-gray-200 flex items-center justify-between bg-gray-50">
                <div className="flex items-center gap-2">
                  <img
                    src="/logo.png"
                    alt="Memento Logo"
                    className="w-4 h-4 object-contain drop-shadow-sm"
                  />
                  <h2 id="context-drawer-title" className="text-sm font-semibold text-gray-900">
                    Memento Context Bank
                  </h2>
                </div>
                <button
                  onClick={onCloseContextDrawer}
                  aria-label="Close Threads and Context Drawer"
                  className="p-1 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-200/60 transition min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Active Profile Memory Bank Details */}
              <div className="p-4 border-b border-gray-200 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-2xl select-none" role="img" aria-label={activePersona.name}>
                    {activePersona.emoji}
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-gray-900">{activePersona.name}</div>
                    <div className="text-xs text-gray-500">{activePersona.title}</div>
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-gray-50 border border-gray-200 text-xs text-gray-700 space-y-1">
                  <div className="text-[10px] uppercase font-semibold text-gray-500 tracking-wider">
                    Core Mock Fact
                  </div>
                  <div className="font-mono text-[11px] text-gray-900">
                    "{activePersona.mockFact}"
                  </div>
                </div>
              </div>

              {/* Categorized Stored Facts List */}
              <div className="flex-1 overflow-y-auto p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-gray-500 pb-1">
                  <span className="font-semibold uppercase tracking-wider text-[11px] text-gray-700">
                    Stored Facts ({activeMemories.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onCloseContextDrawer();
                      onOpenMemoryDrawer();
                    }}
                    className="text-xs font-medium text-gray-900 hover:underline cursor-pointer min-h-[44px] flex items-center"
                  >
                    Manage
                  </button>
                </div>

                <div className="space-y-2">
                  {activeMemories.map((mem) => (
                    <div
                      key={mem.id}
                      className="p-2.5 rounded-lg bg-gray-50 border border-gray-200 text-xs text-gray-800 space-y-1 shadow-xs"
                    >
                      <span className="text-[9px] uppercase font-semibold tracking-wider px-1.5 py-0.5 rounded bg-gray-200 text-gray-700">
                        [{mem.category.toUpperCase()}]
                      </span>
                      <p className="text-xs text-gray-900 leading-relaxed font-sans">
                        {mem.content}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Pinned Clear Current Conversation Button at Drawer Bottom */}
              <div className="p-4 border-t border-gray-200 bg-gray-50 space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearChat();
                    onCloseContextDrawer();
                  }}
                  className="w-full py-2 px-3 rounded-lg text-xs font-medium text-red-600 hover:text-red-700 hover:bg-red-50 border border-red-200 flex items-center justify-center gap-1.5 transition cursor-pointer min-h-[44px]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear Current Conversation
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Stacked FIFO Auto-Learned Memory Notification Toasts */}
      {toasts.length > 0 && (
        <div className="fixed top-16 right-4 sm:right-8 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="pointer-events-auto w-full rounded-2xl bg-white border border-emerald-300 shadow-2xl p-3.5 animate-in slide-in-from-top-3 flex items-start gap-3"
            >
              <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0 mt-0.5">
                <Sparkles className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <h4 className="text-xs font-semibold text-gray-900 flex items-center gap-1.5">
                    <span>Auto-Learned Memory</span>
                    <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-mono">
                      +{toast.facts.length}
                    </span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => dismissToast(toast.id)}
                    className="p-1 rounded text-gray-400 hover:text-gray-700 transition cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
                    aria-label="Dismiss Notification"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[11px] text-gray-600 mt-0.5">
                  Saved into <strong>{toast.profileName}</strong>:
                </p>
                <div className="mt-1.5 space-y-1 max-h-32 overflow-y-auto">
                  {toast.facts.map((f, i) => (
                    <div
                      key={i}
                      className="text-[11px] font-mono bg-emerald-50 text-emerald-900 px-2 py-1 rounded border border-emerald-200/60 truncate"
                      title={f.content}
                    >
                      [{f.category.toUpperCase()}] {f.content}
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={onOpenMemoryDrawer}
                    className="text-[11px] font-medium text-emerald-700 hover:text-emerald-900 underline cursor-pointer"
                  >
                    View in Memory Bank &rarr;
                  </button>
                  <button
                    type="button"
                    onClick={() => dismissToast(toast.id)}
                    className="text-[10px] text-gray-400 hover:text-gray-600 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Developer Code & Generation Inspector Modal */}
      {selectedDevMessage && (
        <DevInspectorModal
          message={selectedDevMessage}
          activeProfile={activeProfile || null}
          onClose={() => setSelectedDevMessage(null)}
        />
      )}
    </div>
  );
};
