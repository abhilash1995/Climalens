import { useState } from 'react';
import { formatValue } from '../lib/format.js';

export default function RiskBanner({ assessment, placeName }) {
  const [open, setOpen] = useState(false);
  if (!assessment.available) {
    return (
      <section className="rounded-2xl border border-slate-700 bg-slate-900 p-5" aria-live="polite">
        <p className="text-xs uppercase tracking-wider text-slate-400">Risk severity</p>
        <p className="mt-1 text-xl font-semibold text-slate-200">Not assessed: no pollutant data for this point</p>
        <p className="mt-1 text-sm text-slate-400">
          Open-Meteo returned null for every pollutant here. ClimaLens will not guess a severity.
        </p>
      </section>
    );
  }
  const { severity, overallAqi, primaryDriver } = assessment;
  return (
    <section
      className="rounded-2xl border p-5"
      style={{ borderColor: `${severity.color}66`, background: `linear-gradient(135deg, ${severity.color}22, transparent 70%)` }}
      aria-live="polite"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-slate-400">Deterministic risk severity · {placeName}</p>
          <p className="mt-1 text-2xl font-bold" style={{ color: severity.color }} data-testid="severity-label">
            {severity.label}
            {severity.detail && severity.detail !== severity.label ? (
              <span className="ml-2 align-middle text-sm font-medium text-slate-300">({severity.detail})</span>
            ) : null}
          </p>
          <p className="mt-1 text-sm text-slate-300">
            Primary driver: <strong className="text-slate-100" data-testid="primary-driver">{primaryDriver ? primaryDriver.name : 'Composite index'}</strong>
            {primaryDriver && (
              <span className="text-slate-400"> · {formatValue(primaryDriver.concentration, { unit: 'µg/m³' })} · sub-index {primaryDriver.subIndex}</span>
            )}
          </p>
        </div>
        <div className="text-right">
          <p className="text-5xl font-black tabular-nums" style={{ color: severity.color }}>
            {overallAqi}
          </p>
          <p className="text-xs text-slate-400">US AQI (worst-case of EPA sub-indices)</p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2 text-xs text-slate-400">
        <span
          className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-emerald-300"
          title="This score comes from fixed US EPA / WHO rules in code. AI is never used to score risk; if AI is turned on, it only rewords the buyer brief below."
          data-testid="score-source"
        >
          🔒 Scored by fixed EPA rules · AI never changes it
        </span>
        <button type="button" onClick={() => setOpen((o) => !o)} className="underline decoration-dotted hover:text-slate-200">
          {open ? 'Hide' : 'Show'} audit trail
        </button>
      </div>
      {open && (
        <ol className="mt-3 list-decimal space-y-1 pl-5 font-mono text-xs text-slate-300">
          {assessment.audit.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
      )}
    </section>
  );
}
