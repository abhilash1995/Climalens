import { useEffect, useState } from 'react';

/** Shareable demo links: #lat=12.97&lon=77.59&persona=workforce */
export function readHash() {
  if (typeof window === 'undefined') return {};
  const p = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const lat = Number(p.get('lat'));
  const lon = Number(p.get('lon'));
  const out = {};
  if (p.has('lat') && p.has('lon') && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
    out.location = { lat, lon, name: p.get('name') || null };
  }
  if (p.get('persona')) out.persona = p.get('persona');
  return out;
}

export function useHashSync(location, persona) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  useEffect(() => {
    if (!ready || !location) return;
    const p = new URLSearchParams({ lat: String(location.lat), lon: String(location.lon), persona });
    if (location.name) p.set('name', location.name);
    window.history.replaceState(null, '', `#${p.toString()}`);
  }, [ready, location, persona]);
}
