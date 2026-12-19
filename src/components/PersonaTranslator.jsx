import { useEffect, useMemo, useState } from 'react';
import { PERSONAS } from '../translator/personas.js';
import { translateRuleBased, factSheet } from '../translator/ruleTranslator.js';
import { enhanceBrief, providerReady } from '../translator/llm.js';

export default function PersonaTranslator({ assessment, placeName, persona, onPersona, settings, onOpenSettings }) {
  const brief = useMemo(() => translateRuleBased(persona, assessment, placeName), [persona, assessment, placeName]);
  const [ai, setAi] = useState({ status: 'off', bullets: null, reason: null, model: null });
  const aiOn = providerReady(settings);

  useEffect(() => {
    if (!brief || !aiOn) {
      setAi({ status: 'off', bullets: null, reason: null, model: null });
      return undefined;
    }
    const controller = new AbortController();
    setAi({ status: 'loading', bullets: null, reason: null, model: null });
    enhanceBrief({ settings, persona: brief.persona, facts: factSheet(assessment, placeName), brief, signal: controller.signal }).then((r) => {
      if (controller.signal.aborted) return;
      setAi({ status: r.ok ? 'enhanced' : 'rejected', bullets: r.bullets, reason: r.reason ?? null, model: r.model ?? null });
    });
    return () => controller.abort();
  }, [brief, aiOn, settings, assessment, placeName]);

  const bullets = ai.status === 'enhanced' ? ai.bullets : brief?.bullets;
  const PROVIDER_LABEL = { gemini: 'Gemini', openrouter: 'OpenRouter', ollama: 'Ollama' };
  const requestedModel = { gemini: settings.geminiModel, openrouter: settings.openrouterModel, ollama: settings.ollamaModel }[settings.provider];
  const providerName = `${PROVIDER_LABEL[settings.provider] ?? 'AI'} · ${ai.model || requestedModel}`;

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-100">Enterprise buyer brief</h2>
          <p className="text-xs text-slate-400">Same live payload, same severity, translated for each buyer.</p>
        </div>
        <button type="button" onClick={onOpenSettings} className="text-xs text-slate-400 underline decoration-dotted hover:text-slate-200">
          AI rewording: {aiOn ? 'on' : settings.aiEnabled ? 'needs a key' : 'off'}
        </button>
      </div>

      <div role="radiogroup" aria-label="Buyer persona" className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-slate-950 p-1">
        {PERSONAS.map((p) => {
          const active = p.id === persona;
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onPersona(p.id)}
              className={`rounded-lg px-2 py-2 text-left transition ${active ? 'bg-cyan-500 text-slate-950 shadow' : 'text-slate-300 hover:bg-slate-800'}`}
            >
              <span className="block text-sm font-semibold">
                <span aria-hidden="true">{p.icon}</span> {p.label}
              </span>
              <span className={`block text-[11px] ${active ? 'text-slate-800' : 'text-slate-500'}`}>{p.sublabel}</span>
            </button>
          );
        })}
      </div>

      {!brief ? (
        <p className="mt-4 text-sm text-slate-400">No brief: severity could not be assessed for this point.</p>
      ) : (
        <>
          <p className="mt-4 text-xs font-medium uppercase tracking-wider text-slate-400" data-testid="brief-headline">
            {brief.headline}
          </p>
          <ul className="mt-2 space-y-2" data-testid="brief-bullets">
            {bullets.map((b, i) => (
              <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-slate-200">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
            <span className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
              Severity from the rules above: {brief.severityLabel}
            </span>
            {ai.status === 'off' && <span className="text-slate-500">Wording from built-in templates (no AI)</span>}
            {ai.status === 'loading' && <span className="text-cyan-300">Rewording with {providerName}…</span>}
            {ai.status === 'enhanced' && <span className="text-cyan-300">Reworded by {providerName} · checked: severity and numbers unchanged</span>}
            {ai.status === 'rejected' && (
              <span className="text-amber-300" title={ai.reason}>
                Showing the template wording. {ai.reason}
              </span>
            )}
          </div>
        </>
      )}
    </section>
  );
}
