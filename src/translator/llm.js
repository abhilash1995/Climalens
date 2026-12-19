import { getJsonPost } from './post.js';
import { callOpenRouter } from './openrouter.js';

export const GEMINI_MODELS = [
  { id: 'gemini-3.8-flash', note: 'Stable, default' },
  { id: 'gemini-4-argon', note: 'Stable' },
  { id: 'gemini-3.6-flash', note: 'Stable' },
  { id: 'gemini-3.5-flash-lite', note: 'Stable, cheapest' },
];
export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
export const DEFAULT_OLLAMA_URL = 'http://localhost:11434';
export const DEFAULT_OLLAMA_MODEL = 'llama3.2';

const ALL_SEVERITY_LABELS = [
  'Very Unhealthy / Hazardous',
  'Unhealthy for Sensitive Groups',
  'Very Unhealthy',
  'Hazardous',
  'Unhealthy',
];
// Always-allowed numbers: PM2.5, PM10, O3, NO2, N95, "3 bullets", "24 h"
const BASELINE_NUMBERS = [2.5, 10, 3, 2, 95, 1, 24, 48];

export function buildSystemPrompt(severityLabel) {
  return [
    'You rewrite operational air-quality briefs for enterprise buyers.',
    'HARD RULES (violations are discarded automatically):',
    `1. The risk severity is "${severityLabel}". It was computed deterministically from US EPA / WHO thresholds. Do not change, soften, escalate, re-rate or question it.`,
    '2. Do not introduce any other severity category name.',
    '3. Use only numbers that appear in the FACTS or DRAFT. Never invent readings, times, thresholds or forecasts.',
    '4. Keep every action in the DRAFT; you may only improve clarity, tone and flow for the persona.',
    '5. No medical diagnosis. No legal claims.',
    'Output JSON only: {"bullets": ["...", "...", "..."]} with exactly 3 bullets, each under 240 characters.',
  ].join('\n');
}

export function buildUserPrompt(persona, facts, draftBullets) {
  return [
    `PERSONA: ${persona.label} (${persona.sublabel}). Focus: ${persona.focus}.`,
    `FACTS: ${JSON.stringify(facts)}`,
    'DRAFT (deterministic, rewrite for clarity only):',
    ...draftBullets.map((b, i) => `${i + 1}. ${b}`),
  ].join('\n');
}

function numbersIn(text) {
  return (String(text).match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
}

/**
 * Guardrail: accept model phrasing only if it provably preserves the deterministic result.
 * Returns { ok: true, bullets } or { ok: false, reason }.
 */
export function validateLlmOutput(raw, { severityLabel, allowedSeverityLabels, facts, draftBullets }) {
  let parsed;
  try {
    const cleaned = String(raw).trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
    parsed = JSON.parse(cleaned);
  } catch {
    return { ok: false, reason: 'Model did not return valid JSON.' };
  }
  const bullets = parsed?.bullets;
  if (!Array.isArray(bullets) || bullets.length !== 3 || bullets.some((b) => typeof b !== 'string' || !b.trim())) {
    return { ok: false, reason: 'Model did not return exactly 3 bullets.' };
  }
  if (bullets.some((b) => b.length > 320)) return { ok: false, reason: 'A bullet exceeded the length limit.' };
  const text = bullets.join(' ');

  if (!text.toLowerCase().includes(severityLabel.toLowerCase())) {
    return { ok: false, reason: `Model dropped the deterministic severity "${severityLabel}".` };
  }
  // Detect severity labels longest-first so "Unhealthy" inside "Very Unhealthy" is not double counted.
  let scan = text;
  const allowed = new Set(allowedSeverityLabels.map((l) => l.toLowerCase()));
  for (const label of ALL_SEVERITY_LABELS) {
    const re = new RegExp(label.replace(/[/]/g, '\\/'), 'gi');
    if (re.test(scan)) {
      const l = label.toLowerCase();
      const covered =
        allowed.has(l) || ((l === 'very unhealthy' || l === 'hazardous') && allowed.has('very unhealthy / hazardous'));
      if (!covered) return { ok: false, reason: `Model introduced a different severity ("${label}").` };
      scan = scan.replace(re, ' ');
    }
  }
  const severityIndexHigh = !['Good', 'Moderate'].includes(severityLabel);
  if (severityIndexHigh && /\b(good|moderate|safe|low)\s+(air|aqi|air quality|conditions|level|risk)\b/i.test(text)) {
    return { ok: false, reason: 'Model softened the deterministic severity.' };
  }

  const allowedNums = new Set([...BASELINE_NUMBERS, ...numbersIn(JSON.stringify(facts)), ...numbersIn(draftBullets.join(' '))]);
  const novel = numbersIn(text).filter((n) => !allowedNums.has(n));
  if (novel.length) return { ok: false, reason: `Model introduced numbers not in the data (${novel.slice(0, 3).join(', ')}).` };

  return { ok: true, bullets: bullets.map((b) => b.trim()) };
}

export async function callGemini({ apiKey, model, system, user, signal }) {
  if (!apiKey) throw new Error('Add a Gemini API key in Settings.');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model || DEFAULT_GEMINI_MODEL)}:generateContent`;
  const body = {
    system_instruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: user }] }],
    generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 800 },
  };
  const data = await getJsonPost(url, body, { headers: { 'x-goog-api-key': apiKey }, signal, timeoutMs: 20000 });
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  if (!text) throw new Error('Gemini returned an empty response.');
  return { text, model: model || DEFAULT_GEMINI_MODEL };
}

export async function callOllama({ baseUrl, model, system, user, signal }) {
  const url = `${(baseUrl || DEFAULT_OLLAMA_URL).replace(/\/$/, '')}/api/chat`;
  const body = {
    model: model || DEFAULT_OLLAMA_MODEL,
    stream: false,
    format: 'json',
    options: { temperature: 0.2 },
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  };
  const data = await getJsonPost(url, body, { signal, timeoutMs: 60000 });
  const text = data?.message?.content ?? '';
  if (!text) throw new Error('Ollama returned an empty response.');
  return { text, model: model || DEFAULT_OLLAMA_MODEL };
}

/** True when the chosen provider has what it needs to run. */
export function providerReady(settings) {
  if (!settings?.aiEnabled) return false;
  if (settings.provider === 'gemini') return Boolean(settings.geminiKey);
  if (settings.provider === 'openrouter') return Boolean(settings.openrouterKey);
  return Boolean(settings.ollamaUrl);
}

/**
 * Enhance a deterministic brief with an LLM. Never throws to the UI: on any failure
 * the deterministic bullets are returned with a reason.
 */
export async function enhanceBrief({ settings, persona, facts, brief, signal }) {
  const system = buildSystemPrompt(brief.severityLabel);
  const user = buildUserPrompt(persona, facts, brief.bullets);
  let result;
  try {
    if (settings.provider === 'gemini') {
      result = await callGemini({ apiKey: settings.geminiKey, model: settings.geminiModel, system, user, signal });
    } else if (settings.provider === 'openrouter') {
      result = await callOpenRouter({ apiKey: settings.openrouterKey, model: settings.openrouterModel, system, user, signal });
    } else {
      result = await callOllama({ baseUrl: settings.ollamaUrl, model: settings.ollamaModel, system, user, signal });
    }
  } catch (err) {
    return { ok: false, bullets: brief.bullets, reason: err.message || 'Model call failed.' };
  }
  const v = validateLlmOutput(result.text, {
    severityLabel: brief.severityLabel,
    allowedSeverityLabels: brief.allowedSeverityLabels,
    facts,
    draftBullets: brief.bullets,
  });
  return v.ok
    ? { ok: true, bullets: v.bullets, model: result.model }
    : { ok: false, bullets: brief.bullets, model: result.model, reason: `Guardrail rejected AI phrasing: ${v.reason}` };
}
