import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';
import App from '../App.jsx';
import delhi from '../__fixtures__/delhi-aq.json';
import bengaluru from '../__fixtures__/bengaluru-aq.json';
import london from '../__fixtures__/london-aq.json';
import nullRegion from '../__fixtures__/null-region-aq.json';
import weather from '../__fixtures__/weather.json';

const json = (body, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

function mockFetch(routes) {
  globalThis.fetch = vi.fn((url, init) => {
    for (const [match, handler] of routes) if (String(url).includes(match)) return handler(url, init);
    return Promise.reject(new TypeError('unrouted ' + url));
  });
}

beforeEach(() => {
  window.location.hash = '';
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => cleanup());

describe('ClimaLens app', () => {
  it('loads the default city, scores it, and switches personas', async () => {
    mockFetch([
      ['air-quality-api', () => json(bengaluru)],
      ['api.open-meteo.com/v1/forecast', () => json(weather)],
    ]);
    render(<App />);
    expect(await screen.findByTestId('severity-label')).toHaveTextContent('Moderate');
    expect(screen.getByTestId('primary-driver')).toHaveTextContent('PM2.5');
    expect(screen.getByTestId('score-source')).toHaveTextContent('Scored by fixed EPA rules · AI never changes it');
    expect(screen.getByText('Live data from Open-Meteo · free, no API key')).toBeInTheDocument();
    // pollen null in India -> N/A for region, no crash
    expect(within(screen.getByTestId('pollen-list')).getAllByText('N/A for region')).toHaveLength(6);
    // map rendered with a pin
    expect(document.querySelector('.leaflet-container')).not.toBeNull();
    expect(document.querySelector('.climalens-pin')).not.toBeNull();

    const before = screen.getByTestId('brief-bullets').textContent;
    expect(before).toMatch(/Patient advisory/);
    fireEvent.click(screen.getByRole('radio', { name: /Outdoor Workforce/ }));
    expect(screen.getByTestId('brief-bullets').textContent).toMatch(/Crew shifts/);
    fireEvent.click(screen.getByRole('radio', { name: /Smart City Ops/ }));
    expect(screen.getByTestId('brief-bullets').textContent).toMatch(/Public advisory/);
    expect(window.location.hash).toContain('persona=smartcity');
  });

  it('Developer Inspector shows URL, status, latency, JSON and populated snippets', async () => {
    mockFetch([
      ['air-quality-api', () => json(delhi)],
      ['api.open-meteo.com/v1/forecast', () => json(weather)],
    ]);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /New Delhi/ }));
    await waitFor(() => expect(screen.getByTestId('severity-label')).toHaveTextContent('Unhealthy'));
    fireEvent.click(screen.getByRole('button', { name: /Developer API Inspector/ }));
    expect(screen.getByTestId('endpoint-url').textContent).toContain('latitude=28.6139&longitude=77.209');
    expect(screen.getAllByTestId('status-badge')[0]).toHaveTextContent('HTTP 200');
    expect(screen.getAllByText(/\d+ ms/).length).toBeGreaterThan(0);
    expect(screen.getByTestId('json-view').innerHTML).toContain('text-sky-300');
    fireEvent.click(screen.getByRole('button', { name: 'Code snippets' }));
    expect(screen.getByTestId('snippet').textContent).toContain('curl -s "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=28.6139');
    fireEvent.click(screen.getByRole('button', { name: 'Python (requests)' }));
    expect(screen.getByTestId('snippet').textContent).toContain('"latitude": 28.6139');
    fireEvent.click(screen.getByRole('button', { name: 'JavaScript (fetch)' }));
    expect(screen.getByTestId('snippet').textContent).toContain('latitude: "28.6139"');
  });

  it('degrades gracefully when the weather API is rate limited', async () => {
    mockFetch([
      ['air-quality-api', () => json(london)],
      ['api.open-meteo.com/v1/forecast', () => json({ error: true, reason: 'Daily API request limit exceeded. Please try again tomorrow.' }, 429)],
    ]);
    render(<App />);
    expect(await screen.findByTestId('severity-label')).toHaveTextContent('Good');
    expect(screen.getByTestId('metric-weather')).toHaveTextContent('N/A for region');
    expect(screen.getByTestId('metric-weather')).toHaveTextContent('Weather unavailable');
    // European pollen off-season: zeros, not N/A
    expect(within(screen.getByTestId('pollen-list')).getAllByText('None / off-season')).toHaveLength(6);
  });

  it('never invents a severity when every value is null', async () => {
    mockFetch([
      ['air-quality-api', () => json(nullRegion)],
      ['api.open-meteo.com/v1/forecast', () => json(weather)],
    ]);
    render(<App />);
    expect(await screen.findByText(/Not assessed/)).toBeInTheDocument();
    expect(screen.getByTestId('metric-pm25')).toHaveTextContent('N/A for region');
    expect(screen.getByText('24-hour forecast N/A for region')).toBeInTheDocument();
  });

  it('shows a retryable error when air quality fails, then recovers', async () => {
    let fail = true;
    mockFetch([
      ['air-quality-api', () => (fail ? json({ error: true, reason: 'Internal error' }, 500) : json(bengaluru))],
      ['api.open-meteo.com/v1/forecast', () => json(weather)],
    ]);
    render(<App />);
    expect(await screen.findByRole('alert')).toHaveTextContent('HTTP 500: Internal error');
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByTestId('severity-label')).toHaveTextContent('Moderate');
  });

  it('times out a hung request', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mockFetch([
      ['air-quality-api', (_u, init) => new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))))],
      ['api.open-meteo.com/v1/forecast', () => json(weather)],
    ]);
    render(<App />);
    await vi.advanceTimersByTimeAsync(10500);
    vi.useRealTimers();
    expect(await screen.findByRole('alert')).toHaveTextContent('Open-Meteo took too long to respond');
  });

  it('geocodes a search and handles "no results"', async () => {
    mockFetch([
      ['air-quality-api', () => json(bengaluru)],
      ['api.open-meteo.com/v1/forecast', () => json(weather)],
      ['geocoding-api', (url) => json(String(url).includes('Qzx') ? { generationtime_ms: 0.1 } : { results: [{ id: 1, name: 'Tokyo', latitude: 35.6895, longitude: 139.69171, country: 'Japan', admin1: 'Tokyo' }] })],
    ]);
    render(<App />);
    await screen.findByTestId('severity-label');
    const input = screen.getByLabelText(/Search a city/);
    fireEvent.change(input, { target: { value: 'Qzxqzx' } });
    fireEvent.submit(input.closest('form'));
    expect(await screen.findByText(/No places match/)).toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'Tokyo' } });
    fireEvent.submit(input.closest('form'));
    const option = await screen.findByRole('listbox').catch((e) => { screen.debug(document.querySelector('form'), 4000); throw e; });
    fireEvent.click(within(option).getByRole('button', { name: /Tokyo/ }));
    await waitFor(() => expect(window.location.hash).toContain('lat=35.6895'));
  });

  it('AI phrasing that changes severity is rejected and the rule-based brief stays', async () => {
    sessionStorage.setItem('climalens.geminiKey', 'test-key');
    localStorage.setItem('climalens.settings.v1', JSON.stringify({ aiEnabled: true, provider: 'gemini', geminiModel: 'gemini-3.8-flash' }));
    mockFetch([
      ['air-quality-api', () => json(delhi)],
      ['api.open-meteo.com/v1/forecast', () => json(weather)],
      ['generativelanguage.googleapis.com', () => json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ bullets: ['Hazardous air everywhere.', 'b', 'c'] }) }] } }] })],
    ]);
    window.location.hash = '#lat=28.6139&lon=77.209&persona=healthcare';
    render(<App />);
    expect(await screen.findByText(/Guardrail rejected AI phrasing/)).toBeInTheDocument();
    expect(screen.getByTestId('brief-bullets').textContent).toMatch(/Patient advisory: Unhealthy/);
    const call = globalThis.fetch.mock.calls.find(([u]) => String(u).includes('generativelanguage'));
    expect(call[0]).toContain('/v1beta/models/gemini-3.8-flash:generateContent');
    expect(call[1].headers['x-goog-api-key']).toBe('test-key');
  });
});

describe('stale-data labelling', () => {
  it('keeps the old place name on old data while a new pin loads', async () => {
    let release;
    globalThis.fetch = vi.fn((url) => {
      const u = String(url);
      if (u.includes('api.open-meteo.com/v1/forecast')) return json(weather);
      if (u.includes('latitude=28.6139')) return new Promise((r) => (release = () => r(new Response(JSON.stringify(delhi), { status: 200 }))));
      return json(bengaluru);
    });
    render(<App />);
    expect(await screen.findByTestId('severity-label')).toHaveTextContent('Moderate');
    fireEvent.click(screen.getByRole('button', { name: /New Delhi/ }));
    expect(await screen.findByText(/Loading live data for New Delhi, India/)).toBeInTheDocument();
    expect(screen.getByText(/Deterministic risk severity · Bengaluru, India/)).toBeInTheDocument();
    release();
    await waitFor(() => expect(screen.getByText(/Deterministic risk severity · New Delhi, India/)).toBeInTheDocument());
    expect(screen.getByTestId('severity-label')).toHaveTextContent('Unhealthy');
  });
});
