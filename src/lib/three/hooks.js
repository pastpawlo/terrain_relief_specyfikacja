// Parametryczne haczyki montażowe drukowane integralnie z tyłem mapy.
// Kształt leżącej litery L z otwartym końcem do góry — drukuje się bez supportów
// w wymuszonej orientacji poziomej. Bolec (wkręt w plecy ramki) wsuwa się w haczyk.
//
// Geometria uproszczona do bryły L: pionowy słupek + poprzeczny zaczep tworzący
// gniazdo o średnicy bolca + tolerancja.

import * as THREE from 'three';

function boxTris(cx, cy, cz, sx, sy, sz, out) {
  const x0 = cx - sx / 2, x1 = cx + sx / 2;
  const y0 = cy - sy / 2, y1 = cy + sy / 2;
  const z0 = cz - sz / 2, z1 = cz + sz / 2;
  const v = [
    [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
    [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
  ];
  const faces = [
    [0, 2, 1], [0, 3, 2], // -z
    [4, 5, 6], [4, 6, 7], // +z
    [0, 1, 5], [0, 5, 4], // -y
    [3, 7, 6], [3, 6, 2], // +y
    [0, 4, 7], [0, 7, 3], // -x
    [1, 2, 6], [1, 6, 5], // +x
  ];
  for (const [a, b, c] of faces) out.push(...v[a], ...v[b], ...v[c]);
}

// Zwraca { geometry, positions, drillPositionsMm } — pozycje gniazd do szablonu PDF.
export function buildHooks({ meta, boltDiameterMm, toleranceMm, count = 4, hookLengthMm }) {
  const { widthMm, depthMm } = meta;
  const socket = boltDiameterMm + toleranceMm; // wewnętrzny prześwit
  const wall = 2.0;
  const postW = socket + 2 * wall;
  const length = hookLengthMm || Math.max(8, boltDiameterMm + 5); // min 5mm wystającej części

  // Rozmieszczenie w narożnikach (margines 12mm od krawędzi).
  const margin = 12;
  const hx = widthMm / 2 - margin;
  const hz = depthMm / 2 - margin;
  const corners = [
    [-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz],
  ].slice(0, count);

  const out = [];
  const drill = [];
  for (const [cx, cz] of corners) {
    // Słupek pionowy schodzący poniżej bazy (Y=0) — to "plecy" mapy.
    const postH = length;
    boxTris(cx, -postH / 2, cz, postW, postH, postW, out);
    // Poprzeczny zaczep (ramię L) — przesunięty, tworzy gniazdo na bolec.
    boxTris(cx, -postH + wall / 2, cz + socket / 2 + wall / 2, postW, wall, socket + wall, out);

    drill.push({ xMm: cx, zMm: cz, boltDiameterMm, socketMm: socket });
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  geometry.computeVertexNormals();
  return { geometry, positions: new Float32Array(out), drillPositionsMm: drill };
}
