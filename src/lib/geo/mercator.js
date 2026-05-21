// Matematyka Web Mercator (EPSG:3857) i kafelków slippy-map.
// Używana wspólnie przez pobieranie DEM (Terrain-RGB) oraz reprojekcję land-cover,
// żeby oba źródła były spójne (jeden piksel niedopasowania = widoczny artefakt).

const R = 6378137; // promień Ziemi (Web Mercator)

export function lngLatToMercator(lng, lat) {
  const x = (R * lng * Math.PI) / 180;
  const y = R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  return { x, y };
}

export function mercatorToLngLat(x, y) {
  const lng = (x / R) * (180 / Math.PI);
  const lat = (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * (180 / Math.PI);
  return { lng, lat };
}

// Odległość w metrach między dwoma punktami (haversine) — do live km i Douglas-Peucker.
export function haversineMeters(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Wymiary bounding-boxa w kilometrach (do wyświetlania na żywo).
export function bboxSizeKm(bounds) {
  const { west, south, east, north } = bounds;
  const widthM = haversineMeters({ lat: (north + south) / 2, lng: west }, { lat: (north + south) / 2, lng: east });
  const heightM = haversineMeters({ lat: south, lng: (west + east) / 2 }, { lat: north, lng: (west + east) / 2 });
  return { widthKm: widthM / 1000, heightKm: heightM / 1000 };
}

// --- Kafelki slippy-map ---
export function lngLatToTile(lng, lat, z) {
  const n = 2 ** z;
  const x = ((lng + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
}

export function tileToLngLat(x, y, z) {
  const n = 2 ** z;
  const lng = (x / n) * 360 - 180;
  const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n)));
  const lat = (latRad * 180) / Math.PI;
  return { lng, lat };
}

// Dobiera zoom tak, by bbox pokryty był rozsądną liczbą kafelków (limit Mapbox free tier).
export function pickZoomForBounds(bounds, targetTilesPerSide = 4, maxZoom = 14) {
  for (let z = maxZoom; z >= 1; z--) {
    const nw = lngLatToTile(bounds.west, bounds.north, z);
    const se = lngLatToTile(bounds.east, bounds.south, z);
    const tilesX = Math.abs(Math.floor(se.x) - Math.floor(nw.x)) + 1;
    const tilesY = Math.abs(Math.floor(se.y) - Math.floor(nw.y)) + 1;
    if (tilesX <= targetTilesPerSide && tilesY <= targetTilesPerSide) return z;
  }
  return 1;
}
