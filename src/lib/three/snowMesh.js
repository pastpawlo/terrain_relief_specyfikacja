// Śnieg jako overlay — osobny mesh nakładany na wierzch reliefu jak kołdra.
// Pojawia się tam, gdzie elewacja >= próg. Grubość ~1.5mm w skali druku.
// Drukowany osobno (biały PLA) na wierzchu — upraszcza wielokolorowy druk skał.

import * as THREE from 'three';

export function buildSnow({ dem, meta, sizeMm, aspect = 1, shape = 'square', verticalExaggeration, baseThicknessMm, thresholdM, thicknessMm }) {
  const { grid, gridN, min, scale } = meta;
  const widthMm = sizeMm;
  const depthMm = sizeMm / aspect;
  const reliefMm = (idx) => (grid[idx] - min) * scale * verticalExaggeration;

  const inside = (i, j) => {
    if (shape === 'circle') {
      const cx = (gridN - 1) / 2;
      const u = (i - cx) / cx, v = (j - cx) / cx;
      return u * u + v * v <= 1.0;
    }
    return true;
  };

  const posTop = (i, j) => {
    const x = (i / (gridN - 1) - 0.5) * widthMm;
    const z = (j / (gridN - 1) - 0.5) * depthMm;
    const y = baseThicknessMm + reliefMm(j * gridN + i) + thicknessMm;
    return [x, y, z];
  };
  const posBottom = (i, j) => {
    const x = (i / (gridN - 1) - 0.5) * widthMm;
    const z = (j / (gridN - 1) - 0.5) * depthMm;
    const y = baseThicknessMm + reliefMm(j * gridN + i);
    return [x, y, z];
  };

  const snowy = (i, j) => inside(i, j) && grid[j * gridN + i] >= thresholdM;

  const positions = [];
  const pushTri = (a, b, c) => positions.push(...a, ...b, ...c);

  for (let j = 0; j < gridN - 1; j++) {
    for (let i = 0; i < gridN - 1; i++) {
      if (!(snowy(i, j) && snowy(i + 1, j) && snowy(i, j + 1) && snowy(i + 1, j + 1))) continue;
      const tA = posTop(i, j), tB = posTop(i + 1, j), tC = posTop(i, j + 1), tD = posTop(i + 1, j + 1);
      const bA = posBottom(i, j), bB = posBottom(i + 1, j), bC = posBottom(i, j + 1), bD = posBottom(i + 1, j + 1);
      // górna powierzchnia śniegu
      pushTri(tA, tC, tB); pushTri(tB, tC, tD);
      // dolna (przylega do terenu, odwrócona)
      pushTri(bA, bB, bC); pushTri(bB, bD, bC);
    }
  }

  if (positions.length === 0) return null;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return { geometry, positions: new Float32Array(positions) };
}
