import { formatValue, NA_LABEL } from '../lib/format.js';

export default function PollenPanel({ pollen }) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-sm font-semibold text-slate-200">Pollen (grains/m³)</h3>
        {!pollen.available && <span className="text-[11px] text-slate-500">CAMS Europe only, seasonal</span>}
      </div>
      <ul className="grid grid-cols-3 gap-2" data-testid="pollen-list">
        {pollen.items.map((p) => (
          <li key={p.key} className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-2">
            <p className="text-[11px] text-slate-400">{p.name}</p>
            <p className={p.value === null ? 'text-xs text-slate-500' : 'text-sm font-semibold text-slate-100'}>
              {p.value === null ? NA_LABEL : formatValue(p.value)}
            </p>
            {p.value !== null && <p className="text-[10px] text-slate-500">{p.value === 0 ? 'None / off-season' : p.band}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
