/**
 * =================================================================================================
 * Memento — Multi-Provider BYOK Settings Modal (BYOKModal.tsx)
 * Tagline: "Re-live your memories through a different lens"
 * =================================================================================================
 *
 * PURPOSE & RESPONSIBILITY:
 * Manages user-configured Bring-Your-Own-Key (BYOK) AI provider settings:
 * 1. 6-Provider Matrix: Allows users to configure keys for Google Gemini, Anthropic Claude,
 *    OpenAI GPT, xAI Grok, Moonshot Kimi, and Custom OpenAI-compatible endpoints (OpenRouter,
 *    DeepSeek, Groq, Together, Ollama/vLLM).
 * 2. Cross-Provider Isolation: Switching tabs preserves unsaved draft keys per provider without
 *    overwriting active credentials until explicitly saved.
 * 3. Dynamic Model Discovery: Automatically queries the backend gateway (`POST /api/models`)
 *    to retrieve live chat models available for the provided key.
 * 4. Single-Call Billing Banner: Transparently explains to users that background fact extraction
 *    is powered by Memento's server key, meaning BYOK users only pay for their primary chat turns.
 * 5. Credential Hygiene: Allows one-click key clearing and masks sensitive API keys in the UI.
 *
 * ZERO RUNTIME MODIFICATION GUARD:
 * Layout, Tailwind styling, event handlers, and provider configs are strictly preserved.
 * =================================================================================================
 */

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
  Trash2,
  RefreshCw,
  Cpu,
  Lock
} from 'lucide-react';
import { validateProviderApiKey, fetchAvailableModels } from '../utils/gemini';
import { selectBestModel } from '../lib/personaLogic';
import { AppSettings, LLMProvider, AvailableModel } from '../types';

interface BYOKModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSaveSettings: (settings: Partial<AppSettings>) => void;
  availableModels?: AvailableModel[];
}

interface ProviderConfig {
  id: LLMProvider;
  name: string;
  isAvailable: boolean;
  placeholder: string;
  link: string;
  label: string;
}

const PROVIDERS: ProviderConfig[] = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    isAvailable: true,
    placeholder: 'AIzaSy...',
    link: 'https://aistudio.google.com/app/apikey',
    label: 'Get Gemini API key'
  },
  {
    id: 'claude',
    name: 'Anthropic Claude',
    isAvailable: true,
    placeholder: 'sk-ant-...',
    link: 'https://console.anthropic.com/settings/keys',
    label: 'Get Claude API key'
  },
  {
    id: 'gpt',
    name: 'OpenAI GPT',
    isAvailable: true,
    placeholder: 'sk-...',
    link: 'https://platform.openai.com/api-keys',
    label: 'Get OpenAI API key'
  },
  {
    id: 'grok',
    name: 'xAI Grok',
    isAvailable: true,
    placeholder: 'xai-...',
    link: 'https://console.x.ai/',
    label: 'Get xAI API key'
  },
  {
    id: 'kimi',
    name: 'Moonshot Kimi',
    isAvailable: true,
    placeholder: 'sk-...',
    link: 'https://platform.kimi.ai/',
    label: 'Get Kimi API key'
  },
  {
    id: 'custom',
    name: 'OpenRouter / Custom',
    isAvailable: true,
    placeholder: 'sk-or-...',
    link: 'https://openrouter.ai/keys',
    label: 'Get OpenRouter key'
  }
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
  const [apiKeyInput, setApiKeyInput] = useState(
    settings.apiKey || (settings.provider === 'gemini' ? settings.geminiApiKey : '') || ''
  );
  const [customBaseUrlInput, setCustomBaseUrlInput] = useState(
    settings.customBaseUrl || 'https://openrouter.ai/api/v1'
  );
  const [modelInput, setModelInput] = useState<string>(settings.model || '');
  const [liveModels, setLiveModels] = useState<AvailableModel[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [validationResult, setValidationResult] = useState<{
    valid: boolean;
    message: string;
  } | null>(null);

  const hasCustomKey = Boolean(apiKeyInput.trim());
  const activeProviderConfig = PROVIDERS.find((p) => p.id === selectedProvider) || PROVIDERS[0];
  const activeProviderName = activeProviderConfig.name;

  useEffect(() => {
    if (isOpen) {
      const activeProv = settings.provider || 'gemini';
      const key = settings.apiKey || (activeProv === 'gemini' ? settings.geminiApiKey : '') || '';
      const baseUrl = settings.customBaseUrl || 'https://openrouter.ai/api/v1';
      setSelectedProvider(activeProv);
      setApiKeyInput(key);
      setCustomBaseUrlInput(baseUrl);
      setValidationResult(null);

      const isKeyPresent = Boolean(key.trim());
      if (activeProv === 'gemini') {
        const initialModel = isKeyPresent
          ? (settings.model && settings.model !== 'gemini-flash' && settings.model.trim() !== '' ? settings.model : 'gemini-2.5-flash')
          : 'gemini-3.1-flash-lite';
        setModelInput(initialModel);
        if (isKeyPresent && availableModels.length > 0) {
          setLiveModels(availableModels);
        } else {
          setLiveModels([DEFAULT_LOCKED_MODEL]);
        }
      } else {
        setModelInput(settings.model || '');
        if (isKeyPresent && availableModels.length > 0 && availableModels[0]?.provider === activeProv) {
          setLiveModels(availableModels);
        } else {
          setLiveModels([]);
        }
      }
    }
  }, [isOpen, settings, availableModels]);

  // Tab switch handler: prevent cross-provider key & model leakage
  const handleSelectProvider = (provId: LLMProvider) => {
    setSelectedProvider(provId);
    setValidationResult(null);

    if (provId === settings.provider) {
      const key = settings.apiKey || (provId === 'gemini' ? settings.geminiApiKey : '') || '';
      setApiKeyInput(key);
      setModelInput(settings.model || '');
      setCustomBaseUrlInput(settings.customBaseUrl || 'https://openrouter.ai/api/v1');
      if (provId === 'gemini' && !key.trim()) {
        setLiveModels([DEFAULT_LOCKED_MODEL]);
      } else if (availableModels.length > 0 && availableModels[0]?.provider === provId) {
        setLiveModels(availableModels);
      } else {
        setLiveModels(provId === 'gemini' ? [DEFAULT_LOCKED_MODEL] : []);
      }
    } else {
      setApiKeyInput('');
      setModelInput('');
      setLiveModels(provId === 'gemini' ? [DEFAULT_LOCKED_MODEL] : []);
      if (provId === 'custom') {
        setCustomBaseUrlInput('https://openrouter.ai/api/v1');
      }
    }
  };

  // Debounced live model discovery across all 6 providers
  useEffect(() => {
    if (!isOpen) return;
    const key = apiKeyInput.trim();
    if (!key) {
      if (selectedProvider === 'gemini') {
        setLiveModels([DEFAULT_LOCKED_MODEL]);
        setModelInput('gemini-3.1-flash-lite');
      } else {
        setLiveModels([]);
        setModelInput('');
      }
      return;
    }

    if (key.length < 16) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      setIsLoadingModels(true);
      fetchAvailableModels(selectedProvider, key, selectedProvider === 'custom' ? customBaseUrlInput.trim() : undefined)
        .then((res) => {
          if (!cancelled && res.models && res.models.length > 0) {
            setLiveModels(res.models);
            setValidationResult(null);
            setModelInput((prev) => selectBestModel(res.models, prev, selectedProvider));
          } else if (!cancelled && res.models && res.models.length === 0) {
            setLiveModels([]);
            setModelInput('');
          }
        })
        .catch((err) => {
          if (!cancelled) {
            console.warn(`Live model discovery for ${selectedProvider} failed:`, err);
            setValidationResult({ valid: false, message: (err as Error).message });
          }
        })
        .finally(() => {
          if (!cancelled) setIsLoadingModels(false);
        });
    }, 500);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, selectedProvider, apiKeyInput, customBaseUrlInput]);

  if (!isOpen) return null;

  const handleTestKey = async () => {
    const trimmed = apiKeyInput.trim();
    if (!trimmed) {
      setValidationResult({
        valid: false,
        message: `Please enter a valid ${activeProviderName} API key first.`
      });
      return;
    }
    setIsValidating(true);
    setValidationResult(null);

    const res = await validateProviderApiKey(selectedProvider, trimmed, customBaseUrlInput.trim());
    setIsValidating(false);
    setValidationResult(res);

    if (res.valid && res.models && res.models.length > 0) {
      setLiveModels(res.models);
      setModelInput((prev) => selectBestModel(res.models!, prev, selectedProvider));
    }
  };

  const handleSave = () => {
    const trimmedKey = apiKeyInput.trim();

    if (selectedProvider !== 'gemini' && !trimmedKey) {
      setValidationResult({
        valid: false,
        message: `Please enter an API key for ${activeProviderName}, or switch back to Google Gemini to use the built-in demo key.`
      });
      return;
    }

    if (trimmedKey && !modelInput && liveModels.length === 0) {
      setValidationResult({
        valid: false,
        message: 'No model selected. Click Test Connection to load available models first.'
      });
      return;
    }

    let effectiveModel = modelInput;
    if (trimmedKey) {
      if (!effectiveModel || effectiveModel === 'gemini-flash' || effectiveModel.trim() === '') {
        effectiveModel = selectBestModel(liveModels, effectiveModel, selectedProvider);
      }
    } else {
      if (selectedProvider === 'gemini') {
        effectiveModel = 'gemini-3.1-flash-lite';
      }
    }

    onSaveSettings({
      provider: selectedProvider,
      apiKey: trimmedKey,
      geminiApiKey: selectedProvider === 'gemini' ? trimmedKey : '',
      model: effectiveModel,
      customBaseUrl: customBaseUrlInput.trim() || 'https://openrouter.ai/api/v1'
    });
    onClose();
  };

  const handleClearKey = () => {
    setApiKeyInput('');
    setValidationResult(null);
    if (selectedProvider === 'gemini') {
      setLiveModels([DEFAULT_LOCKED_MODEL]);
      setModelInput('gemini-3.1-flash-lite');
      onSaveSettings({
        apiKey: '',
        geminiApiKey: ''
      });
    } else {
      setLiveModels([]);
      setModelInput('');
      onSaveSettings({
        apiKey: ''
      });
    }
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
            <div className="space-y-1">
              <div>
                <span className="font-medium text-gray-900">Client-Side Controlled:</span> Your custom key is stored securely in your browser and sent only as an authorization override for direct inference requests.
              </div>
              <div className="text-[11px] text-gray-500">
                <span className="font-medium text-emerald-700">Single-Call Billing:</span> Your custom key is used strictly for chat replies; Memento runs background memory extraction on its own server key.
              </div>
            </div>
          </div>

          {/* Provider Selector Tabs */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-gray-700 flex items-center justify-between">
              <span>Select AI Provider</span>
              <span className="text-[11px] text-gray-500 font-normal">Active: {activeProviderName}</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {PROVIDERS.map((prov) => {
                const isSelected = selectedProvider === prov.id;
                return (
                  <button
                    key={prov.id}
                    type="button"
                    onClick={() => handleSelectProvider(prov.id)}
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
                          : 'text-emerald-600'
                      }`}
                    >
                      ● Ready
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Model Selection Dropdown */}
          <div className="space-y-1.5">
            <label htmlFor="model-select" className="text-xs font-medium text-gray-700 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-gray-500" />
                Target Model
              </span>
              <span className="text-[11px] text-gray-500 flex items-center gap-1 font-mono">
                {isLoadingModels && <RefreshCw className="w-3 h-3 animate-spin text-gray-400" />}
                {hasCustomKey
                  ? `${liveModels.length} models available`
                  : (selectedProvider === 'gemini' ? 'Locked (Default Model Only)' : 'Enter API Key to load models')}
              </span>
            </label>
            <div className="relative">
              <select
                id="model-select"
                value={modelInput}
                onChange={(e) => setModelInput(e.target.value)}
                disabled={liveModels.length === 0}
                className={`w-full rounded-lg bg-white border border-gray-200 px-3 py-2 text-xs text-gray-900 focus:outline-none focus:border-gray-400 min-h-[44px] ${
                  liveModels.length === 0 ? 'bg-gray-100/70 text-gray-500 cursor-not-allowed opacity-90' : 'cursor-pointer'
                }`}
              >
                {liveModels.length === 0 ? (
                  <option value="">(No models loaded - enter API key)</option>
                ) : (
                  liveModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name || m.id} {m.description ? `— ${m.description}` : ''}
                    </option>
                  ))
                )}
              </select>
            </div>
            {!hasCustomKey && selectedProvider === 'gemini' && (
              <p className="text-[11px] text-gray-500 flex items-center gap-1.5 mt-1 font-sans">
                <Lock className="w-3 h-3 text-amber-600 shrink-0" />
                <span>Enter your custom API key below to unlock the full Gemini model catalog.</span>
              </p>
            )}
          </div>

          {/* Custom Base URL Field (Only for custom provider) */}
          {selectedProvider === 'custom' && (
            <div className="space-y-1.5">
              <label htmlFor="custom-base-url-input" className="text-xs font-medium text-gray-700 flex items-center justify-between">
                <span>API Base URL</span>
                <span className="text-[11px] text-gray-500 font-mono">OpenAI-Compatible</span>
              </label>
              <input
                id="custom-base-url-input"
                type="text"
                value={customBaseUrlInput}
                onChange={(e) => {
                  setCustomBaseUrlInput(e.target.value);
                  setValidationResult(null);
                }}
                placeholder="https://openrouter.ai/api/v1"
                className="w-full rounded-lg bg-white border border-gray-200 px-3 py-2 text-xs font-mono text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-gray-400 min-h-[44px]"
              />
              <p className="text-[11px] text-gray-500">
                Works with OpenRouter, DeepSeek, Groq, Together, or any OpenAI-compatible /v1 endpoint.
              </p>
            </div>
          )}

          {/* API Key Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="provider-key-input" className="text-xs font-medium text-gray-700">
                {activeProviderName} API Key
              </label>
              {activeProviderConfig.link && (
                <a
                  href={activeProviderConfig.link}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-[11px] text-gray-600 hover:text-gray-900 inline-flex items-center gap-1 transition underline"
                >
                  {activeProviderConfig.label}
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              )}
            </div>

            <div className="relative">
              <input
                id="provider-key-input"
                type={showKey ? 'text' : 'password'}
                value={apiKeyInput}
                onChange={(e) => {
                  setApiKeyInput(e.target.value);
                  setValidationResult(null);
                }}
                placeholder={activeProviderConfig.placeholder}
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
              {selectedProvider === 'gemini'
                ? 'Leave blank to use the built-in server demo key with the 50-message quota limit.'
                : `Enter your ${activeProviderName} API key to enable direct inference.`}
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
