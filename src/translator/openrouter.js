import { getJsonPost } from './post.js';

/**
 * OpenRouter (https://openrouter.ai) BYOK provider.
 * - Chat Completions (OpenAI-compatible): POST /api/v1/chat/completions
 * - Key check: GET /api/v1/key (label, credit limit, free-model daily quota)
 * - Public model catalog: GET /api/v1/models (no key needed)
 * Verified against OpenRouter's docs on 2026-12-19.
 */
export const OPENROUTER_BASE = 'https://openrouter.ai/api/v1';
// Zero-cost router: picks a free model that supports the request's features
// (including structured outputs) and reports which one it used.
export const DEFAULT_OPENROUTER_MODEL = 'openrouter/free';

const JSON_SCHEMA = {
  type: 'json_schema',
  json_schema: {
    name: 'persona_brief',
    strict: true,
    schema: {
      type: 'object',
      properties: {
        bullets: { type: 'array', items: { type: 'string' }, minItems: 3, maxItems: 3 },
      },
      required: ['bullets'],
      additionalProperties: false,
    },
  },
};

export function openRouterBody({ model, system, user, structured = true }) {
  const body = {
    model: model || DEFAULT_OPENROUTER_MODEL,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    max_tokens: 800,
  };
  if (structured) body.response_format = JSON_SCHEMA;
  return body;
}

export function friendlyOpenRouterError(message) {
  if (/HTTP 401/.test(message)) return 'OpenRouter rejected the API key (401). Check it in Settings.';
  if (/HTTP 402/.test(message)) return 'OpenRouter says the key or account is out of credit (402). Free models also stop when the balance is negative.';
  if (/HTTP 429/.test(message)) return 'OpenRouter rate limit reached (429). Free models allow about 20 requests a minute; try again shortly.';
  return message;
}

const authHeaders = (apiKey) => ({ Authorization: `Bearer ${apiKey}` });

/**
 * Returns { text, model } where model is the model OpenRouter actually used
 * (differs from the requested id when a router such as openrouter/free is used).
 * If the chosen model rejects structured outputs (HTTP 400), retries once without
 * response_format; the guardrail still requires valid JSON.
 */
export async function callOpenRouter({ apiKey, model, system, user, signal }) {
  if (!apiKey) throw new Error('Add an OpenRouter API key in Settings.');
  const url = `${OPENROUTER_BASE}/chat/completions`;
  const post = (structured) =>
    getJsonPost(url, openRouterBody({ model, system, user, structured }), { headers: authHeaders(apiKey), signal, timeoutMs: 45000 });
  let data;
  try {
    try {
      data = await post(true);
    } catch (err) {
      if (!/HTTP 400/.test(err.message)) throw err;
      data = await post(false);
    }
  } catch (err) {
    throw new Error(friendlyOpenRouterError(err.message));
  }
  const text = data?.choices?.[0]?.message?.content ?? '';
  if (!text) throw new Error('OpenRouter returned an empty response.');
  return { text, model: data?.model || model || DEFAULT_OPENROUTER_MODEL };
}

/** Validate a key without spending credits. Never throws: returns { ok, ... }. */
export async function checkOpenRouterKey(apiKey, { signal } = {}) {
  if (!apiKey?.trim()) return { ok: false, message: 'Enter a key first.' };
  let res;
  try {
    res = await fetch(`${OPENROUTER_BASE}/key`, { headers: authHeaders(apiKey.trim()), signal });
  } catch {
    return { ok: false, message: 'Could not reach OpenRouter (offline or blocked).' };
  }
  const body = await res.json().catch(() => null);
  if (res.status === 401) return { ok: false, message: 'OpenRouter rejected this key (401).' };
  if (!res.ok || !body?.data) return { ok: false, message: `OpenRouter returned HTTP ${res.status}.` };
  const d = body.data;
  return {
    ok: true,
    label: d.label ?? null,
    isFreeTier: Boolean(d.is_free_tier),
    limit: d.limit ?? null,
    limitRemaining: d.limit_remaining ?? null,
    freeDaily: d.free_model_daily_requests ?? null,
    expiresAt: d.expires_at ?? null,
  };
}

const isFreeModel = (m) => m.id.endsWith(':free') || (Number(m.pricing?.prompt) === 0 && Number(m.pricing?.completion) === 0);

/**
 * Text models callable via Chat Completions that accept response_format / structured outputs.
 * Free models first. The free router is always offered at the top.
 */
export function filterOpenRouterModels(list) {
  const usable = (list ?? []).filter((m) => {
    if (!m?.id) return false;
    const outs = m.architecture?.output_modalities ?? ['text'];
    const endpoints = m.endpoints ?? ['/api/v1/chat/completions'];
    const params = m.supported_parameters ?? [];
    return (
      outs.length === 1 &&
      outs[0] === 'text' &&
      endpoints.includes('/api/v1/chat/completions') &&
      (params.includes('response_format') || params.includes('structured_outputs')) &&
      Number(m.pricing?.request ?? 0) === 0
    );
  });
  const mapped = usable.map((m) => ({ id: m.id, name: m.name ?? m.id, free: isFreeModel(m) }));
  mapped.sort((a, b) => Number(b.free) - Number(a.free) || a.name.localeCompare(b.name));
  return [
    { id: DEFAULT_OPENROUTER_MODEL, name: 'Free Models Router (picks a free model per request)', free: true },
    ...mapped.filter((m) => m.id !== DEFAULT_OPENROUTER_MODEL),
  ];
}

export async function fetchOpenRouterModels({ signal } = {}) {
  const res = await fetch(`${OPENROUTER_BASE}/models`, { signal });
  if (!res.ok) throw new Error(`OpenRouter model list returned HTTP ${res.status}.`);
  const body = await res.json();
  return filterOpenRouterModels(body?.data);
}
