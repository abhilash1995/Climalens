import { ResponsiveContainer, ComposedChart, Line, Area, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine, Legend } from 'recharts';
import { hourLabel } from '../lib/format.js';

export default function TrendChart({ series }) {
  const hasData = series.some((p) => p.pm2_5 !== null || p.us_aqi !== null);
  if (!hasData) {
    return (
      <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-slate-700 text-sm text-slate-500">
        24-hour forecast N/A for region
      </div>
    );
  }
  const data = series.map((p) => ({ ...p, hour: hourLabel(p.time) }));
  return (
    <div className="h-56 w-full" data-testid="trend-chart">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="#1e293b" vertical={false} />
          <XAxis dataKey="hour" tick={{ fill: '#94a3b8', fontSize: 11 }} interval={3} tickLine={false} axisLine={{ stroke: '#334155' }} />
          <YAxis yAxisId="pm" tick={{ fill: '#94a3b8', fontSize: 11 }} tickLine={false} axisLine={false} />
          <YAxis yAxisId="aqi" orientation="right" tick={{ fill: '#94a3b8', fontSize: 11 }} tickLine={false} axisLine={false} />
          <Tooltip
            contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8, fontSize: 12 }}
            labelStyle={{ color: '#e2e8f0' }}
            formatter={(v, name) => (v === null || v === undefined ? ['N/A', name] : [v, name])}
          />
          <Legend wrapperStyle={{ fontSize: 12, color: '#cbd5e1' }} />
          <ReferenceLine yAxisId="pm" y={15} stroke="#f59e0b" strokeDasharray="4 4" label={{ value: 'WHO 24h PM2.5', fill: '#f59e0b', fontSize: 10, position: 'insideTopLeft' }} />
          <Area yAxisId="pm" type="monotone" dataKey="pm2_5" name="PM2.5 (µg/m³)" stroke="#22d3ee" fill="#22d3ee33" connectNulls={false} isAnimationActive={false} />
          <Line yAxisId="aqi" type="monotone" dataKey="us_aqi" name="US AQI" stroke="#a78bfa" strokeWidth={2} dot={false} connectNulls={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
