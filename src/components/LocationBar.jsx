import { useRef, useState } from 'react';
import { PRESET_CITIES } from '../config/cities.js';
import { fetchGeocoding, geocodingResults } from '../lib/openMeteo.js';
import { parseCoordinates } from '../lib/format.js';

export default function LocationBar({ location, onSelect, onGeocodeCall }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [status, setStatus] = useState('idle');
  const [message, setMessage] = useState('');
  const ctrl = useRef(null);

  async function submit(e) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    const coords = parseCoordinates(q);
    if (coords) {
      setResults(null);
      setMessage('');
      onSelect({ ...coords, name: null });
      return;
    }
    if (q.length < 2) {
      setMessage('Type at least 2 characters.');
      return;
    }
    ctrl.current?.abort();
    ctrl.current = new AbortController();
    setStatus('loading');
    setMessage('');
    try {
      const record = await fetchGeocoding(q, { signal: ctrl.current.signal });
      onGeocodeCall?.(record, q);
      const list = geocodingResults(record);
      setResults(list);
      setStatus('idle');
      if (!list.length) setMessage(`No places match “${q}”. Try a city name or “lat, lon”.`);
    } catch (err) {
      if (err.kind === 'aborted') return;
      onGeocodeCall?.(err.record ?? { error: err.message }, q);
      setStatus('idle');
      setResults(null);
      setMessage(`Search failed: ${err.message}`);
    }
  }

  function pick(r) {
    onSelect({
      lat: r.latitude,
      lon: r.longitude,
      name: [r.name, r.admin1, r.country].filter(Boolean).join(', '),
    });
    setResults(null);
    setQuery('');
  }

  return (
    <div className="space-y-3">
      <form onSubmit={submit} className="relative" role="search">
        <label htmlFor="place-search" className="sr-only">
          Search a city or enter coordinates
        </label>
        <div className="flex gap-2">
          <input
            id="place-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search a city, or type “12.97, 77.59”"
            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            autoComplete="off"
          />
          <button
            type="submit"
            className="rounded-xl bg-cyan-500 px-4 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60"
            disabled={status === 'loading'}
          >
            {status === 'loading' ? '…' : 'Go'}
          </button>
        </div>
        {results && results.length > 0 && (
          <ul className="absolute z-[1000] mt-1 w-full overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-xl" role="listbox">
            {results.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => pick(r)}
                  className="flex w-full items-center justify-between px-3.5 py-2 text-left text-sm text-slate-200 hover:bg-slate-800"
                >
                  <span>
                    {r.name}
                    <span className="text-slate-500">{[r.admin1, r.country].filter(Boolean).length ? ` · ${[r.admin1, r.country].filter(Boolean).join(', ')}` : ''}</span>
                  </span>
                  <span className="font-mono text-xs text-slate-500">
                    {r.latitude.toFixed(2)}, {r.longitude.toFixed(2)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {message && <p className="mt-1.5 text-xs text-amber-300">{message}</p>}
      </form>
      <div className="flex flex-wrap gap-1.5" aria-label="Quick-jump cities">
        {PRESET_CITIES.map((c) => {
          const active = location?.presetId === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelect({ lat: c.lat, lon: c.lon, name: `${c.name}, ${c.country}`, presetId: c.id })}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                active
                  ? 'border-cyan-400 bg-cyan-400/15 text-cyan-200'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
              }`}
            >
              {c.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
