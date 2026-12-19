import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { clampLat, formatCoords, normalizeLon, round } from '../lib/format.js';

// A CSS pin avoids Leaflet's default PNG icon, which breaks under bundlers.
const pinIcon = (color) =>
  L.divIcon({
    className: 'climalens-pin',
    html: `<span style="--pin:${color}"></span>`,
    iconSize: [28, 28],
    iconAnchor: [14, 28],
    popupAnchor: [0, -26],
  });

function ClickHandler({ onPick }) {
  useMapEvents({
    click(e) {
      onPick({ lat: round(clampLat(e.latlng.lat)), lon: round(normalizeLon(e.latlng.lng)), name: null });
    },
  });
  return null;
}

function FlyTo({ location }) {
  const map = useMap();
  useEffect(() => {
    if (!location) return;
    const target = [location.lat, location.lon];
    const zoom = Math.max(map.getZoom(), 9);
    const size = map.getSize();
    // flyTo needs a laid-out container; a hidden or zero-size map (collapsed panel,
    // background tab, test DOM) would otherwise produce NaN coordinates.
    if (!size.x || !size.y) {
      map.setView(target, zoom, { animate: false });
      return;
    }
    try {
      map.flyTo(target, zoom, { duration: 0.8 });
    } catch {
      map.setView(target, zoom, { animate: false });
    }
  }, [location, map]);
  return null;
}

export default function MapPanel({ location, onPick, color = '#22d3ee', label }) {
  return (
    <div className="relative h-full min-h-[320px] overflow-hidden rounded-2xl border border-slate-800">
      <MapContainer
        center={[location.lat, location.lon]}
        zoom={9}
        worldCopyJump
        className="h-full w-full"
        attributionControl
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        <ClickHandler onPick={onPick} />
        <FlyTo location={location} />
        <Marker position={[location.lat, location.lon]} icon={pinIcon(color)}>
          <Popup>
            <strong>{location.name || 'Dropped pin'}</strong>
            <br />
            {formatCoords(location.lat, location.lon)}
            {label ? (
              <>
                <br />
                {label}
              </>
            ) : null}
          </Popup>
        </Marker>
      </MapContainer>
      <div className="pointer-events-none absolute left-14 top-3 z-[500] rounded-lg bg-slate-950/80 px-2.5 py-1 text-xs text-slate-300 backdrop-blur">
        Click anywhere on the map to drop a pin
      </div>
    </div>
  );
}
