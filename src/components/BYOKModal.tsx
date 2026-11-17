import React, { useState, useEffect } from 'react';
import {
  Key,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  X,
  ExternalLink,
  Eye,
  EyeOff,
  Sparkles,
  Trash2,
  RefreshCw,
  Cpu,
  Lock
} from 'lucide-react';
import { validateGeminiApiKey, fetchAvailableModels } from '../utils/gemini';
import { AppSettings, LLMProvider, AvailableModel } from '../types';

interface BYOKModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSaveSettings: (settings: Partial<AppSettings>) => void;
  availableModels?: AvailableModel[];
}

const PROVIDERS: Array<{ id: LLMProvider; name: string; isAvailable: boolean }> = [
  { id: 'gemini', name: 'Google Gemini', isAvailable: true },
  { id: 'claude', name: 'Anthropic Claude', isAvailable: false },
  { id: 'gpt', name: 'OpenAI GPT', isAvailable: false },
  { id: 'grok', name: 'xAI Grok', isAvailable: false },
  { id: 'kimi', name: 'Moonshot Kimi', isAvailable: false }
];

const DEFAULT_LOCKED_MODEL: AvailableModel = {
  id: 'gemini-3.1-flash-lite',
  name: 'Default (gemini-3.1-flash-lite)',
  description: 'Built-in default model',
  provider: 'gemini'
};

export const BYOKModal: React.FC<BYOKModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSaveSettings,
  availableModels = []
}) => {
  const [selectedProvider, setSelectedProvider] = useState<LLMProvider>(settings.provider || 'gemini');
  const [apiKeyInput, setApiKeyInput] = useState(settings.apiKey || settings.geminiApiKey || '');
  const hasCustomKey = Boolean(apiKeyInput.trim());
  const [modelInput, setModelInput] = useState<string>(
    hasCustomKey ? (settings.model || 'gemini-3.1-flash-lite') : 'gemini-3.1-flash-lite'
  );
  const [liveModels, setLiveModels] = useState<AvailableModel[]>(
    hasCustomKey && availableModels.length > 0 ? availableModels : [DEFAULT_LOCKED_MODEL]
  );
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [validationResult, setValidationResult] = useState<{
    valid: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      const activeProv = settings.provider || 'gemini';
      const key = settings.apiKey || settings.geminiApiKey || '';
      setSelectedProvider(activeProv);
      setApiKeyInput(key);
      const isKeyPresent = Boolean(key.trim());
      setModelInput(isKeyPresent ? (settings.model || 'gemini-3.1-flash-lite') : 'gemini-3.1-flash-lite');
      setValidationResult(null);
      if (isKeyPresent && availableModels.length > 0) {
        setLiveModels(availableModels);
      } else {
        setLiveModels([DEFAULT_LOCKED_MODEL]);
      }
    }
  }, [isOpen, settings, availableModels]);

  // Dynamically query available models ONLY when custom Gemini API key is provided
  useEffect(() => {
    if (!isOpen || selectedProvider !== 'gemini') return;
    const key = apiKeyInput.trim();
    if (!key) {
      setLiveModels([DEFAULT_LOCKED_MODEL]);
      setModelInput('gemini-3.1-flash-lite');
      return;
    }

    let cancelled = false;
    setIsLoadingModels(true);
    fetchAvailableModels('gemini', key)
      .then((res) => {
        if (!cancelled && res.models && res.models.length > 0) {
          setLiveModels(res.models);
          // If current model isn't in new list, pick first available or keep if valid
          if (!res.models.some((m) => m.id === modelInput)) {
            setModelInput(res.models[0].id);
          }
        }
      })
      .catch((err) => {
        console.warn('Live model discovery failed:', err);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingModels(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, selectedProvider, apiKeyInput]);

  if (!isOpen) return null;

  const handleTestKey = async () => {
    if (!apiKeyInput.trim()) {
      setValidationResult({
        valid: false,
        message: `Please enter a valid ${PROVIDERS.find((p) => p.id === selectedProvider)?.name || ''} API key first.`
      });
      return;
    }
    setIsValidating(true);
    setValidationResult(null);

    const res = await validateGeminiApiKey(apiKeyInput.trim());
    setIsValidating(false);
    setValidationResult(res);
  };

  const handleSave = () => {
    const trimmedKey = apiKeyInput.trim();
    onSaveSettings({
      provider: selectedProvider,
      apiKey: trimmedKey,
      geminiApiKey: selectedProvider === 'gemini' ? trimmedKey : settings.geminiApiKey,
      model: modelInput
    });
    onClose();
  };

  const handleClearKey = () => {
    setApiKeyInput('');
    setValidationResult(null);
    onSaveSettings({
      apiKey: '',
      geminiApiKey: selectedProvider === 'gemini' ? '' : settings.geminiApiKey
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="byok-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-lg rounded-2xl bg-white border border-gray-200 shadow-xl overflow-hidden text-gray-900 flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-gray-50/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-gray-100 text-gray-800">
              <Key className="w-4 h-4" />
            </div>
            <div>
              <h2 id="byok-modal-title" className="text-sm font-semibold text-gray-900">
                Bring Your Own Key (BYOK)
              </h2>
              <p className="text-xs text-gray-500">
                Configure your custom AI provider and live models
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close BYOK Settings Modal"
            className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {/* Security Reassurance */}
          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-gray-50 border border-gray-200 text-xs text-gray-600">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-medium text-gray-900">Client-Side Controlled:</span> Your custom key is stored securely in your browser and sent only as an authorization override for direct inference requests.
            </div>
          </div>

          {/* Provider Selector Tabs */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-gray-700 flex items-center justify-between">
              <span>Select AI Provider</span>
              <span className="text-[11px] text-gray-500 font-normal">Active: Google Gemini</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {PROVIDERS.map((prov) => {
                const isSelected = selectedProvider === prov.id;
                return (
                  <button
                    key={prov.id}
                    type="button"
                    onClick={() => {
                      setSelectedProvider(prov.id);
                      setValidationResult(null);
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-medium border text-left flex flex-col justify-between transition min-h-[44px] cursor-pointer ${
                      isSelected
                        ? 'border-gray-900 bg-gray-900 text-white shadow-xs'
                        : 'border-gray-200 bg-white hover:bg-gray-50 text-gray-700'
                    }`}
                  >
                    <span className="font-semibold">{prov.name}</span>
                    <span
                      className={`text-[10px] mt-0.5 font-mono ${
                        isSelected
                          ? 'text-gray-300'
                          : prov.isAvailable
                          ? 'text-emerald-600'
                          : 'text-amber-600'
                      }`}
                    >
                      {prov.isAvailable ? '● Ready' : 'Upcoming'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Notice for upcoming providers */}
          {selectedProvider !== 'gemini' && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 space-y-1">
              <div className="font-semibold flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                Connector Schema Ready
              </div>
              <p className="text-[11px] text-amber-700">
                Support for {PROVIDERS.find((p) => p.id === selectedProvider)?.name} is pre-wired into the Memento backend. Full multi-provider routing is rolling out next. For now, live inference defaults to Google Gemini.
              </p>
            </div>
          )}

          {/* Model Selection Dropdown */}
          <div className="space-y-1.5">
            <label htmlFor="model-select" className="text-xs font-medium text-gray-700 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-gray-500" />
                Target Model
              </span>
              <span className="text-[11px] text-gray-500 flex items-center gap-1 font-mono">
                {isLoadingModels && <RefreshCw className="w-3 h-3 animate-spin text-gray-400" />}
                {hasCustomKey ? `${liveModels.length} models available` : 'Locked (Default Model Only)'}
              </span>
            </label>
            <div className="relative">
              <select
                id="model-select"
                value={modelInput}
                onChange={(e) => setModelInput(e.target.value)}
                disabled={!hasCustomKey}
                className={`w-full rounded-lg bg-white border border-gray-200 px-3 py-2 text-xs text-gray-900 focus:outline-none focus:border-gray-400 min-h-[44px] ${
                  !hasCustomKey ? 'bg-gray-100/70 text-gray-500 cursor-not-allowed opacity-90' : 'cursor-pointer'
                }`}
              >
                {liveModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name || m.id} {m.description ? `— ${m.description}` : ''}
                  </option>
                ))}
              </select>
            </div>
            {!hasCustomKey && (
              <p className="text-[11px] text-gray-500 flex items-center gap-1.5 mt-1 font-sans">
                <Lock className="w-3 h-3 text-amber-600 shrink-0" />
                <span>Enter your custom API key below to unlock the full Gemini model catalog.</span>
              </p>
            )}
          </div>

          {/* API Key Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="gemini-key-input" className="text-xs font-medium text-gray-700">
                {PROVIDERS.find((p) => p.id === selectedProvider)?.name || 'Provider'} API Key
              </label>
              {selectedProvider === 'gemini' && (
                <a
                  href="https://aistudio.google.com/app/apikey"
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-[11px] text-gray-600 hover:text-gray-900 inline-flex items-center gap-1 transition underline"
                >
                  Get Gemini API key
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              )}
            </div>

            <div className="relative">
              <input
                id="gemini-key-input"
                type={showKey ? 'text' : 'password'}
                value={apiKeyInput}
                onChange={(e) => {
                  setApiKeyInput(e.target.value);
                  setValidationResult(null);
                }}
                placeholder={selectedProvider === 'gemini' ? 'AIzaSy...' : 'Enter your custom API key...'}
                className="w-full rounded-lg bg-white border border-gray-200 px-3 py-2 pr-16 text-xs font-mono text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-gray-400 min-h-[44px]"
              />
              <div className="absolute right-2 top-1.5 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowKey(!showKey)}
                  aria-label={showKey ? 'Hide API key' : 'Show API key'}
                  className="p-2 rounded text-gray-400 hover:text-gray-600"
                >
                  {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
                {apiKeyInput && (
                  <button
                    type="button"
                    onClick={handleClearKey}
                    title="Remove saved API key"
                    aria-label="Remove saved API key"
                    className="p-2 rounded text-gray-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
            <p className="text-[11px] text-gray-500">
              Leave blank to use the built-in server demo key with the 50-message quota limit.
            </p>
          </div>

          {/* Validation Feedback */}
          {validationResult && (
            <div
              className={`p-2.5 rounded-lg text-xs flex items-start gap-2 border ${
                validationResult.valid
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              {validationResult.valid ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <span>{validationResult.message}</span>
            </div>
          )}
        </div>

        {/* Modal Actions Footer */}
        <div className="px-6 py-3.5 bg-gray-50 border-t border-gray-200 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleTestKey}
            disabled={isValidating || !apiKeyInput.trim()}
            className="px-3 py-2 rounded-lg text-xs font-medium border border-gray-200 bg-white hover:bg-gray-100 text-gray-700 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer min-h-[44px]"
          >
            {isValidating ? 'Validating...' : 'Test Connection'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg text-xs font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition cursor-pointer min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2 rounded-lg text-xs font-medium bg-gray-900 hover:bg-black text-white transition cursor-pointer shadow-xs min-h-[44px]"
            >
              Save Preferences
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
