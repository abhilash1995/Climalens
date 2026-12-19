import { ENDPOINTS } from '../config/endpoints.js';
import { airQualityParams, weatherParams, geocodingParams, buildUrl } from '../lib/openMeteo.js';

const PARAMS = { airQuality: airQualityParams, weather: weatherParams, geocoding: geocodingParams };

export const SNIPPET_LANGS = [
  { id: 'curl', label: 'cURL' },
  { id: 'python', label: 'Python (requests)' },
  { id: 'javascript', label: 'JavaScript (fetch)' },
];

function pyLiteral(v) {
  return JSON.stringify(v); // JSON strings are valid Python string literals for this ASCII-safe data
}

/** Build a copy-paste-ready snippet for an endpoint, populated with the pinned coordinates. */
export function buildSnippet(lang, endpointId, { lat, lon, query } = {}) {
  const base = ENDPOINTS[endpointId];
  const params = endpointId === 'geocoding' ? PARAMS.geocoding(query ?? '') : PARAMS[endpointId](lat, lon);

  if (lang === 'curl') {
    return `curl -s "${buildUrl(base, params)}" \\\n  -H "Accept: application/json"`;
  }

  if (lang === 'python') {
    const body = params.map(([k, v]) => `    ${pyLiteral(k)}: ${/^-?\d+(\.\d+)?$/.test(v) && k !== 'name' ? v : pyLiteral(v)},`).join('\n');
    return [
      'import requests',
      '',
      `url = ${pyLiteral(base)}`,
      'params = {',
      body,
      '}',
      '',
      'resp = requests.get(url, params=params, timeout=10)',
      'resp.raise_for_status()',
      'data = resp.json()',
      endpointId === 'airQuality'
        ? 'print(data["current"]["us_aqi"], data["current"]["pm2_5"])'
        : endpointId === 'weather'
          ? 'print(data["current"]["temperature_2m"], data["current"]["relative_humidity_2m"])'
          : 'print([r["name"] for r in data.get("results", [])])',
    ].join('\n');
  }

  // javascript
  const body = params.map(([k, v]) => `  ${k}: ${JSON.stringify(v)},`).join('\n');
  return [
    `const params = new URLSearchParams({`,
    body,
    `});`,
    '',
    `const res = await fetch(\`${base}?\${params}\`, {`,
    `  signal: AbortSignal.timeout(10_000),`,
    `});`,
    `if (!res.ok) throw new Error(\`HTTP \${res.status}\`);`,
    `const data = await res.json();`,
    endpointId === 'airQuality'
      ? 'console.log(data.current.us_aqi, data.current.pm2_5);'
      : endpointId === 'weather'
        ? 'console.log(data.current.temperature_2m, data.current.relative_humidity_2m);'
        : 'console.log((data.results ?? []).map((r) => r.name));',
  ].join('\n');
}
