import { describe, it, expect } from 'vitest';
import { buildSnippet } from '../snippets/snippets.js';
import { airQualityUrl } from './helpers.js';
import { parseCoordinates, normalizeLon, formatValue } from '../lib/format.js';

describe('code snippets', () => {
  it('cURL uses the exact URL the app fetches', () => {
    const s = buildSnippet('curl', 'airQuality', { lat: 28.6139, lon: 77.209 });
    expect(s).toContain(airQualityUrl(28.6139, 77.209));
  });
  it('Python and JS carry the pinned coordinates', () => {
    for (const lang of ['python', 'javascript']) {
      const s = buildSnippet(lang, 'weather', { lat: -33.8688, lon: 151.2093 });
      expect(s).toContain('-33.8688');
      expect(s).toContain('151.2093');
    }
    expect(buildSnippet('python', 'airQuality', { lat: 1, lon: 2 })).toMatch(/requests\.get\(url, params=params, timeout=10\)/);
  });
  it('geocoding snippet quotes the search text', () => {
    expect(buildSnippet('python', 'geocoding', { query: 'São Paulo' })).toContain('"São Paulo"');
  });
});

describe('format helpers', () => {
  it('renders null as N/A for region', () => {
    expect(formatValue(null)).toBe('N/A for region');
    expect(formatValue(undefined)).toBe('N/A for region');
    expect(formatValue(Number.NaN)).toBe('N/A for region');
    expect(formatValue(0)).toBe('0');
    expect(formatValue(7.25)).toBe('7.3');
  });
  it('parses coordinate searches and normalises wrapped longitudes', () => {
    expect(parseCoordinates('12.97, 77.59')).toEqual({ lat: 12.97, lon: 77.59 });
    expect(parseCoordinates('-33.9 151.2')).toEqual({ lat: -33.9, lon: 151.2 });
    expect(parseCoordinates('London')).toBeNull();
    expect(parseCoordinates('95, 10')).toBeNull();
    expect(normalizeLon(437.59)).toBeCloseTo(77.59);
    expect(normalizeLon(-200)).toBeCloseTo(160);
  });
});
