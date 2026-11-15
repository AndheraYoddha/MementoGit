/**
 * =================================================================================================
 * ARCHITECTURE MODULE: Memory Bank Management Drawer (MemoryDrawer.tsx)
 * =================================================================================================
 *
 * PURPOSE & RESPONSIBILITY:
 * Provides user-facing transparent governance over their isolated context memory:
 * 1. CRUD Operations: Add, edit, pin, and delete individual profile memories.
 * 2. Semantic Categorization: Tagging memories as `stack`, `project`, `preference`,
 *    `constraint`, `fact`, or `instruction`.
 * 3. Search & Category Filtering: Real-time full-text search across content, categories, and tags.
 * 4. Cross-Persona Context Linking: Toggle global memory sharing (`linkGlobalMemory`).
 * 5. Secure JSON Import & Export: Backup profile facts to local JSON or load external schemas
 *    with sanitization and payload bounds.
 *
 * ZERO RUNTIME MODIFICATION GUARD:
 * Layout, Tailwind CSS classes, event handlers, and data flow are strictly preserved.
 * =================================================================================================
 */

import React, { useState, useRef } from 'react';
import {
  X,
  Brain,
  Plus,
  Trash2,
  Pin,
  Download,
  Upload,
  Globe,
  Search,
  Check,
  AlertCircle,
  FileCode,
  RefreshCw
} from 'lucide-react';
import { MemoryItem, Persona, MemoryCategory } from '../types';

interface MemoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activePersona: Persona;
  memories: MemoryItem[];
  onAddMemory: (memory: Omit<MemoryItem, 'id' | 'createdAt'>) => void;
  onDeleteMemory: (id: string) => void;
  onTogglePin: (id: string) => void;
  linkGlobalMemory: boolean;
  onToggleLinkGlobal: () => void;
  onExportMemories: (target?: 'current' | 'all') => void;
  onImportMemories: (file: File) => Promise<{ success: boolean; count?: number; error?: string }>;
  onResetDefaultMemories: () => void;
}

const CATEGORIES: Array<{ key: MemoryCategory; label: string }> = [
  { key: 'stack', label: 'Stack' },
  { key: 'project', label: 'Project' },
  { key: 'preference', label: 'Preference' },
  { key: 'constraint', label: 'Constraint' },
  { key: 'fact', label: 'Fact' },
  { key: 'instruction', label: 'Instruction' }
];

export const MemoryDrawer: React.FC<MemoryDrawerProps> = ({
  isOpen,
  onClose,
  activePersona,
  memories,
  onAddMemory,
  onDeleteMemory,
  onTogglePin,
  linkGlobalMemory,
  onToggleLinkGlobal,
  onExportMemories,
  onImportMemories,
  onResetDefaultMemories
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState<MemoryCategory>('fact');
  const [importStatus, setImportStatus] = useState<{ message: string; isError: boolean } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const filteredMemories = memories.filter((mem) => {
    const matchesSearch =
      mem.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
      mem.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (mem.tags && mem.tags.some((t) => t.toLowerCase().includes(searchQuery.toLowerCase())));

    const matchesCategory = selectedCategory === 'all' || mem.category === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  const personaOnlyCount = memories.filter((m) => m.personaId === activePersona.id).length;
  const globalCount = memories.filter((m) => m.personaId === 'global').length;

  const handleAddNewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContent.trim()) return;

    onAddMemory({
      personaId: activePersona.id,
      category: newCategory,
      content: newContent.trim(),
      isPinned: false,
      tags: [newCategory]
    });

    setNewContent('');
    setIsAddingNew(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportStatus(null);
    const result = await onImportMemories(file);
    if (result.success) {
      setImportStatus({
        message: `Successfully imported ${result.count} memories!`,
        isError: false
      });
      setTimeout(() => setImportStatus(null), 4000);
    } else {
      setImportStatus({
        message: result.error || 'Failed to import memories',
        isError: true
      });
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="memory-drawer-title"
      className="fixed inset-0 z-50 overflow-hidden bg-black/30 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="absolute inset-y-0 right-0 flex max-w-full pl-10">
        <div className="w-screen max-w-md bg-white border-l border-gray-200 shadow-2xl flex flex-col text-gray-900">
          {/* Drawer Top Header */}
          <div className="p-4 border-b border-gray-200 bg-gray-50 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-gray-100 border border-gray-200 text-gray-800">
                <Brain className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 id="memory-drawer-title" className="text-sm font-semibold text-gray-900">
                    Memory Engine
                  </h2>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-gray-200 text-gray-700 font-mono">
                    {personaOnlyCount} facts
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  Scope: <span className="font-medium text-gray-800">{activePersona.name}</span>
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              aria-label="Close Memory Drawer"
              className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-200/60 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Global Memory Link Switch & Controls */}
          <div className="p-4 bg-white border-b border-gray-200 space-y-3">
            {/* Link Global Memory Toggle */}
            <div className="flex items-center justify-between p-3 rounded-lg bg-gray-50 border border-gray-200">
              <div className="flex items-center gap-2.5">
                <Globe className="w-4 h-4 text-gray-600" />
                <div>
                  <div className="text-xs font-semibold text-gray-900">Link Global Memory</div>
                  <div className="text-[11px] text-gray-500">
                    Share cross-persona preferences ({globalCount} global tags)
                  </div>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={linkGlobalMemory}
                onClick={onToggleLinkGlobal}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  linkGlobalMemory ? 'bg-gray-900' : 'bg-gray-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition duration-200 ease-in-out ${
                    linkGlobalMemory ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Import / Export & Action Toolbar */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onExportMemories('current')}
                className="flex-1 py-1.5 px-3 rounded-lg bg-white hover:bg-gray-50 border border-gray-200 text-xs font-medium text-gray-700 flex items-center justify-center gap-1.5 transition cursor-pointer"
                title="Export memories to JSON"
              >
                <Download className="w-3.5 h-3.5 text-gray-500" />
                Export JSON
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 py-1.5 px-3 rounded-lg bg-white hover:bg-gray-50 border border-gray-200 text-xs font-medium text-gray-700 flex items-center justify-center gap-1.5 transition cursor-pointer"
                title="Import memories from JSON"
              >
                <Upload className="w-3.5 h-3.5 text-gray-500" />
                Import JSON
              </button>

              <button
                type="button"
                onClick={onResetDefaultMemories}
                title="Reset to default persona memories"
                className="p-2 rounded-lg bg-white hover:bg-gray-50 border border-gray-200 text-gray-500 hover:text-gray-900 transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            {/* Import Status Alert */}
            {importStatus && (
              <div
                className={`p-2 rounded-lg text-xs flex items-center gap-2 border ${
                  importStatus.isError
                    ? 'bg-rose-50 border-rose-200 text-rose-700'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                }`}
              >
                {importStatus.isError ? (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                ) : (
                  <Check className="w-4 h-4 shrink-0" />
                )}
                <span>{importStatus.message}</span>
              </div>
            )}
          </div>

          {/* Search & Category Filter */}
          <div className="p-3 border-b border-gray-200 space-y-2 bg-gray-50">
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2" />
              <input
                type="text"
                placeholder="Search active persona memories..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg bg-white border border-gray-200 pl-8 pr-3 py-1.5 text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-gray-400"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`px-2 py-1 rounded-md text-[10px] font-medium whitespace-nowrap transition cursor-pointer ${
                  selectedCategory === 'all'
                    ? 'bg-gray-900 text-white'
                    : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-100'
                }`}
              >
                All
              </button>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setSelectedCategory(cat.key)}
                  className={`px-2 py-1 rounded-md text-[10px] font-medium whitespace-nowrap border transition cursor-pointer ${
                    selectedCategory === cat.key
                      ? 'bg-gray-900 text-white border-gray-900'
                      : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Add New Memory Form / Toggle */}
          <div className="px-4 py-2 border-b border-gray-200 bg-white">
            {isAddingNew ? (
              <form onSubmit={handleAddNewSubmit} className="p-3 rounded-lg bg-gray-50 border border-gray-200 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold text-gray-900">
                  <span>Add New Persona Fact</span>
                  <button
                    type="button"
                    onClick={() => setIsAddingNew(false)}
                    className="text-gray-400 hover:text-gray-600 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold">Category</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
                    className="w-full rounded-md bg-white border border-gray-200 px-2.5 py-1.5 text-xs text-gray-900 focus:outline-none focus:border-gray-400"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold">Memory Fact / Constraint</label>
                  <textarea
                    rows={2}
                    value={newContent}
                    onChange={(e) => setNewContent(e.target.value)}
                    placeholder="e.g. Prefer concise bullet points without preamble..."
                    className="w-full rounded-md bg-white border border-gray-200 p-2 text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-gray-400 resize-none font-sans"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!newContent.trim()}
                  className="w-full py-1.5 rounded-md bg-gray-900 hover:bg-black text-white text-xs font-medium disabled:opacity-40 transition cursor-pointer"
                >
                  Save Fact
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setIsAddingNew(true)}
                className="w-full py-2 px-3 rounded-lg border border-dashed border-gray-300 hover:border-gray-400 bg-gray-50 hover:bg-gray-100 text-xs font-medium text-gray-700 flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-gray-600" />
                Add New Memory Tag
              </button>
            )}
          </div>

          {/* Memories Card List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-gray-50">
            {filteredMemories.length === 0 ? (
              <div className="text-center py-12 px-4 space-y-2">
                <FileCode className="w-8 h-8 text-gray-400 mx-auto" />
                <p className="text-xs text-gray-500">No memory tags match this filter.</p>
              </div>
            ) : (
              filteredMemories.map((mem) => {
                const isGlobal = mem.personaId === 'global';

                return (
                  <div
                    key={mem.id}
                    className="p-3 rounded-lg bg-white border border-gray-200 hover:border-gray-300 shadow-xs transition group space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[9px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 border border-gray-200">
                          [{mem.category}]
                        </span>

                        {isGlobal && (
                          <span className="text-[9px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                            Global
                          </span>
                        )}

                        {mem.isPinned && (
                          <span className="text-gray-900" title="Pinned context">
                            <Pin className="w-3 h-3 fill-gray-900" />
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 transition">
                        <button
                          type="button"
                          onClick={() => onTogglePin(mem.id)}
                          aria-label={mem.isPinned ? 'Unpin memory' : 'Pin memory'}
                          className="p-1 rounded text-gray-400 hover:text-gray-700 transition"
                        >
                          <Pin className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMemory(mem.id)}
                          aria-label="Delete memory card"
                          className="p-1 rounded text-gray-400 hover:text-red-600 transition"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-gray-800 leading-relaxed font-sans">
                      {mem.content}
                    </p>
                  </div>
                );
              })
            )}
          </div>

          {/* Drawer Footer */}
          <div className="p-3 bg-white border-t border-gray-200 text-center text-[11px] text-gray-500 flex items-center justify-between">
            <span>Isolated Memory Engine Active</span>
            <span className="font-mono text-gray-600 text-[10px]">
              {personaOnlyCount} persona + {linkGlobalMemory ? globalCount : 0} global
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
