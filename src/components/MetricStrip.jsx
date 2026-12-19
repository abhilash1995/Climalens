import { formatValue, isMissing, NA_LABEL } from '../lib/format.js';

function Tile({ label, value, unit, sub, tone, testId }) {
  const missing = value === NA_LABEL;
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3" data-testid={testId}>
      <p className="text-[11px] uppercase tracking-wider text-slate-400">{label}</p>
      <p className={`mt-1 tabular-nums ${missing ? 'text-sm font-medium text-slate-500' : 'text-xl font-semibold text-slate-100'}`}>
        {value}
        {!missing && unit ? <span className="ml-1 text-xs font-normal text-slate-400">{unit}</span> : null}
      </p>
      {sub ? <p className={`mt-0.5 text-[11px] ${tone ?? 'text-slate-500'}`}>{sub}</p> : null}
    </div>
  );
}

const whoSub = (p) =>
  p.whoRatio === null ? null : p.exceedsWho ? `${p.whoRatio.toFixed(1)}× WHO ${p.who.averaging}` : `Within WHO ${p.who.averaging}`;

export default function MetricStrip({ assessment, weatherError }) {
  const byKey = Object.fromEntries(assessment.pollutants.map((p) => [p.key, p]));
  const pm25 = byKey.pm2_5;
  const pm10 = byKey.pm10;
  const o3 = byKey.ozone;
  const no2 = byKey.nitrogen_dioxide;
  const w = assessment.weather;
  const wxMissing = weatherError ? 'Weather unavailable' : null;
  const tempHumidity =
    isMissing(w.temperature) && isMissing(w.humidity)
      ? NA_LABEL
      : `${formatValue(w.temperature, { digits: 1 })}° / ${formatValue(w.humidity, { digits: 0 })}%`;

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-7">
      <Tile label="Open-Meteo US AQI" value={formatValue(assessment.apiComposite, { digits: 0 })} sub={`EU AQI ${formatValue(assessment.europeanAqi, { digits: 0 })}`} testId="metric-us-aqi" />
      <Tile label="PM2.5" value={formatValue(pm25.concentration)} unit="µg/m³" sub={whoSub(pm25)} tone={pm25.exceedsWho ? 'text-amber-300' : undefined} testId="metric-pm25" />
      <Tile label="PM10" value={formatValue(pm10.concentration)} unit="µg/m³" sub={whoSub(pm10)} tone={pm10.exceedsWho ? 'text-amber-300' : undefined} testId="metric-pm10" />
      <Tile label="Ozone" value={formatValue(o3.concentration)} unit="µg/m³" sub={o3.subIndex === null ? null : `Sub-index ${o3.subIndex}`} testId="metric-ozone" />
      <Tile label="NO₂" value={formatValue(no2.concentration)} unit="µg/m³" sub={whoSub(no2)} tone={no2.exceedsWho ? 'text-amber-300' : undefined} testId="metric-no2" />
      <Tile label="UV index" value={formatValue(assessment.uv.value)} sub={assessment.uv.band} testId="metric-uv" />
      <Tile
        label="Temp / Humidity"
        value={tempHumidity}
        sub={wxMissing ?? (assessment.heat.band ? `Feels like ${formatValue(w.feelsLike, { digits: 0 })}° · ${assessment.heat.band}` : `Wind ${formatValue(w.wind, { digits: 0, unit: 'km/h' })}`)}
        tone={wxMissing ? 'text-amber-300' : undefined}
        testId="metric-weather"
      />
    </div>
  );
}
