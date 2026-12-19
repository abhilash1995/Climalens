import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import {
  callOpenRouter,
  checkOpenRouterKey,
  filterOpenRouterModels,
  openRouterBody,
  DEFAULT_OPENROUTER_MODEL,
} from '../translator/openrouter.js';
import { enhanceBrief, providerReady } from '../translator/llm.js';
import { assessRisk } from '../engine/riskEngine.js';
import { translateRuleBased, factSheet } from '../translator/ruleTranslator.js';
import { personaById } from '../translator/personas.js';
import SettingsModal from '../components/SettingsModal.jsx';
import { DEFAULT_SETTINGS } from '../hooks/useSettings.js';
import App from '../App.jsx';
import delhi from '../__fixtures__/delhi-aq.json';
import weather from '../__fixtures__/weather.json';

const json = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
const chat = (content, model = 'prime-intellect/intellect-4:free') => ({ id: 'gen-1', model, choices: [{ message: { role: 'assistant', content } }] });

// Shapes copied from OpenRouter's live /api/v1/models catalog (2026-12-19), trimmed.
const CATALOG = [
  { id: 'prime-intellect/intellect-4:free', name: 'Prime Intellect: INTELLECT-4 (free)', architecture: { output_modalities: ['text'] }, pricing: { prompt: '0', completion: '0' }, supported_parameters: ['response_format', 'structured_outputs'], endpoints: ['/api/v1/chat/completions'] },
  { id: 'mistralai/mistral-5-nano', name: 'Mistral: Mistral 5 Nano', architecture: { output_modalities: ['text'] }, pricing: { prompt: '0.000000042', completion: '0.00000012' }, supported_parameters: ['response_format', 'structured_outputs'], endpoints: ['/api/v1/chat/completions'] },
  { id: 'scaledown/toolcall-fast:free', name: 'ScaleDown: Toolcall Fast (free)', architecture: { output_modalities: ['text'] }, pricing: { prompt: '0', completion: '0' }, supported_parameters: ['tool_choice', 'tools'], endpoints: ['/api/v1/chat/completions'] },
  { id: 'google/gemini-nano-banana-3', name: 'Google: Nano Banana 3', architecture: { output_modalities: ['image', 'text'] }, pricing: { prompt: '0.0000015', completion: '0.0000075' }, supported_parameters: ['seed'], endpoints: ['/api/v1/chat/completions'] },
  { id: 'google/lyria-4', name: 'Google: Lyria 4', architecture: { output_modalities: ['text', 'audio'] }, pricing: { prompt: '0', completion: '0', request: '0.1' }, supported_parameters: ['response_format'], endpoints: ['/api/v1/chat/completions'] },
  { id: 'deepseek/deepseek-v4.1-flash-1214:batch', name: 'DeepSeek (batch)', architecture: { output_modalities: ['text'] }, pricing: { prompt: '0.00000005', completion: '0.00000015' }, supported_parameters: ['response_format'], endpoints: ['/api/v1/batches'] },
];

const a = assessRisk(delhi, weather);
const brief = translateRuleBased('healthcare', a, 'New Delhi');
const facts = factSheet(a, 'New Delhi');
const GOOD = JSON.stringify({ bullets: ['Unhealthy air (US AQI 190, PM2.5): contact high-risk patients today.', 'Add triage capacity for 24-48 h.', 'PM2.5 peaks near 110.6 µg/m³.'] });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.location.hash = '';
});
afterEach(() => cleanup());

describe('OpenRouter client', () => {
  it('builds an OpenAI-compatible body with a strict JSON schema', () => {
    const b = openRouterBody({ model: '', system: 'S', user: 'U' });
    expect(b.model).toBe(DEFAULT_OPENROUTER_MODEL);
    expect(b.messages.map((m) => m.role)).toEqual(['system', 'user']);
    expect(b.response_format.type).toBe('json_schema');
    expect(b.response_format.json_schema.schema.required).toEqual(['bullets']);
    expect(openRouterBody({ model: 'x', system: 'S', user: 'U', structured: false }).response_format).toBeUndefined();
  });

  it('calls chat/completions with a Bearer key and reports the routed model', async () => {
    globalThis.fetch = vi.fn(() => json(chat(GOOD)));
    const r = await callOpenRouter({ apiKey: 'sk-or-v1-test', model: 'openrouter/free', system: 'S', user: 'U' });
    const [url, init] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer sk-or-v1-test');
    expect(JSON.parse(init.body).model).toBe('openrouter/free');
    expect(r).toEqual({ text: GOOD, model: 'prime-intellect/intellect-4:free' });
  });

  it('retries once without response_format when the model rejects it (400)', async () => {
    globalThis.fetch = vi
      .fn()
      .mockImplementationOnce(() => json({ error: { message: 'response_format not supported', code: 400 } }, 400))
      .mockImplementationOnce(() => json(chat(GOOD, 'some/model')));
    const r = await callOpenRouter({ apiKey: 'k', model: 'some/model', system: 'S', user: 'U' });
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(globalThis.fetch.mock.calls[1][1].body).response_format).toBeUndefined();
    expect(r.model).toBe('some/model');
  });

  it.each([
    [401, /rejected the API key/],
    [402, /out of credit/],
    [429, /rate limit/],
  ])('turns HTTP %i into a readable message', async (status, re) => {
    globalThis.fetch = vi.fn(() => json({ error: { message: 'x', code: status } }, status));
    await expect(callOpenRouter({ apiKey: 'k', model: 'm', system: 'S', user: 'U' })).rejects.toThrow(re);
  });

  it('asks for low, excluded reasoning with room to answer', () => {
    const b = openRouterBody({ model: 'openrouter/free', system: 'S', user: 'U' });
    expect(b.reasoning).toEqual({ effort: 'low', exclude: true });
    expect(b.max_tokens).toBeGreaterThanOrEqual(4000);
  });

  it('retries with a bigger budget when a reasoning model returns empty content (finish_reason length)', async () => {
    const empty = { model: 'prime-intellect/intellect-4:free', choices: [{ finish_reason: 'length', message: { role: 'assistant', content: '', reasoning: null } }] };
    globalThis.fetch = vi.fn().mockImplementationOnce(() => json(empty)).mockImplementationOnce(() => json(chat(GOOD)));
    const r = await callOpenRouter({ apiKey: 'k', model: 'openrouter/free', system: 'S', user: 'U' });
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(globalThis.fetch.mock.calls[1][1].body).max_tokens).toBeGreaterThan(JSON.parse(globalThis.fetch.mock.calls[0][1].body).max_tokens);
    expect(r.text).toBe(GOOD);
  });

  it('explains a reply that stays empty and names the routed model', async () => {
    const empty = { model: 'prime-intellect/intellect-4:free', choices: [{ finish_reason: 'length', message: { content: null } }] };
    globalThis.fetch = vi.fn(() => json(empty));
    await expect(callOpenRouter({ apiKey: 'k', model: 'openrouter/free', system: 'S', user: 'U' })).rejects.toThrow(/intellect-4:free used its whole reply budget on reasoning/);
  });

  it('reads content sent as an array of parts', async () => {
    globalThis.fetch = vi.fn(() => json({ model: 'x/y', choices: [{ finish_reason: 'stop', message: { content: [{ type: 'text', text: GOOD }] } }] }));
    expect((await callOpenRouter({ apiKey: 'k', model: 'x/y', system: 'S', user: 'U' })).text).toBe(GOOD);
  });

  it('refuses to call without a key', async () => {
    await expect(callOpenRouter({ apiKey: '', system: 'S', user: 'U' })).rejects.toThrow(/Add an OpenRouter API key/);
  });

  it('checks a key via GET /key without spending credits', async () => {
    globalThis.fetch = vi.fn(() =>
      json({ data: { label: 'climalens-demo', limit: 5, limit_remaining: 4.5, is_free_tier: true, free_model_daily_requests: { used: 3, limit: 50, remaining: 47 } } }),
    );
    const r = await checkOpenRouterKey(' sk-or-v1-abc ');
    expect(globalThis.fetch.mock.calls[0][0]).toBe('https://openrouter.ai/api/v1/key');
    expect(globalThis.fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer sk-or-v1-abc');
    expect(r).toMatchObject({ ok: true, label: 'climalens-demo', isFreeTier: true, limitRemaining: 4.5, freeDaily: { remaining: 47 } });
    globalThis.fetch = vi.fn(() => json({ error: { message: 'Missing Authentication header' } }, 401));
    expect((await checkOpenRouterKey('bad')).message).toMatch(/401/);
    expect((await checkOpenRouterKey('   ')).ok).toBe(false);
  });

  it('keeps only text chat models with JSON output, free first, free router on top', () => {
    const list = filterOpenRouterModels(CATALOG);
    expect(list.map((m) => m.id)).toEqual(['openrouter/free', 'prime-intellect/intellect-4:free', 'mistralai/mistral-5-nano']);
    expect(list[1].free).toBe(true);
    expect(list[2].free).toBe(false);
  });
});

describe('OpenRouter through the guardrail', () => {
  const settings = { ...DEFAULT_SETTINGS, aiEnabled: true, provider: 'openrouter', openrouterKey: 'k' };

  it('providerReady needs the OpenRouter key', () => {
    expect(providerReady(settings)).toBe(true);
    expect(providerReady({ ...settings, openrouterKey: '' })).toBe(false);
  });

  it('accepts a faithful rewrite and returns the routed model', async () => {
    globalThis.fetch = vi.fn(() => json(chat(GOOD)));
    const r = await enhanceBrief({ settings, persona: personaById('healthcare'), facts, brief });
    expect(r.ok).toBe(true);
    expect(r.model).toBe('prime-intellect/intellect-4:free');
  });

  it('rejects an escalated severity from any routed model', async () => {
    globalThis.fetch = vi.fn(() => json(chat(JSON.stringify({ bullets: ['Unhealthy and Hazardous.', 'b', 'c'] }))));
    const r = await enhanceBrief({ settings, persona: personaById('healthcare'), facts, brief });
    expect(r.ok).toBe(false);
    expect(r.bullets).toEqual(brief.bullets);
  });
});

describe('OpenRouter settings modal', () => {
  it('tests the key, loads live models and saves the key outside localStorage by default', async () => {
    globalThis.fetch = vi.fn((url) => {
      if (String(url).endsWith('/key')) return json({ data: { label: 'demo', limit: null, limit_remaining: null, is_free_tier: true, free_model_daily_requests: { used: 0, limit: 50, remaining: 50 } } });
      if (String(url).endsWith('/models')) return json({ data: CATALOG });
      return Promise.reject(new Error('unexpected ' + url));
    });
    const onSave = vi.fn();
    render(<SettingsModal settings={{ ...DEFAULT_SETTINGS, aiEnabled: true }} onSave={onSave} onClose={() => {}} />);
    fireEvent.click(screen.getByText('OpenRouter'));
    const key = screen.getByLabelText('OpenRouter API key');
    expect(key).toHaveAttribute('type', 'password');
    fireEvent.change(key, { target: { value: 'sk-or-v1-xyz' } });
    fireEvent.click(screen.getByRole('button', { name: 'Show key' }));
    expect(key).toHaveAttribute('type', 'text');
    fireEvent.click(screen.getByRole('button', { name: 'Test key' }));
    expect(await screen.findByTestId('openrouter-key-status')).toHaveTextContent('free-model requests left today: 50/50');

    fireEvent.click(screen.getByRole('button', { name: 'Load live model list' }));
    const select = await screen.findByRole('combobox', { name: 'Model id' });
    expect(select.querySelectorAll('option')).toHaveLength(2); // free only: router + 1 free model
    fireEvent.click(screen.getByLabelText('Free only'));
    expect(select.querySelectorAll('option')).toHaveLength(3);
    fireEvent.change(select, { target: { value: 'mistralai/mistral-5-nano' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ provider: 'openrouter', openrouterKey: 'sk-or-v1-xyz', openrouterModel: 'mistralai/mistral-5-nano' }));
  });

  it('end to end: saved OpenRouter key is session-only and drives the brief', async () => {
    globalThis.fetch = vi.fn((url) => {
      const u = String(url);
      if (u.includes('air-quality-api')) return json(delhi);
      if (u.includes('api.open-meteo.com')) return json(weather);
      if (u.endsWith('/chat/completions')) return json(chat(GOOD));
      return Promise.reject(new Error('unexpected ' + u));
    });
    window.location.hash = '#lat=28.6139&lon=77.209&persona=healthcare';
    render(<App />);
    await screen.findByTestId('severity-label');
    fireEvent.click(screen.getByRole('button', { name: /Settings/ }));
    fireEvent.click(screen.getByLabelText(/Use AI to reword the buyer brief/));
    fireEvent.click(screen.getByText('OpenRouter'));
    fireEvent.change(screen.getByLabelText('OpenRouter API key'), { target: { value: 'sk-or-v1-live' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText(/Reworded by OpenRouter · prime-intellect\/intellect-4:free · checked: severity and numbers unchanged/)).toBeInTheDocument();
    expect(screen.getByTestId('brief-bullets').textContent).toContain('contact high-risk patients today');
    expect(sessionStorage.getItem('climalens.openrouterKey')).toBe('sk-or-v1-live');
    expect(localStorage.getItem('climalens.openrouterKey')).toBeNull();
    expect(localStorage.getItem('climalens.settings.v1')).not.toContain('sk-or-v1-live');
  });
});
