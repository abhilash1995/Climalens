import { useState } from 'react';
import JsonView from './JsonView.jsx';
import CopyButton from './CopyButton.jsx';
import { SNIPPET_LANGS, buildSnippet } from '../snippets/snippets.js';

const ENDPOINT_TABS = [
  { id: 'airQuality', label: 'Air Quality' },
  { id: 'weather', label: 'Weather' },
  { id: 'geocoding', label: 'Geocoding' },
];

function StatusBadge({ call }) {
  if (!call) return <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400">not called</span>;
  if (call.pending) return <span className="animate-pulse rounded bg-slate-800 px-2 py-0.5 text-[11px] text-cyan-300">pending…</span>;
  const s = call.status;
  const cls = s && s < 300 ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' : s && s < 500 ? 'bg-amber-500/15 text-amber-300 border-amber-500/40' : 'bg-rose-500/15 text-rose-300 border-rose-500/40';
  return (
    <span className={`rounded border px-2 py-0.5 font-mono text-[11px] ${cls}`} data-testid="status-badge">
      {s ? `HTTP ${s}` : call.error?.toLowerCase().includes('timed out') ? 'TIMEOUT' : 'NETWORK ERROR'}
    </span>
  );
}

export default function DevInspector({ calls, location, lastQuery }) {
  const [open, setOpen] = useState(false);
  const [endpoint, setEndpoint] = useState('airQuality');
  const [view, setView] = useState('response');
  const [lang, setLang] = useState('curl');
  const call = calls[endpoint];
  const snippet = buildSnippet(lang, endpoint, { lat: location.lat, lon: location.lon, query: lastQuery || 'Bengaluru' });
  const aqCall = calls.airQuality;

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/80" aria-label="Developer API Inspector">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between px-5 py-3 text-left" aria-expanded={open}>
        <span className="flex items-center gap-3">
          <span className="font-mono text-sm font-semibold text-cyan-300">{'</>'} Developer API Inspector</span>
          <StatusBadge call={aqCall} />
          {aqCall?.latencyMs != null && <span className="font-mono text-[11px] text-slate-400">{aqCall.latencyMs} ms</span>}
        </span>
        <span className="text-xs text-slate-400">{open ? 'Collapse ▲' : 'Expand ▼'}</span>
      </button>

      {open && (
        <div className="border-t border-slate-800 px-5 pb-5 pt-4">
          <div className="flex flex-wrap gap-1.5">
            {ENDPOINT_TABS.map((t) => (
              <button key={t.id} type="button" onClick={() => setEndpoint(t.id)} className={`rounded-md px-3 py-1 text-xs font-medium ${endpoint === t.id ? 'bg-slate-700 text-slate-100' : 'text-slate-400 hover:bg-slate-800'}`}>
                {t.label}
              </button>
            ))}
          </div>

          <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-sky-300">GET</span>
              <StatusBadge call={call} />
              {call?.latencyMs != null && <span className="font-mono text-[11px] text-slate-400">{call.latencyMs} ms</span>}
              {call?.bytes != null && <span className="font-mono text-[11px] text-slate-500">{(call.bytes / 1024).toFixed(1)} KB</span>}
              {call?.url && <CopyButton text={call.url} label="Copy URL" className="ml-auto" />}
            </div>
            <p className="mt-2 break-all font-mono text-[11.5px] text-slate-300" data-testid="endpoint-url">
              {call?.url ?? (endpoint === 'geocoding' ? 'Search for a place to see the geocoding call.' : '—')}
            </p>
            {call?.error && <p className="mt-1 text-xs text-rose-300">{call.error}</p>}
          </div>

          <div className="mt-3 flex gap-1.5">
            {['response', 'snippets'].map((v) => (
              <button key={v} type="button" onClick={() => setView(v)} className={`rounded-md px-3 py-1 text-xs font-medium ${view === v ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:bg-slate-800'}`}>
                {v === 'response' ? 'Raw JSON' : 'Code snippets'}
              </button>
            ))}
          </div>

          {view === 'response' ? (
            <div className="mt-2">
              {call?.data ? (
                <>
                  <div className="mb-1 flex justify-end">
                    <CopyButton text={JSON.stringify(call.data, null, 2)} label="Copy JSON" />
                  </div>
                  <JsonView value={call.data} />
                </>
              ) : (
                <p className="text-xs text-slate-500">{call?.pending ? 'Waiting for response…' : 'No response body yet.'}</p>
              )}
            </div>
          ) : (
            <div className="mt-2">
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                {SNIPPET_LANGS.map((l) => (
                  <button key={l.id} type="button" onClick={() => setLang(l.id)} className={`rounded-md border px-2.5 py-1 text-xs ${lang === l.id ? 'border-cyan-400 text-cyan-200' : 'border-slate-700 text-slate-400'}`}>
                    {l.label}
                  </button>
                ))}
                <CopyButton text={snippet} label="Copy snippet" className="ml-auto" />
              </div>
              <pre className="max-h-80 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-[11.5px] leading-relaxed text-slate-200" data-testid="snippet">
                {snippet}
              </pre>
              <p className="mt-1 text-[11px] text-slate-500">
                Populated with the pinned point ({location.lat}, {location.lon}). Free for non-commercial use; no API key needed.
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
