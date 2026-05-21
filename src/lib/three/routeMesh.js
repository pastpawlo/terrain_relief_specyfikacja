// Geometria 3D trasy wzdłuż polilinii.
//
// Trasa to realna bryła: zagłębiona 2 warstwy druku (embed) w teren i wyniesiona
// `raiseMm` ponad teren, o szerokości `widthMm`. Drukowana w PETG Translucent jako
// osobny obiekt .3MF (ostatni w sekwencji warstw).

import * as THREE from 'three';

// Mapowanie lng/lat -> model X/Z, oraz wysokość terenu -> Y.
export function makeModelMapper({ bounds, dem, meta }) {
  const { widthMm, depthMm, baseThicknessMm, scale } = meta;
  const veScaled = (elev) => (elev - dem.min) * scale; // bez VE — VE dodamy z meta
  return {
    toXZ(lng, lat) {
      const x = ((lng - bounds.west) / (bounds.east - bounds.west) - 0.5) * widthMm;
      const z = ((bounds.north - lat) / (bounds.north - bounds.south) - 0.5) * depthMm;
      return [x, z];
    },
    terrainTopY(lng, lat, verticalExaggeration) {
      const elev = dem.elevAtLngLat(lng, lat);
      return baseThicknessMm + veScaled(elev) * verticalExaggeration;
    },
  };
}

// points: [{lng,lat}], embedMm (zagłębienie), raiseMm (wyniesienie), widthMm.
// Zwraca { geometry } — pas o prostokątnym przekroju wzdłuż trasy.
export function buildRoute({ points, bounds, dem, meta, verticalExaggeration, widthMm, embedMm, raiseMm }) {
  const mapper = makeModelMapper({ bounds, dem, meta });
  const half = widthMm / 2;

  // Punkty w 2D (X,Z) + wysokość bazowa terenu wzdłuż trasy.
  const pts = points.map((p) => {
    const [x, z] = mapper.toXZ(p.lng, p.lat);
    const topY = mapper.terrainTopY(p.lng, p.lat, verticalExaggeration);
    return { x, z, topY };
  });

  const positions = [];
  const pushTri = (a, b, c) => positions.push(...a, ...b, ...c);

  // Dla każdego segmentu budujemy prostopadłościan o szerokości widthMm.
  for (let s = 0; s < pts.length - 1; s++) {
    const p0 = pts[s];
    const p1 = pts[s + 1];
    const dx = p1.x - p0.x;
    const dz = p1.z - p0.z;
    const len = Math.hypot(dx, dz) || 1e-6;
    // wektor normalny w płaszczyźnie XZ
    const nx = -dz / len;
    const nz = dx / len;

    // 4 narożniki górnej i dolnej powierzchni (lewo/prawo, start/koniec)
    const yTop0 = p0.topY + raiseMm;
    const yBot0 = p0.topY - embedMm;
    const yTop1 = p1.topY + raiseMm;
    const yBot1 = p1.topY - embedMm;

    const L0t = [p0.x + nx * half, yTop0, p0.z + nz * half];
    const R0t = [p0.x - nx * half, yTop0, p0.z - nz * half];
    const L1t = [p1.x + nx * half, yTop1, p1.z + nz * half];
    const R1t = [p1.x - nx * half, yTop1, p1.z - nz * half];
    const L0b = [p0.x + nx * half, yBot0, p0.z + nz * half];
    const R0b = [p0.x - nx * half, yBot0, p0.z - nz * half];
    const L1b = [p1.x + nx * half, yBot1, p1.z + nz * half];
    const R1b = [p1.x - nx * half, yBot1, p1.z - nz * half];

    // góra
    pushTri(L0t, L1t, R0t); pushTri(R0t, L1t, R1t);
    // dół
    pushTri(L0b, R0b, L1b); pushTri(R0b, R1b, L1b);
    // bok lewy
    pushTri(L0t, L0b, L1t); pushTri(L0b, L1b, L1t);
    // bok prawy
    pushTri(R0t, R1t, R0b); pushTri(R0b, R1t, R1b);
    // czoło start
    pushTri(L0t, R0t, L0b); pushTri(R0t, R0b, L0b);
    // czoło koniec
    pushTri(L1t, L1b, R1t); pushTri(R1t, L1b, R1b);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return { geometry, positions: new Float32Array(positions) };
}
