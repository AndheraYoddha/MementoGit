/**
 * =================================================================================================
 * ARCHITECTURE MODULE: Chat Workspace & Transparent Context View (ChatWorkspace.tsx)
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
 * 5. Auto-Learned Memory Notification: Floating real-time toast that pops up when background
 *    fact extraction discovers and persists new preferences/constraints into the active profile.
 * 6. Demo Quota Counter: Visual indicator of message consumption against the 50-message limit.
 *
 * ZERO RUNTIME MODIFICATION GUARD:
 * Layout, Tailwind CSS classes, event handlers, and modal lifecycles are strictly preserved.
 * =================================================================================================
 */

import React, { useState, useRef, useEffect } from 'react';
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
  Code
} from 'lucide-react';
import { Persona, ChatMessage, MemoryItem, Profile, ExtractedFact } from '../types';
import { DevInspectorModal } from './DevInspectorModal';

interface ChatWorkspaceProps {
  activePersona: Persona;
  activeProfile?: Profile | null;
  messages: ChatMessage[];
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
}

export const ChatWorkspace: React.FC<ChatWorkspaceProps> = ({
  activePersona,
  activeProfile,
  messages,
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
  userQuota
}) => {
  const [inputText, setInputText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedDevMessage, setSelectedDevMessage] = useState<ChatMessage | null>(null);
  // Track open state for individual message memory accordions by message ID
  const [expandedMemoryMsgIds, setExpandedMemoryMsgIds] = useState<Record<string, boolean>>({});
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingText, isSending]);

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

  return (
    <div className="flex-1 flex overflow-hidden relative bg-white">
      {/* Main Chat Feed Area */}
      <main className="flex-1 flex flex-col bg-white relative overflow-hidden">
        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 space-y-6 max-w-3xl w-full mx-auto">
          {/* Welcome Intro if empty */}
          {messages.length === 0 && (
            <div className="my-12 p-8 rounded-2xl bg-gray-50 border border-gray-200 text-center space-y-3">
              <span className="text-4xl select-none" role="img" aria-label={activePersona.name}>
                {activePersona.emoji}
              </span>
              <h3 className="text-base font-semibold text-gray-900">
                {activePersona.name} Workspace
              </h3>
              <p className="text-xs text-gray-500 max-w-md mx-auto">
                {activePersona.description}
              </p>
            </div>
          )}

          {/* Render Messages */}
          {messages.map((message) => {
            const isUser = message.role === 'user';
            const isMemoryExpanded = Boolean(expandedMemoryMsgIds[message.id]);
            const memoryCount = message.appliedMemories?.length || 0;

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
                  className={`relative rounded-2xl p-4 text-sm leading-relaxed max-w-[85%] sm:max-w-2xl ${
                    isUser
                      ? 'bg-gray-100 text-gray-900 rounded-tr-sm border border-gray-200'
                      : 'bg-[#f7f7f8] text-gray-900 rounded-tl-sm border border-gray-200/80 shadow-xs'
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
                          onClick={() => copyToClipboard(message.content, message.id)}
                          aria-label="Copy response text"
                          className="p-1 rounded text-gray-400 hover:text-gray-700 hover:bg-gray-200/60 transition"
                        >
                          {copiedId === message.id ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Clean Markdown Message Body without raw context echoes */}
                  <div className="whitespace-pre-wrap font-sans space-y-2 text-gray-900 leading-relaxed">
                    {message.content}
                  </div>

                  {/* AI Assistant Actions Bar: Memory Accordion + Developer Inspector */}
                  {!isUser && (
                    <div className="mt-3 pt-2.5 border-t border-gray-200/80 flex flex-wrap items-center gap-2">
                      {memoryCount > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleMemoryAccordion(message.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-gray-600 hover:text-gray-900 bg-white border border-gray-200 shadow-xs transition cursor-pointer"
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
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-indigo-700 hover:text-indigo-900 bg-indigo-50/70 hover:bg-indigo-100 border border-indigo-200/80 shadow-xs transition cursor-pointer"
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

              <div className="rounded-2xl p-4 bg-[#f7f7f8] border border-gray-200 text-gray-900 rounded-tl-sm shadow-xs space-y-2 max-w-[85%] sm:max-w-2xl w-full">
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
                  {streamingText || (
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

        {/* Suggestion Chips */}
        <div className="max-w-3xl w-full mx-auto px-4 sm:px-6 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar">
          <span className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider shrink-0 flex items-center gap-1">
            <Lightbulb className="w-3 h-3 text-amber-500" /> Prompts:
          </span>
          {activePersona.suggestedPrompts.map((prompt, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleSelectSuggestedPrompt(prompt)}
              className="text-xs px-2.5 py-1 rounded-full bg-white hover:bg-gray-50 border border-gray-200 text-gray-700 whitespace-nowrap transition cursor-pointer"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Bottom-Pinned Chat Input Bar */}
        <div className="p-4 sm:p-6 pt-1 max-w-3xl w-full mx-auto">
          <form
            onSubmit={handleSend}
            className="relative rounded-2xl bg-white border border-gray-300 shadow-sm focus-within:border-gray-500 focus-within:ring-1 focus-within:ring-gray-400 transition"
          >
            <textarea
              ref={textareaRef}
              rows={2}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={Boolean(userQuota?.limitReached || isSending)}
              placeholder={
                userQuota?.limitReached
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
                  className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-gray-50 border border-gray-200 text-[11px] font-mono text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition cursor-pointer"
                  title="Configure Gemini Model"
                >
                  <Cpu className="w-3 h-3 text-gray-500" />
                  <span>{modelName}</span>
                </button>

                {/* Memory pill showing only the count of facts without 'in context' */}
                <button
                  type="button"
                  onClick={onOpenMemoryDrawer}
                  className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-gray-50 border border-gray-200 text-[11px] font-mono text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition cursor-pointer"
                  title="View active persona memory facts"
                >
                  <Brain className="w-3 h-3 text-gray-500" />
                  <span>{activeMemories.length} facts</span>
                </button>
              </div>

              {/* Send Button */}
              <button
                type="submit"
                disabled={!inputText.trim() || isSending || Boolean(userQuota?.limitReached)}
                aria-label="Send message"
                className="p-2 rounded-xl bg-gray-900 hover:bg-black text-white disabled:opacity-30 disabled:cursor-not-allowed shadow-xs transition flex items-center justify-center cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>

          {/* Under-input notice */}
          <div className="mt-2 text-center text-[11px] text-gray-400 flex items-center justify-center gap-2">
            <span>Memento combines isolated profile memories with Gemini.</span>
            {userQuota && (
              <span className={`font-mono ${userQuota.limitReached ? 'text-red-500 font-semibold' : 'text-gray-500'}`}>
                • Demo: {userQuota.messageCount}/{userQuota.maxMessages}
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
                  className="p-1 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-200/60 transition"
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
                    className="text-xs font-medium text-gray-900 hover:underline cursor-pointer"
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
                  className="w-full py-2 px-3 rounded-lg text-xs font-medium text-red-600 hover:text-red-700 hover:bg-red-50 border border-red-200 flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear Current Conversation
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Auto-Learned Memory Floating Notification Toast */}
      {autoLearnedNotice && autoLearnedNotice.facts.length > 0 && (
        <div className="fixed top-16 right-4 sm:right-8 z-50 max-w-sm w-full rounded-2xl bg-white border border-emerald-300 shadow-2xl p-3.5 animate-in slide-in-from-top-4 flex items-start gap-3">
          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0 mt-0.5">
            <Sparkles className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <h4 className="text-xs font-semibold text-gray-900 flex items-center gap-1.5">
                <span>Auto-Learned Memory</span>
                <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-mono">
                  +{autoLearnedNotice.facts.length}
                </span>
              </h4>
              {onClearAutoLearnedNotice && (
                <button
                  type="button"
                  onClick={onClearAutoLearnedNotice}
                  className="p-1 rounded text-gray-400 hover:text-gray-700 transition cursor-pointer"
                  aria-label="Dismiss Notification"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <p className="text-[11px] text-gray-600 mt-0.5">
              Saved into <strong>{autoLearnedNotice.profileName}</strong>:
            </p>
            <div className="mt-1.5 space-y-1 max-h-32 overflow-y-auto">
              {autoLearnedNotice.facts.map((f, i) => (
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
              {onClearAutoLearnedNotice && (
                <button
                  type="button"
                  onClick={onClearAutoLearnedNotice}
                  className="text-[10px] text-gray-400 hover:text-gray-600"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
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
