// Pobieranie i dekodowanie danych wysokości z Mapbox Terrain-RGB.
// Dekodowanie: elevation = -10000 + (R*65536 + G*256 + B) * 0.1  [metry]
// Pobieramy kafelki pokrywające bbox, sklejamy do jednego canvasu, próbkujemy siatkę DEM.

import { lngLatToTile, tileToLngLat, pickZoomForBounds } from '../geo/mercator.js';

const TILE_SIZE = 256;

function decodeElevation(r, g, b) {
  return -10000 + (r * 65536 + g * 256 + b) * 0.1;
}

async function loadTileImage(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Mapbox tile HTTP ${res.status}`);
  const blob = await res.blob();
  const bitmap = await createImageBitmap(blob);
  return bitmap;
}

// Zwraca: { grid: Float32Array(gridN*gridN), gridN, min, max, bounds, zoom }
// oraz funkcję mapowania (lng,lat)->wysokość interpolowana.
export async function fetchDEM(bounds, token, { gridN = 256 } = {}) {
  if (!token) throw new Error('Brak tokena Mapbox (VITE_MAPBOX_TOKEN).');

  const zoom = pickZoomForBounds(bounds, 6, 14);
  const nw = lngLatToTile(bounds.west, bounds.north, zoom);
  const se = lngLatToTile(bounds.east, bounds.south, zoom);
  const tileX0 = Math.floor(nw.x);
  const tileY0 = Math.floor(nw.y);
  const tileX1 = Math.floor(se.x);
  const tileY1 = Math.floor(se.y);

  const cols = tileX1 - tileX0 + 1;
  const rows = tileY1 - tileY0 + 1;

  const canvas = document.createElement('canvas');
  canvas.width = cols * TILE_SIZE;
  canvas.height = rows * TILE_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const tasks = [];
  for (let ty = tileY0; ty <= tileY1; ty++) {
    for (let tx = tileX0; tx <= tileX1; tx++) {
      const url = `https://api.mapbox.com/v4/mapbox.terrain-rgb/${zoom}/${tx}/${ty}@2x.pngraw?access_token=${token}`;
      const px = (tx - tileX0) * TILE_SIZE;
      const py = (ty - tileY0) * TILE_SIZE;
      tasks.push(
        loadTileImage(url).then((bitmap) => {
          ctx.drawImage(bitmap, 0, 0, bitmap.width, bitmap.height, px, py, TILE_SIZE, TILE_SIZE);
        }),
      );
    }
  }
  await Promise.all(tasks);

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = img.data;

  // Geograficzne granice sklejonego canvasu (rogi kafelków).
  const topLeft = tileToLngLat(tileX0, tileY0, zoom);
  const bottomRight = tileToLngLat(tileX1 + 1, tileY1 + 1, zoom);
  const canvasBounds = {
    west: topLeft.lng,
    north: topLeft.lat,
    east: bottomRight.lng,
    south: bottomRight.lat,
  };

  // Próbkowanie wysokości w danym punkcie geograficznym z canvasu.
  function elevAtLngLat(lng, lat) {
    const fx = ((lng - canvasBounds.west) / (canvasBounds.east - canvasBounds.west)) * canvas.width;
    const fy = ((canvasBounds.north - lat) / (canvasBounds.north - canvasBounds.south)) * canvas.height;
    const x = Math.max(0, Math.min(canvas.width - 1, Math.round(fx)));
    const y = Math.max(0, Math.min(canvas.height - 1, Math.round(fy)));
    const idx = (y * canvas.width + x) * 4;
    return decodeElevation(data[idx], data[idx + 1], data[idx + 2]);
  }

  // Próbkujemy regularną siatkę gridN x gridN w obrębie WYBRANEGO bbox.
  const grid = new Float32Array(gridN * gridN);
  let min = Infinity, max = -Infinity;
  for (let j = 0; j < gridN; j++) {
    const lat = bounds.north - (j / (gridN - 1)) * (bounds.north - bounds.south);
    for (let i = 0; i < gridN; i++) {
      const lng = bounds.west + (i / (gridN - 1)) * (bounds.east - bounds.west);
      const e = elevAtLngLat(lng, lat);
      grid[j * gridN + i] = e;
      if (e < min) min = e;
      if (e > max) max = e;
    }
  }

  return { grid, gridN, min, max, bounds, zoom, elevAtLngLat };
}
