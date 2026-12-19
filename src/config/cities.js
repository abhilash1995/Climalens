// Quick-jump presets. Coordinates are city-centre values from the Open-Meteo Geocoding API.
export const PRESET_CITIES = [
  { id: 'bengaluru', name: 'Bengaluru', country: 'India', lat: 12.9719, lon: 77.5937 },
  { id: 'new-delhi', name: 'New Delhi', country: 'India', lat: 28.6139, lon: 77.209 },
  { id: 'london', name: 'London', country: 'United Kingdom', lat: 51.5072, lon: -0.1276 },
  { id: 'san-francisco', name: 'San Francisco', country: 'United States', lat: 37.7749, lon: -122.4194 },
  { id: 'tokyo', name: 'Tokyo', country: 'Japan', lat: 35.6762, lon: 139.6503 },
  { id: 'mumbai', name: 'Mumbai', country: 'India', lat: 19.076, lon: 72.8777 },
];

export const DEFAULT_CITY = PRESET_CITIES[0];
