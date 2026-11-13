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
  Trash2
} from 'lucide-react';
import { validateGeminiApiKey } from '../utils/gemini';
import { AppSettings } from '../types';

interface BYOKModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSaveSettings: (settings: Partial<AppSettings>) => void;
}

export const BYOKModal: React.FC<BYOKModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSaveSettings
}) => {
  const [apiKeyInput, setApiKeyInput] = useState(settings.geminiApiKey || '');
  const [modelInput, setModelInput] = useState<AppSettings['model']>(settings.model || 'gemini-1.5-flash');
  const [showKey, setShowKey] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [validationResult, setValidationResult] = useState<{
    valid: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setApiKeyInput(settings.geminiApiKey || '');
      setModelInput(settings.model || 'gemini-1.5-flash');
      setValidationResult(null);
    }
  }, [isOpen, settings]);

  if (!isOpen) return null;

  const handleTestKey = async () => {
    if (!apiKeyInput.trim()) {
      setValidationResult({
        valid: false,
        message: 'Please enter a Gemini API key first.'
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
    onSaveSettings({
      geminiApiKey: apiKeyInput.trim(),
      model: modelInput
    });
    onClose();
  };

  const handleClearKey = () => {
    setApiKeyInput('');
    setValidationResult(null);
    onSaveSettings({
      geminiApiKey: ''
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
                Connect directly to Google Gemini 1.5 Flash
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close BYOK Settings Modal"
            className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4 overflow-y-auto">
          {/* Security Reassurance */}
          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-gray-50 border border-gray-200 text-xs text-gray-600">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-medium text-gray-900">Client-Side Only:</span> Your key is stored exclusively in your browser’s localStorage. Inference requests originate directly from your client.
            </div>
          </div>

          {/* Model Selection */}
          <div className="space-y-1.5">
            <label htmlFor="model-select" className="text-xs font-medium text-gray-700 flex items-center justify-between">
              <span>Target Gemini Model</span>
              <span className="text-[11px] text-gray-500 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-amber-500" /> Default: Gemini 1.5 Flash
              </span>
            </label>
            <select
              id="model-select"
              value={modelInput}
              onChange={(e) => setModelInput(e.target.value as AppSettings['model'])}
              className="w-full rounded-lg bg-white border border-gray-200 px-3 py-2 text-xs text-gray-900 focus:outline-none focus:border-gray-400 cursor-pointer"
            >
              <option value="gemini-1.5-flash">Gemini 1.5 Flash (Recommended - fast, high throughput)</option>
              <option value="gemini-2.5-flash">Gemini 2.5 Flash (Next-gen reasoning)</option>
              <option value="gemini-1.5-pro">Gemini 1.5 Pro (Deep complex problem solving)</option>
            </select>
          </div>

          {/* API Key Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="gemini-key-input" className="text-xs font-medium text-gray-700">
                Google Gemini API Key
              </label>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer noopener"
                className="text-[11px] text-gray-600 hover:text-gray-900 inline-flex items-center gap-1 transition underline"
              >
                Get API key
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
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
                placeholder="AIzaSy..."
                className="w-full rounded-lg bg-white border border-gray-200 px-3 py-2 pr-16 text-xs font-mono text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-gray-400"
              />
              <div className="absolute right-2 top-1.5 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowKey(!showKey)}
                  aria-label={showKey ? 'Hide API key' : 'Show API key'}
                  className="p-1 rounded text-gray-400 hover:text-gray-600"
                >
                  {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
                {apiKeyInput && (
                  <button
                    type="button"
                    onClick={handleClearKey}
                    title="Remove saved API key"
                    aria-label="Remove saved API key"
                    className="p-1 rounded text-gray-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
            <p className="text-[11px] text-gray-500">
              Leave blank to use the built-in local prototype simulation mode with realistic persona contextual responses.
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
            className="px-3 py-1.5 rounded-lg text-xs font-medium border border-gray-200 bg-white hover:bg-gray-100 text-gray-700 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
          >
            {isValidating ? 'Validating...' : 'Test Connection'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-1.5 rounded-lg text-xs font-medium bg-gray-900 hover:bg-black text-white transition cursor-pointer shadow-xs"
            >
              Save Preferences
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
