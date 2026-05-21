// Generowanie geometrii reliefu terenu z DEM.
//
// Układ: model wyśrodkowany w (0,0); X = szerokość, Y = wysokość (relief), Z = głębokość.
// Dno bazy na Y=0, góra bazy na Y=baseThickness, relief ponad bazą.
//
// Skala pionowa: scale = sizeMm / horizontalRealMeters; reliefMm = (elev-min)*scale*VE.
// (Dla 1300m/30km i 170mm oraz VE=1 daje ~7mm — zgodnie ze specyfikacją.)
//
// Eksport wielokolorowy: górne trójkąty są grupowane wg warstwy koloru, każda warstwa
// staje się osobną bryłą (pryzmy ekstrudowane do poziomu bazy) -> 5-6 osobnych obiektów .3MF.

import * as THREE from 'three';
import { hexToRgb01 } from '../util/color.js';

// Czy węzeł (i,j) jest wewnątrz footprintu dla danego kształtu.
function insideFootprint(i, j, gridN, shape) {
  if (shape === 'circle') {
    const cx = (gridN - 1) / 2;
    const u = (i - cx) / cx;
    const v = (j - cx) / cx;
    return u * u + v * v <= 1.0;
  }
  return true; // square / rectangle — pełna siatka
}

// Buduje model. Zwraca:
//  - previewGeometry: BufferGeometry z vertex colors (do podglądu Three.js)
//  - layerSolids: { [layerId]: Float32Array positions } (osobne bryły do .3MF)
//  - meta: { width, depth, reliefHeight, baseThickness, topZAt(i,j) }
export function buildTerrain({ dem, layerGrid, sizeMm, aspect = 1, shape = 'square', verticalExaggeration, baseThicknessMm, horizontalRealMeters, layerColors }) {
  const { grid, gridN, min, max } = dem;
  const widthMm = sizeMm;
  const depthMm = sizeMm / aspect;
  const scale = sizeMm / horizontalRealMeters; // mm na metr (poziomo)

  const reliefAt = (idx) => (grid[idx] - min) * scale * 1000 * verticalExaggeration / 1000;
  // uwaga: grid w metrach; scale w mm/m; reliefMm = (elev-min[m]) * scale[mm/m] * VE
  const reliefMm = (idx) => (grid[idx] - min) * scale * verticalExaggeration;

  // pozycja XYZ węzła (i,j)
  const posAt = (i, j) => {
    const x = (i / (gridN - 1) - 0.5) * widthMm;
    const z = (j / (gridN - 1) - 0.5) * depthMm;
    const y = baseThicknessMm + reliefMm(j * gridN + i);
    return [x, y, z];
  };

  // --- Podgląd: indeksowana siatka top surface + vertex colors ---
  const positions = [];
  const colors = [];
  const indices = [];
  const vertexIndex = new Int32Array(gridN * gridN).fill(-1);

  const layerColorRgb = {};
  for (const [id, hex] of Object.entries(layerColors)) layerColorRgb[id] = hexToRgb01(hex);

  let vCount = 0;
  for (let j = 0; j < gridN; j++) {
    for (let i = 0; i < gridN; i++) {
      if (!insideFootprint(i, j, gridN, shape)) continue;
      const [x, y, z] = posAt(i, j);
      positions.push(x, y, z);
      const layerId = layerGrid[j * gridN + i] || 'neutral';
      const c = layerColorRgb[layerId] || [0.6, 0.6, 0.6];
      colors.push(c[0], c[1], c[2]);
      vertexIndex[j * gridN + i] = vCount++;
    }
  }

  // trójkąty top surface
  const quadLayer = []; // dla eksportu: lista trójkątów z layerId
  for (let j = 0; j < gridN - 1; j++) {
    for (let i = 0; i < gridN - 1; i++) {
      const a = vertexIndex[j * gridN + i];
      const b = vertexIndex[j * gridN + (i + 1)];
      const c = vertexIndex[(j + 1) * gridN + i];
      const d = vertexIndex[(j + 1) * gridN + (i + 1)];
      if (a < 0 || b < 0 || c < 0 || d < 0) continue; // poza footprintem
      indices.push(a, c, b, b, c, d);

      // dominująca warstwa dla pary trójkątów (do eksportu pryzm)
      const l1 = layerGrid[j * gridN + i] || 'neutral';
      quadLayer.push({ i, j, layer: l1 });
    }
  }

  const previewGeometry = new THREE.BufferGeometry();
  previewGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  previewGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  previewGeometry.setIndex(indices);
  previewGeometry.computeVertexNormals();

  // --- Eksport: pryzmy ekstrudowane do bazy, grupowane wg warstwy ---
  const layerSolids = {};
  const pushTri = (arr, p1, p2, p3) => arr.push(...p1, ...p2, ...p3);

  for (let j = 0; j < gridN - 1; j++) {
    for (let i = 0; i < gridN - 1; i++) {
      if (
        !insideFootprint(i, j, gridN, shape) ||
        !insideFootprint(i + 1, j, gridN, shape) ||
        !insideFootprint(i, j + 1, gridN, shape) ||
        !insideFootprint(i + 1, j + 1, gridN, shape)
      ) continue;

      const layer = layerGrid[j * gridN + i] || 'neutral';
      if (!layerSolids[layer]) layerSolids[layer] = [];
      const arr = layerSolids[layer];

      const tA = posAt(i, j);
      const tB = posAt(i + 1, j);
      const tC = posAt(i, j + 1);
      const tD = posAt(i + 1, j + 1);
      const bA = [tA[0], 0, tA[2]];
      const bB = [tB[0], 0, tB[2]];
      const bC = [tC[0], 0, tC[2]];
      const bD = [tD[0], 0, tD[2]];

      // top (2 trójkąty)
      pushTri(arr, tA, tC, tB);
      pushTri(arr, tB, tC, tD);
      // bottom (2 trójkąty, odwrócone)
      pushTri(arr, bA, bB, bC);
      pushTri(arr, bB, bD, bC);
      // 4 ściany boczne quada (każda 2 trójkąty)
      // krawędź A-B
      pushTri(arr, tA, tB, bA); pushTri(arr, tB, bB, bA);
      // krawędź B-D
      pushTri(arr, tB, tD, bB); pushTri(arr, tD, bD, bB);
      // krawędź D-C
      pushTri(arr, tD, tC, bD); pushTri(arr, tC, bC, bD);
      // krawędź C-A
      pushTri(arr, tC, tA, bC); pushTri(arr, tA, bA, bC);
    }
  }

  // konwersja na Float32Array
  const solids = {};
  for (const [id, arr] of Object.entries(layerSolids)) {
    solids[id] = new Float32Array(arr);
  }

  return {
    previewGeometry,
    layerSolids: solids,
    meta: {
      widthMm,
      depthMm,
      reliefHeightMm: reliefMm(0) !== undefined ? (max - min) * scale * verticalExaggeration : 0,
      baseThicknessMm,
      scale,
      shape,
      gridN,
      posAt,
      reliefMm,
    },
  };
}
