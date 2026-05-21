// Lekki parser GPX (track / route / waypoints) oparty na DOMParser przeglądarki.
// Zwraca listę punktów {lat, lng, ele?} z trackpoints lub routepoints.

import { douglasPeucker, polylineLengthMeters } from '../geo/douglasPeucker.js';

export function parseGpx(text, { simplifyToleranceM = 15 } = {}) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const parseError = doc.querySelector('parsererror');
  if (parseError) throw new Error('Nieprawidłowy plik GPX (błąd parsowania XML).');

  // Preferujemy trkpt, potem rtept, potem wpt.
  let nodes = Array.from(doc.getElementsByTagName('trkpt'));
  if (nodes.length === 0) nodes = Array.from(doc.getElementsByTagName('rtept'));
  if (nodes.length === 0) nodes = Array.from(doc.getElementsByTagName('wpt'));
  if (nodes.length === 0) throw new Error('Plik GPX nie zawiera punktów trasy.');

  const points = nodes.map((n) => {
    const lat = parseFloat(n.getAttribute('lat'));
    const lng = parseFloat(n.getAttribute('lon'));
    const eleEl = n.getElementsByTagName('ele')[0];
    const ele = eleEl ? parseFloat(eleEl.textContent) : undefined;
    return { lat, lng, ele };
  }).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));

  const rawCount = points.length;
  const simplified = douglasPeucker(points, simplifyToleranceM);

  return {
    points: simplified,
    rawCount,
    simplifiedCount: simplified.length,
    lengthMeters: polylineLengthMeters(simplified),
  };
}

export function gpxBounds(points) {
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  for (const p of points) {
    west = Math.min(west, p.lng);
    east = Math.max(east, p.lng);
    south = Math.min(south, p.lat);
    north = Math.max(north, p.lat);
  }
  return { west, south, east, north };
}
