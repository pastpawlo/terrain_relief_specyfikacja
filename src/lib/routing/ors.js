// Routing przez OpenRouteService — snap-to-trail po szlakach OSM.
// Profile: pieszy (foot-hiking), rowerowy (cycling-mountain), narciarski (foot-hiking jako fallback).
// Fallback: jeśli ORS nie znajdzie trasy (odległe obszary), zwracamy linie proste między punktami.

const PROFILE_MAP = {
  hiking: 'foot-hiking',
  cycling: 'cycling-mountain',
  ski: 'foot-hiking', // ORS nie ma profilu narciarskiego — używamy pieszego po szlakach
};

export const ROUTE_PROFILES = [
  { id: 'hiking', label: 'Pieszy' },
  { id: 'cycling', label: 'Rowerowy' },
  { id: 'ski', label: 'Narciarski' },
];

// waypoints: [{lng, lat}, ...]
// Zwraca: { points: [{lng,lat}], fallback: bool, message?: string }
export async function routeSnapToTrail(waypoints, profile, apiKey) {
  if (!apiKey) throw new Error('Brak klucza OpenRouteService (VITE_ORS_API_KEY).');
  if (waypoints.length < 2) return { points: waypoints.map((p) => ({ ...p })), fallback: false };

  const orsProfile = PROFILE_MAP[profile] || 'foot-hiking';
  const url = `https://api.openrouteservice.org/v2/directions/${orsProfile}/geojson`;
  const body = { coordinates: waypoints.map((p) => [p.lng, p.lat]) };

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      // 404/2009 itp. — brak trasy. Fallback do linii prostych.
      return straightLineFallback(waypoints, `ORS nie znalazł szlaku (HTTP ${res.status}).`);
    }
    const json = await res.json();
    const coords = json?.features?.[0]?.geometry?.coordinates;
    if (!coords || !coords.length) {
      return straightLineFallback(waypoints, 'ORS zwrócił pustą trasę.');
    }
    return { points: coords.map(([lng, lat]) => ({ lng, lat })), fallback: false };
  } catch (e) {
    return straightLineFallback(waypoints, `Błąd połączenia z ORS: ${e.message}`);
  }
}

export function straightLineFallback(waypoints, message) {
  return {
    points: waypoints.map((p) => ({ lng: p.lng, lat: p.lat })),
    fallback: true,
    message: message + ' Trasa narysowana jako linie proste między punktami.',
  };
}
