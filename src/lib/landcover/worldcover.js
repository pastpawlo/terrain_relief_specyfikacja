// Klasyfikacja pokrycia terenu — ESA WorldCover 2021 (10m, 11 klas).
//
// Reprojekcja (główne ryzyko techniczne wg specyfikacji) rozwiązana u źródła:
// pobieramy gotowe kafelki WMTS Terrascope w TILEMATRIXSET=EPSG:3857 — tym samym
// układzie co Mapbox Terrain-RGB — więc siatki są piksel-w-piksel spójne i nie ma
// dryfu typu "las kończy się 10m przed brzegiem jeziora".
//
// Renderowane kafelki mają stałą legendę kolorów; mapujemy kolor -> klasa -> warstwa.
// Fallback heurystyczny (na podstawie wysokości) gdy WMTS jest nieosiągalny.

import { lngLatToTile, tileToLngLat, pickZoomForBounds } from '../geo/mercator.js';
import { WORLDCOVER_TO_LAYER } from '../../config/constants.js';

const TILE_SIZE = 256;

// Oficjalna paleta WorldCover (klasa -> [r,g,b]).
const WORLDCOVER_PALETTE = [
  { cls: 10, rgb: [0, 100, 0] },
  { cls: 20, rgb: [255, 187, 34] },
  { cls: 30, rgb: [255, 255, 76] },
  { cls: 40, rgb: [240, 150, 255] },
  { cls: 50, rgb: [250, 0, 0] },
  { cls: 60, rgb: [180, 180, 180] },
  { cls: 70, rgb: [240, 240, 240] },
  { cls: 80, rgb: [0, 100, 200] },
  { cls: 90, rgb: [0, 150, 160] },
  { cls: 95, rgb: [0, 207, 117] },
  { cls: 100, rgb: [250, 230, 160] },
];

function nearestClass(r, g, b) {
  let best = 30, bestD = Infinity;
  for (const { cls, rgb } of WORLDCOVER_PALETTE) {
    const d = (r - rgb[0]) ** 2 + (g - rgb[1]) ** 2 + (b - rgb[2]) ** 2;
    if (d < bestD) { bestD = d; best = cls; }
  }
  return best;
}

const WMTS = 'https://services.terrascope.be/wmts/v2';

function tileUrl(z, x, y) {
  return `${WMTS}?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=WORLDCOVER_2021_MAP&STYLE=default&TILEMATRIXSET=EPSG:3857&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}&FORMAT=image%2Fpng`;
}

async function loadTile(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`WorldCover WMTS HTTP ${res.status}`);
  return createImageBitmap(await res.blob());
}

// Zwraca { layerGrid: Uint8 (indeks warstwy) lub raczej string ids w Array, gridN, source }
// Dla każdego węzła siatki DEM zwraca id warstwy koloru.
export async function fetchLandCover(bounds, { gridN = 256 } = {}) {
  try {
    const zoom = pickZoomForBounds(bounds, 6, 14);
    const nw = lngLatToTile(bounds.west, bounds.north, zoom);
    const se = lngLatToTile(bounds.east, bounds.south, zoom);
    const tileX0 = Math.floor(nw.x), tileY0 = Math.floor(nw.y);
    const tileX1 = Math.floor(se.x), tileY1 = Math.floor(se.y);
    const cols = tileX1 - tileX0 + 1, rows = tileY1 - tileY0 + 1;

    const canvas = document.createElement('canvas');
    canvas.width = cols * TILE_SIZE;
    canvas.height = rows * TILE_SIZE;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const tasks = [];
    for (let ty = tileY0; ty <= tileY1; ty++) {
      for (let tx = tileX0; tx <= tileX1; tx++) {
        const px = (tx - tileX0) * TILE_SIZE;
        const py = (ty - tileY0) * TILE_SIZE;
        tasks.push(
          loadTile(tileUrl(zoom, tx, ty)).then((bm) =>
            ctx.drawImage(bm, 0, 0, bm.width, bm.height, px, py, TILE_SIZE, TILE_SIZE),
          ),
        );
      }
    }
    await Promise.all(tasks);

    const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const topLeft = tileToLngLat(tileX0, tileY0, zoom);
    const bottomRight = tileToLngLat(tileX1 + 1, tileY1 + 1, zoom);
    const cb = { west: topLeft.lng, north: topLeft.lat, east: bottomRight.lng, south: bottomRight.lat };

    const layerGrid = new Array(gridN * gridN);
    for (let j = 0; j < gridN; j++) {
      const lat = bounds.north - (j / (gridN - 1)) * (bounds.north - bounds.south);
      for (let i = 0; i < gridN; i++) {
        const lng = bounds.west + (i / (gridN - 1)) * (bounds.east - bounds.west);
        const fx = ((lng - cb.west) / (cb.east - cb.west)) * canvas.width;
        const fy = ((cb.north - lat) / (cb.north - cb.south)) * canvas.height;
        const x = Math.max(0, Math.min(canvas.width - 1, Math.round(fx)));
        const y = Math.max(0, Math.min(canvas.height - 1, Math.round(fy)));
        const idx = (y * canvas.width + x) * 4;
        const cls = nearestClass(img[idx], img[idx + 1], img[idx + 2]);
        layerGrid[j * gridN + i] = WORLDCOVER_TO_LAYER[cls] || 'neutral';
      }
    }
    return { layerGrid, gridN, source: 'worldcover' };
  } catch (e) {
    console.warn('WorldCover nieosiągalny, używam heurystyki wysokościowej:', e.message);
    return null; // wywołujący wykona fallback z DEM
  }
}

// Fallback: prosta klasyfikacja na podstawie znormalizowanej wysokości i nachylenia.
export function heuristicLandCover(dem) {
  const { grid, gridN, min, max } = dem;
  const range = Math.max(1, max - min);
  const layerGrid = new Array(gridN * gridN);
  for (let i = 0; i < grid.length; i++) {
    const n = (grid[i] - min) / range;
    let id;
    if (n < 0.08) id = 'water';
    else if (n < 0.55) id = 'forest';
    else if (n < 0.8) id = 'neutral';
    else id = 'rock';
    layerGrid[i] = id;
  }
  return { layerGrid, gridN, source: 'heuristic' };
}
