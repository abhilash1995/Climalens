import { useState } from 'react';
import { GEMINI_MODELS } from '../translator/llm.js';
import OpenRouterSettings from './OpenRouterSettings.jsx';

const PROVIDERS = [
  { id: 'gemini', label: 'Google Gemini', hint: 'Free tier key from Google AI Studio' },
  { id: 'openrouter', label: 'OpenRouter', hint: 'One key, hundreds of models, free router' },
  { id: 'ollama', label: 'Local Ollama', hint: 'Runs on your machine, no key' },
];

const inputCls = 'mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100';

export default function SettingsModal({ settings, onSave, onClose, initialProvider }) {
  const [draft, setDraft] = useState(() => ({ ...settings, provider: initialProvider ?? settings.provider }));
  const setField = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
  const set = (k) => (e) => setField(k, e.target.type === 'checkbox' ? e.target.checked : e.target.value);

  const missingKey =
    draft.aiEnabled &&
    ((draft.provider === 'gemini' && !draft.geminiKey?.trim()) || (draft.provider === 'openrouter' && !draft.openrouterKey?.trim()));

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <h2 id="settings-title" className="text-lg font-semibold text-slate-100">
              AI rewording (optional, bring your own key)
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              The brief works with no keys. AI only rewords it: the severity score always comes from the fixed rules, and any AI wording that
              changes the severity or adds numbers not in the data is thrown out.
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-200" aria-label="Close settings">
            ✕
          </button>
        </div>

        <label className="mt-5 flex items-center gap-2 text-sm text-slate-200">
          <input type="checkbox" checked={draft.aiEnabled} onChange={set('aiEnabled')} className="h-4 w-4 accent-cyan-500" />
          Use AI to reword the buyer brief
        </label>

        <fieldset className="mt-4 space-y-3" disabled={!draft.aiEnabled}>
          <legend className="sr-only">Provider</legend>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="AI provider">
            {PROVIDERS.map((p) => (
              <label
                key={p.id}
                className={`cursor-pointer rounded-lg border px-2.5 py-2 text-sm ${draft.provider === p.id ? 'border-cyan-400 text-cyan-200' : 'border-slate-700 text-slate-300'}`}
              >
                <input type="radio" name="provider" value={p.id} checked={draft.provider === p.id} onChange={set('provider')} className="sr-only" />
                <span className="block font-medium">{p.label}</span>
                <span className="block text-[10px] text-slate-500">{p.hint}</span>
              </label>
            ))}
          </div>

          {draft.provider === 'gemini' && (
            <>
              <label className="block text-xs text-slate-400">
                Gemini API key
                <input type="password" value={draft.geminiKey} onChange={set('geminiKey')} placeholder="AIza…" autoComplete="off" className={inputCls} />
              </label>
              <label className="block text-xs text-slate-400">
                Model id
                <input list="gemini-models" value={draft.geminiModel} onChange={set('geminiModel')} className={inputCls} />
                <datalist id="gemini-models">
                  {GEMINI_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.note}
                    </option>
                  ))}
                </datalist>
              </label>
            </>
          )}

          {draft.provider === 'openrouter' && <OpenRouterSettings draft={draft} setField={setField} />}

          {draft.provider === 'ollama' && (
            <>
              <label className="block text-xs text-slate-400">
                Ollama URL
                <input value={draft.ollamaUrl} onChange={set('ollamaUrl')} className={inputCls} />
              </label>
              <label className="block text-xs text-slate-400">
                Model
                <input value={draft.ollamaModel} onChange={set('ollamaModel')} className={inputCls} />
              </label>
              <p className="text-[11px] text-slate-500">
                Start Ollama with <code className="text-slate-300">OLLAMA_ORIGINS=&lt;this site's origin&gt;</code> so the browser is allowed to call it.
              </p>
            </>
          )}

          {draft.provider !== 'ollama' && (
            <label className="flex items-center gap-2 text-xs text-slate-400">
              <input type="checkbox" checked={draft.rememberKey} onChange={set('rememberKey')} className="accent-cyan-500" />
              Remember keys on this device (otherwise cleared when the tab closes)
            </label>
          )}
        </fieldset>

        <p className="mt-4 text-[11px] text-slate-500">
          Keys stay in this browser and are sent only to the provider you pick. Nothing goes to a ClimaLens server (there isn’t one).
        </p>
        {missingKey && <p className="mt-2 text-xs text-amber-300">Add a key for {PROVIDERS.find((p) => p.id === draft.provider).label}, or AI rewording stays off.</p>}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-slate-300 hover:bg-slate-800">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
