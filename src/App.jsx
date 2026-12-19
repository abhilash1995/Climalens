import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import MapPanel from './components/MapPanel.jsx';
import LocationBar from './components/LocationBar.jsx';
import RiskBanner from './components/RiskBanner.jsx';
import MetricStrip from './components/MetricStrip.jsx';
import PollenPanel from './components/PollenPanel.jsx';
import PersonaTranslator from './components/PersonaTranslator.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import DevInspector from './components/DevInspector.jsx';
import { useLocationData } from './hooks/useLocationData.js';
import { useSettings } from './hooks/useSettings.js';
import { readHash, useHashSync } from './hooks/useHashState.js';
import { DEFAULT_CITY } from './config/cities.js';
import { formatCoords } from './lib/format.js';
import { PERSONAS } from './translator/personas.js';

// Recharts is the heaviest dependency; load it in its own chunk.
const TrendChart = lazy(() => import('./components/TrendChart.jsx'));

function initialState() {
  const h = readHash();
  return {
    location: h.location ?? { lat: DEFAULT_CITY.lat, lon: DEFAULT_CITY.lon, name: `${DEFAULT_CITY.name}, ${DEFAULT_CITY.country}`, presetId: DEFAULT_CITY.id },
    persona: PERSONAS.some((p) => p.id === h.persona) ? h.persona : 'healthcare',
  };
}

function Skeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading live data">
      <div className="h-28 animate-pulse rounded-2xl bg-slate-800/70" />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-7">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-800/70" />
        ))}
      </div>
      <div className="h-48 animate-pulse rounded-2xl bg-slate-800/70" />
    </div>
  );
}

function ErrorState({ error, onRetry }) {
  const title =
    error?.kind === 'timeout'
      ? 'Open-Meteo took too long to respond'
      : error?.kind === 'network'
        ? 'Could not reach Open-Meteo'
        : error?.status === 429
          ? 'Open-Meteo rate limit reached'
          : 'Live data request failed';
  return (
    <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-5" role="alert">
      <p className="font-semibold text-rose-200">{title}</p>
      <p className="mt-1 text-sm text-rose-200/80">{error?.message ?? 'Unknown error'}</p>
      <p className="mt-1 text-xs text-slate-400">The Developer API Inspector below shows the exact request and response.</p>
      <button type="button" onClick={onRetry} className="mt-3 rounded-lg bg-rose-500 px-4 py-1.5 text-sm font-semibold text-white hover:bg-rose-400">
        Retry
      </button>
    </div>
  );
}

export default function App() {
  const [{ location, persona }, setUi] = useState(initialState);
  const [settings, saveSettings] = useSettings();
  const [showSettings, setShowSettings] = useState(false);
  const [lastQuery, setLastQuery] = useState('');
  const data = useLocationData(location);
  useHashSync(location, persona);

  const setLocation = useCallback((loc) => setUi((u) => ({ ...u, location: loc })), []);
  const setPersona = useCallback((p) => setUi((u) => ({ ...u, persona: p })), []);
  const onGeocodeCall = useCallback(
    (record, q) => {
      setLastQuery(q);
      data.recordCall('geocoding', record);
    },
    [data.recordCall], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const placeName = location.name || formatCoords(location.lat, location.lon);
  // While a new pin loads, the panels still show the previous place's data, so label them with that place.
  const dataLoc = data.dataLocation ?? location;
  const dataPlaceName = dataLoc.name || formatCoords(dataLoc.lat, dataLoc.lon);
  const pinColor = data.assessment?.severity?.color ?? '#22d3ee';
  const stale = data.status === 'loading' && data.assessment;
  const pinLabel = useMemo(
    () => (data.assessment?.available ? `${data.assessment.severity.label} · US AQI ${data.assessment.overallAqi}` : null),
    [data.assessment],
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-7 w-7" />
            <div>
              <h1 className="text-base font-bold leading-tight tracking-tight">ClimaLens</h1>
              <p className="text-[11px] text-slate-400">Climate API Explorer &amp; Risk Translator</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span
              className="hidden rounded-full border border-slate-700 px-2.5 py-1 text-slate-400 sm:inline"
              title="Air quality and weather are fetched live from Open-Meteo's public API. No account or API key is needed."
            >
              Live data from Open-Meteo · free, no API key
            </span>
            <button type="button" onClick={() => setShowSettings(true)} className="rounded-lg border border-slate-700 px-3 py-1.5 text-slate-200 hover:border-cyan-400">
              ⚙ Settings
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1400px] gap-4 px-4 py-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex flex-col gap-3 lg:sticky lg:top-4 lg:h-[calc(100vh-6rem)]">
          <LocationBar location={location} onSelect={setLocation} onGeocodeCall={onGeocodeCall} />
          <div className="min-h-[320px] flex-1">
            <MapPanel location={location} onPick={setLocation} color={pinColor} label={pinLabel} />
          </div>
          <p className="text-[11px] text-slate-500">
            Pinned: <span className="font-mono text-slate-300">{formatCoords(location.lat, location.lon)}</span>
            {location.name ? ` · ${location.name}` : ''}
          </p>
        </div>

        <div className={`flex flex-col gap-4 transition-opacity ${stale ? 'opacity-60' : ''}`}>
          {data.status === 'error' ? (
            <ErrorState error={data.error} onRetry={data.retry} />
          ) : !data.assessment ? (
            <Skeleton />
          ) : (
            <>
              {stale && (
                <p className="text-xs text-cyan-300" role="status">
                  Loading live data for {placeName}…
                </p>
              )}
              <RiskBanner assessment={data.assessment} placeName={dataPlaceName} />
              <MetricStrip assessment={data.assessment} weatherError={data.weatherError} />
              <PersonaTranslator
                assessment={data.assessment}
                placeName={dataPlaceName}
                persona={persona}
                onPersona={setPersona}
                settings={settings}
                onOpenSettings={() => setShowSettings(true)}
              />
              <section className="grid gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-slate-200">Next 24 hours · PM2.5 and US AQI</h3>
                  <Suspense fallback={<div className="h-56 animate-pulse rounded-xl bg-slate-800/60" />}>
                    <TrendChart series={data.assessment.trend.series} />
                  </Suspense>
                </div>
                <PollenPanel pollen={data.assessment.pollen} />
              </section>
            </>
          )}
          <DevInspector calls={data.calls} location={location} lastQuery={lastQuery} />
          <footer className="pb-6 text-[11px] leading-relaxed text-slate-500">
            Data: <a className="underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> (CAMS) under CC BY 4.0 · Map ©{' '}
            <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors. Severity uses US EPA AQI breakpoints and WHO 2021
            guidelines in code; it is a screening tool, not medical or regulatory advice.
          </footer>
        </div>
      </main>

      {showSettings && <SettingsModal settings={settings} onSave={saveSettings} onClose={() => setShowSettings(false)} />}
    </div>
  );
}
