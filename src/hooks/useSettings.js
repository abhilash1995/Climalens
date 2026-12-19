import { useCallback, useState } from 'react';
import { DEFAULT_GEMINI_MODEL, DEFAULT_OLLAMA_MODEL, DEFAULT_OLLAMA_URL } from '../translator/llm.js';
import { DEFAULT_OPENROUTER_MODEL } from '../translator/openrouter.js';

const KEY = 'climalens.settings.v1';
// BYOK secrets: setting name -> storage key
const SECRETS = { geminiKey: 'climalens.geminiKey', openrouterKey: 'climalens.openrouterKey' };

export const DEFAULT_SETTINGS = {
  aiEnabled: false,
  provider: 'gemini', // 'gemini' | 'openrouter' | 'ollama'
  geminiModel: DEFAULT_GEMINI_MODEL,
  geminiKey: '',
  openrouterKey: '',
  openrouterModel: DEFAULT_OPENROUTER_MODEL,
  rememberKey: false,
  ollamaUrl: DEFAULT_OLLAMA_URL,
  ollamaModel: DEFAULT_OLLAMA_MODEL,
};

function safeStorage(kind) {
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function load() {
  try {
    const stored = JSON.parse(safeStorage('local')?.getItem(KEY) ?? '{}');
    const secrets = Object.fromEntries(
      Object.entries(SECRETS).map(([name, k]) => [name, safeStorage('local')?.getItem(k) ?? safeStorage('session')?.getItem(k) ?? '']),
    );
    // Never trust a secret that slipped into the non-secret blob.
    for (const name of Object.keys(SECRETS)) delete stored[name];
    return { ...DEFAULT_SETTINGS, ...stored, ...secrets };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/**
 * BYOK settings. Keys (Gemini, OpenRouter) never leave the browser except in the
 * request to that provider. By default they live in sessionStorage (cleared with the
 * tab); "remember" moves them to localStorage. Non-secret settings use localStorage.
 */
export function useSettings() {
  const [settings, setSettings] = useState(load);

  const save = useCallback((next) => {
    const rest = { ...next };
    for (const name of Object.keys(SECRETS)) delete rest[name];
    const local = safeStorage('local');
    const session = safeStorage('session');
    local?.setItem(KEY, JSON.stringify(rest));
    for (const [name, k] of Object.entries(SECRETS)) {
      local?.removeItem(k);
      session?.removeItem(k);
      const value = next[name]?.trim();
      if (value) (next.rememberKey ? local : session)?.setItem(k, value);
    }
    setSettings(next);
  }, []);

  return [settings, save];
}
