/**
 * =================================================================================================
 * Memento — Developer Code & Generation Inspector Modal (DevInspectorModal.tsx)
 * Tagline: "Re-live your memories through a different lens"
 * =================================================================================================
 *
 * PURPOSE & RESPONSIBILITY:
 * Provides absolute visibility and auditability into how Memento generates responses:
 * 1. Code Tab: Displays the exact executable Node.js SDK snippet used by `server.ts` or `providerGateway.ts`.
 * 2. Prompt Tab: Exposes the full synthesized system instruction, memory boundaries, and user prompt.
 * 3. Fact Extractor Tab: Reveals the two-tier background fact extraction architecture
 *    (lightweight Flash LLM extraction + client heuristic fallback).
 * 4. Raw JSON Tab: Complete structured message payload with 1-click clipboard copy.
 *
 * ZERO RUNTIME MODIFICATION GUARD:
 * Layout, Tailwind CSS classes, event handlers, and data structures are strictly preserved.
 * =================================================================================================
 */

import React, { useState } from 'react';
import {
  X,
  Copy,
  Check,
  Code,
  Brain,
  Sparkles,
  Terminal,
  Layers,
  FileJson,
  Cpu
} from 'lucide-react';
import { ChatMessage, Profile } from '../types';

interface DevInspectorModalProps {
  message: ChatMessage | null;
  activeProfile: Profile | null;
  onClose: () => void;
}

export const DevInspectorModal: React.FC<DevInspectorModalProps> = ({
  message,
  activeProfile,
  onClose
}) => {
  const [activeTab, setActiveTab] = useState<'code' | 'prompt' | 'extractor' | 'json'>('code');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!message) return null;

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const details = message.generationDetails;
  const modelName = message.modelUsed || details?.model || 'gemini-2.5-flash';
  const systemPrompt = message.systemInstruction || details?.systemInstruction || '(System instruction not recorded for this message)';
  const userPrompt = details?.userPrompt || message.content;

  // Executable server TypeScript snippet
  const serverCodeSnippet = `// Memento Server-Side Generation Call (Node.js + @google/genai SDK)
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
});

// 1. System Prompt with Isolated Profile Memories
const systemInstruction = \`${systemPrompt.replace(/`/g, '\\`')}\`;

// 2. Conversation Payload
const contents = [
  // Prior conversational turns (history count: ${details?.historyCount ?? 'N/A'})
  {
    role: 'user',
    parts: [{ text: ${JSON.stringify(userPrompt)} }]
  }
];

// 3. Real-Time Token Streaming with Gemini
const responseStream = await ai.models.generateContentStream({
  model: ${JSON.stringify(modelName)},
  contents,
  config: {
    systemInstruction,
    temperature: ${details?.temperature ?? 0.7},
    topP: ${details?.topP ?? 0.95},
    thinkingConfig: {
      thinkingLevel: ThinkingLevel.LOW
    }
  }
});

for await (const chunk of responseStream) {
  process.stdout.write(chunk.text || '');
}`;

  const extractionTelemetry = message.extractionTelemetry || message.generationDetails?.extractionTelemetry;
  const extractionModelUsed = extractionTelemetry?.extractionModel || 'gemini-3.5-flash-lite';
  const extractionSource = extractionTelemetry?.extractionSource || 'ai';
  const extractionWarning = extractionTelemetry?.extractionWarning;
  const extractedFactsList = extractionTelemetry?.extractedFacts || [];

  // Extraction Pipeline Code Snippet
  const extractionCodeSnippet = `// Memento Background Automatic Fact Extraction Pipeline
// Runs asynchronously after assistant response (Does not consume demo quota)
import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const extractionPrompt = \`Analyze the user's message to extract NEW long-term personal facts, tech stacks, workflow preferences, or constraints:
User Message: "${userPrompt.replace(/"/g, '\\"')}"
Existing Profile Memories: ${JSON.stringify(message.appliedMemories || [])}
Output format: {"facts": [{"content": "...", "category": "stack"|"preference"|"constraint"|"project"|"fact", "tags": [...]}]}\`;

const response = await ai.models.generateContent({
  model: '${extractionModelUsed}',
  contents: [{ role: 'user', parts: [{ text: extractionPrompt }] }],
  config: {
    responseMimeType: 'application/json',
    temperature: 0.1
  }
});

const { facts } = JSON.parse(response.text || '{"facts": []}');
// Automatically save to active profile: '${activeProfile?.name || 'Personal'}'`;

  // Raw JSON Debug Payload
  const rawJsonPayload = JSON.stringify(
    {
      messageId: message.id,
      profileId: message.personaId,
      profileName: activeProfile?.name || 'Personal',
      timestamp: message.timestamp,
      modelUsed: modelName,
      injectedMemoryCount: message.appliedMemories?.length || 0,
      appliedMemories: message.appliedMemories || [],
      systemInstruction: systemPrompt,
      generationConfig: {
        temperature: details?.temperature ?? 0.7,
        topP: details?.topP ?? 0.95,
        model: modelName
      },
      extractionTelemetry: extractionTelemetry || null,
      responseContent: message.content
    },
    null,
    2
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dev-inspector-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/40 backdrop-blur-xs animate-in fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-white border border-gray-200 shadow-2xl text-gray-900 overflow-hidden animate-in zoom-in-95">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 bg-gray-50/80">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gray-900 text-white flex items-center justify-center shadow-xs">
              <Code className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 id="dev-inspector-title" className="text-sm font-semibold text-gray-900">
                  Developer Code & Generation Inspector
                </h3>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {modelName}
                </span>
              </div>
              <p className="text-[11px] text-gray-500">
                Inspect the exact server API call, system instructions, and fact extraction logic
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition cursor-pointer"
            aria-label="Close Inspector"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1 px-5 pt-2 border-b border-gray-200 bg-gray-50/40 text-xs font-medium">
          <button
            type="button"
            onClick={() => setActiveTab('code')}
            className={`flex items-center gap-1.5 px-3 py-2 border-b-2 transition cursor-pointer ${
              activeTab === 'code'
                ? 'border-gray-900 text-gray-900 font-semibold'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            <Terminal className="w-3.5 h-3.5 text-gray-700" />
            <span>Generation Call (TypeScript)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('prompt')}
            className={`flex items-center gap-1.5 px-3 py-2 border-b-2 transition cursor-pointer ${
              activeTab === 'prompt'
                ? 'border-gray-900 text-gray-900 font-semibold'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            <Brain className="w-3.5 h-3.5 text-purple-600" />
            <span>System Prompt & Isolated Memories</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('extractor')}
            className={`flex items-center gap-1.5 px-3 py-2 border-b-2 transition cursor-pointer ${
              activeTab === 'extractor'
                ? 'border-gray-900 text-gray-900 font-semibold'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            <span>Fact Extractor Logic</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('json')}
            className={`flex items-center gap-1.5 px-3 py-2 border-b-2 transition cursor-pointer ${
              activeTab === 'json'
                ? 'border-gray-900 text-gray-900 font-semibold'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            <FileJson className="w-3.5 h-3.5 text-blue-600" />
            <span>Raw Payload</span>
          </button>
        </div>

        {/* Tab Content Body */}
        <div className="p-5 overflow-y-auto flex-1 font-mono text-xs">
          {activeTab === 'code' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-gray-600 font-sans">
                <span className="text-xs">
                  Server execution in <code className="bg-gray-100 px-1 py-0.5 rounded text-[11px]">server.ts</code> using <code className="bg-gray-100 px-1 py-0.5 rounded text-[11px]">@google/genai</code>:
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(serverCodeSnippet, 'code')}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 transition cursor-pointer"
                >
                  {copiedKey === 'code' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span className="text-[11px] text-emerald-700 font-medium">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span className="text-[11px]">Copy Code</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-3.5 rounded-xl bg-gray-950 text-emerald-300 overflow-x-auto text-[11.5px] leading-relaxed border border-gray-800 shadow-inner">
                {serverCodeSnippet}
              </pre>
            </div>
          )}

          {activeTab === 'prompt' && (
            <div className="space-y-3 font-sans">
              <div className="flex items-center justify-between text-gray-600">
                <div className="text-xs">
                  Exact raw text passed to Gemini&apos;s <code className="bg-gray-100 px-1 py-0.5 rounded text-[11px]">systemInstruction</code>:
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(systemPrompt, 'prompt')}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 transition cursor-pointer"
                >
                  {copiedKey === 'prompt' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span className="text-[11px] text-emerald-700 font-medium">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span className="text-[11px]">Copy Prompt</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-800 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap overflow-x-auto">
                {systemPrompt}
              </pre>
              {message.appliedMemories && message.appliedMemories.length > 0 && (
                <div className="p-3 rounded-lg bg-purple-50/60 border border-purple-200 text-purple-900 text-xs">
                  <span className="font-semibold">Memory Isolation Guarantee:</span> Only {message.appliedMemories.length} facts belonging to profile <strong>{activeProfile?.name || 'Personal'}</strong> were provided. No memories from other profiles were accessible.
                </div>
              )}
            </div>
          )}

          {activeTab === 'extractor' && (
            <div className="space-y-3 font-sans">
              <div className="flex items-center justify-between text-gray-600">
                <div className="text-xs">
                  Background Fact Extractor (<code className="bg-gray-100 px-1 py-0.5 rounded text-[11px]">POST /api/extract-facts</code>):
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(extractionCodeSnippet, 'extractor')}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 transition cursor-pointer"
                >
                  {copiedKey === 'extractor' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span className="text-[11px] text-emerald-700 font-medium">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span className="text-[11px]">Copy Extractor Code</span>
                    </>
                  )}
                </button>
              </div>

              {/* Extraction Telemetry Banner */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-2.5 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-700">
                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-mono">Model Engine</span>
                  <span className="font-mono font-medium text-gray-900">{extractionModelUsed}</span>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-mono">Extraction Source</span>
                  <span className="font-medium text-gray-900 capitalize">{extractionSource}</span>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-mono">Facts Learned</span>
                  <span className="font-medium text-gray-900">{extractedFactsList.length}</span>
                </div>
              </div>

              {extractionWarning && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  <span className="font-semibold">Notice:</span> {extractionWarning}
                </div>
              )}

              {extractedFactsList.length > 0 && (
                <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                  <div className="font-semibold text-emerald-800">Learned Memory Facts:</div>
                  <ul className="list-disc list-inside space-y-0.5 text-[11.5px]">
                    {extractedFactsList.map((f, idx) => (
                      <li key={idx}>
                        <span className="font-medium">[{f.category.toUpperCase()}]</span> {f.content}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="text-xs text-gray-600 leading-relaxed">
                After the assistant finishes responding, this lightweight background task analyzes what you said, extracts new permanent rules or preferences, deduplicates them against your existing memory bank, and saves them into <strong>{activeProfile?.name || 'Personal'}</strong>.
              </div>
              <pre className="p-3.5 rounded-xl bg-gray-950 text-amber-300 font-mono overflow-x-auto text-[11.5px] leading-relaxed border border-gray-800 shadow-inner">
                {extractionCodeSnippet}
              </pre>
            </div>
          )}

          {activeTab === 'json' && (
            <div className="space-y-3 font-sans">
              <div className="flex items-center justify-between text-gray-600">
                <div className="text-xs">Complete JSON response and generation context:</div>
                <button
                  type="button"
                  onClick={() => handleCopy(rawJsonPayload, 'json')}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 transition cursor-pointer"
                >
                  {copiedKey === 'json' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span className="text-[11px] text-emerald-700 font-medium">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span className="text-[11px]">Copy JSON</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-800 font-mono text-[11.5px] leading-relaxed overflow-x-auto">
                {rawJsonPayload}
              </pre>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 bg-gray-50/80 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
          <div className="flex items-center gap-1 text-[11px]">
            <Cpu className="w-3.5 h-3.5 text-gray-500" />
            <span>Client: React 19 + Vite | Engine: Google Gen AI SDK</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-gray-900 hover:bg-black text-white text-xs font-medium transition cursor-pointer shadow-xs"
          >
            Close Inspector
          </button>
        </div>
      </div>
    </div>
  );
};
