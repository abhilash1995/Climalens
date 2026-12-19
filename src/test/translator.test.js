import { describe, it, expect } from 'vitest';
import { assessRisk } from '../engine/riskEngine.js';
import { translateRuleBased, factSheet } from '../translator/ruleTranslator.js';
import { validateLlmOutput, buildSystemPrompt } from '../translator/llm.js';
import delhi from '../__fixtures__/delhi-aq.json';
import bengaluru from '../__fixtures__/bengaluru-aq.json';
import weather from '../__fixtures__/weather.json';

const a = assessRisk(delhi, weather);

describe('rule-based persona translator', () => {
  it.each(['healthcare', 'workforce', 'smartcity'])('%s returns 3 bullets anchored to the severity', (id) => {
    const b = translateRuleBased(id, a, 'New Delhi');
    expect(b.bullets).toHaveLength(3);
    expect(b.severityLabel).toBe('Unhealthy');
    expect(b.bullets[0]).toContain('US AQI 190');
    expect(b.bullets.join(' ')).not.toMatch(/undefined|NaN|null/);
  });
  it('gives different briefs per persona for the same payload', () => {
    const set = new Set(['healthcare', 'workforce', 'smartcity'].map((id) => translateRuleBased(id, a, 'X').bullets.join('|')));
    expect(set.size).toBe(3);
  });
  it('handles null pollen and missing weather in text', () => {
    const b = assessRisk(bengaluru, null);
    expect(translateRuleBased('healthcare', b, 'Bengaluru').bullets[2]).toMatch(/N\/A for region/);
    expect(translateRuleBased('workforce', b, 'Bengaluru').bullets[2]).toMatch(/weather data N\/A/);
  });
  it('recommends N95 for particulate drivers', () => {
    expect(translateRuleBased('workforce', a, 'X').bullets[1]).toMatch(/N95/);
  });
});

describe('LLM guardrail', () => {
  const brief = translateRuleBased('healthcare', a, 'New Delhi');
  const ctx = { severityLabel: brief.severityLabel, allowedSeverityLabels: brief.allowedSeverityLabels, facts: factSheet(a, 'New Delhi'), draftBullets: brief.bullets };
  const ok = JSON.stringify({ bullets: ['Unhealthy air (US AQI 190, PM2.5): contact high-risk patients today.', 'Add triage capacity for 24-48 h.', 'PM2.5 peaks near 110.6 µg/m³.'] });

  it('system prompt pins the deterministic severity', () => {
    expect(buildSystemPrompt('Unhealthy')).toContain('"Unhealthy"');
  });
  it('accepts a faithful rewrite', () => {
    expect(validateLlmOutput(ok, ctx).ok).toBe(true);
  });
  it('accepts fenced JSON', () => {
    expect(validateLlmOutput('```json\n' + ok + '\n```', ctx).ok).toBe(true);
  });
  it('rejects an escalated severity', () => {
    const r = validateLlmOutput(JSON.stringify({ bullets: ['Unhealthy, trending Hazardous.', 'b', 'c'] }), ctx);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/Hazardous/);
  });
  it('rejects a softened severity', () => {
    const r = validateLlmOutput(JSON.stringify({ bullets: ['Unhealthy but basically moderate risk.', 'b', 'c'] }), ctx);
    expect(r.ok).toBe(false);
  });
  it('rejects a dropped severity', () => {
    expect(validateLlmOutput(JSON.stringify({ bullets: ['Air is bad.', 'b', 'c'] }), ctx).ok).toBe(false);
  });
  it('rejects invented numbers', () => {
    const r = validateLlmOutput(JSON.stringify({ bullets: ['Unhealthy, AQI 240.', 'b', 'c'] }), ctx);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/240/);
  });
  it('rejects "Unhealthy" when the truth is Unhealthy for Sensitive Groups', () => {
    const usg = { ...ctx, severityLabel: 'Unhealthy for Sensitive Groups', allowedSeverityLabels: ['Unhealthy for Sensitive Groups'] };
    const r = validateLlmOutput(JSON.stringify({ bullets: ['Unhealthy for Sensitive Groups today.', 'Conditions are Unhealthy.', 'c'] }), usg);
    expect(r.ok).toBe(false);
  });
  it('rejects wrong shape and non-JSON', () => {
    expect(validateLlmOutput('not json', ctx).ok).toBe(false);
    expect(validateLlmOutput(JSON.stringify({ bullets: ['Unhealthy'] }), ctx).ok).toBe(false);
  });
});
