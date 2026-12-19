import { useEffect, useRef, useState } from 'react';
import { checkOpenRouterKey, fetchOpenRouterModels, DEFAULT_OPENROUTER_MODEL } from '../translator/openrouter.js';

const usd = (n) => (n === null || n === undefined ? 'no limit' : `$${Number(n).toFixed(2)}`);

/** OpenRouter BYOK panel: key entry + test, live model picker (free models first). */
export default function OpenRouterSettings({ draft, setField }) {
  const [showKey, setShowKey] = useState(false);
  const [keyCheck, setKeyCheck] = useState({ status: 'idle' });
  const [models, setModels] = useState({ status: 'idle', list: [] });
  const [freeOnly, setFreeOnly] = useState(true);
  const ctrl = useRef(null);

  useEffect(() => () => ctrl.current?.abort(), []);

  async function testKey() {
    ctrl.current?.abort();
    ctrl.current = new AbortController();
    setKeyCheck({ status: 'loading' });
    const r = await checkOpenRouterKey(draft.openrouterKey, { signal: ctrl.current.signal });
    setKeyCheck({ status: r.ok ? 'ok' : 'error', ...r });
  }

  async function loadModels() {
    setModels({ status: 'loading', list: [] });
    try {
      const list = await fetchOpenRouterModels();
      setModels({ status: 'ok', list });
    } catch (err) {
      setModels({ status: 'error', list: [], message: err.message });
    }
  }

  const shown = models.list.filter((m) => !freeOnly || m.free);
  const current = draft.openrouterModel || DEFAULT_OPENROUTER_MODEL;

  return (
    <div className="space-y-3" data-testid="openrouter-settings">
      <label className="block text-xs text-slate-400" htmlFor="openrouter-key">
        OpenRouter API key
      </label>
      <div className="flex gap-2">
        <input
          id="openrouter-key"
          type={showKey ? 'text' : 'password'}
          value={draft.openrouterKey}
          onChange={(e) => {
            setField('openrouterKey', e.target.value);
            setKeyCheck({ status: 'idle' });
          }}
          placeholder="sk-or-v1-…"
          autoComplete="off"
          spellCheck={false}
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100"
        />
        <button type="button" onClick={() => setShowKey((s) => !s)} className="rounded-lg border border-slate-700 px-2.5 text-xs text-slate-300 hover:border-slate-500" aria-label={showKey ? 'Hide key' : 'Show key'}>
          {showKey ? 'Hide' : 'Show'}
        </button>
        <button
          type="button"
          onClick={testKey}
          disabled={!draft.openrouterKey?.trim() || keyCheck.status === 'loading'}
          className="whitespace-nowrap rounded-lg border border-cyan-500/60 px-3 text-xs font-medium text-cyan-200 hover:bg-cyan-500/10 disabled:opacity-50"
        >
          {keyCheck.status === 'loading' ? 'Testing…' : 'Test key'}
        </button>
      </div>

      {keyCheck.status === 'ok' && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200" role="status" data-testid="openrouter-key-status">
          Key works{keyCheck.label ? ` · ${keyCheck.label}` : ''} · {keyCheck.isFreeTier ? 'free tier' : 'paid credits'} · credit left on key: {usd(keyCheck.limitRemaining)}
          {keyCheck.freeDaily?.remaining != null && ` · free-model requests left today: ${keyCheck.freeDaily.remaining}/${keyCheck.freeDaily.limit}`}
        </div>
      )}
      {keyCheck.status === 'error' && (
        <p className="text-xs text-rose-300" role="alert" data-testid="openrouter-key-status">
          {keyCheck.message}
        </p>
      )}

      <div>
        <div className="flex items-center justify-between">
          <label className="text-xs text-slate-400" htmlFor="openrouter-model">
            Model id
          </label>
          <div className="flex items-center gap-3 text-[11px]">
            {models.status === 'ok' && (
              <label className="flex items-center gap-1 text-slate-400">
                <input type="checkbox" checked={freeOnly} onChange={(e) => setFreeOnly(e.target.checked)} className="accent-cyan-500" />
                Free only
              </label>
            )}
            <button type="button" onClick={loadModels} className="text-cyan-300 underline decoration-dotted hover:text-cyan-200" disabled={models.status === 'loading'}>
              {models.status === 'loading' ? 'Loading…' : models.status === 'ok' ? 'Refresh list' : 'Load live model list'}
            </button>
          </div>
        </div>
        {models.status === 'ok' ? (
          <select
            id="openrouter-model"
            value={shown.some((m) => m.id === current) ? current : ''}
            onChange={(e) => setField('openrouterModel', e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100"
          >
            {!shown.some((m) => m.id === current) && <option value="">{current} (not in this list)</option>}
            {shown.map((m) => (
              <option key={m.id} value={m.id}>
                {m.free ? '🆓 ' : ''}
                {m.id}
              </option>
            ))}
          </select>
        ) : (
          <input
            id="openrouter-model"
            value={current}
            onChange={(e) => setField('openrouterModel', e.target.value)}
            spellCheck={false}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100"
          />
        )}
        <p className="mt-1 text-[11px] text-slate-500">
          {models.status === 'ok'
            ? `${shown.length} models that support JSON output${freeOnly ? ' and cost nothing' : ''}, from OpenRouter's live catalog.`
            : models.status === 'error'
              ? `Couldn't load the list: ${models.message} You can still type a model id.`
              : 'Default openrouter/free picks a free model per request at zero cost. Load the live list to pin a specific model.'}
        </p>
      </div>

      <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-200/90">
        This key is used from your browser. Create a dedicated OpenRouter key with a small credit limit for ClimaLens, and rotate it if you share
        your screen with it visible.
      </p>
    </div>
  );
}
