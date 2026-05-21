// Opcjonalny eksport binarnego STL (bez kolorów) — kopia zapasowa dla innych slicerów.
// Scala wszystkie bryły (teren, śnieg, trasa, haczyki) w jeden mesh.

export function exportSTL(positionArrays) {
  let triCount = 0;
  for (const p of positionArrays) triCount += p.length / 9;

  const buffer = new ArrayBuffer(84 + triCount * 50);
  const dv = new DataView(buffer);
  // 80-bajtowy nagłówek pomijamy (zera)
  dv.setUint32(80, triCount, true);

  let offset = 84;
  for (const positions of positionArrays) {
    for (let i = 0; i < positions.length; i += 9) {
      // normalna — zostawiamy (0,0,0), slicer policzy sam
      dv.setFloat32(offset, 0, true);
      dv.setFloat32(offset + 4, 0, true);
      dv.setFloat32(offset + 8, 0, true);
      offset += 12;
      for (let t = 0; t < 9; t++) {
        dv.setFloat32(offset, positions[i + t], true);
        offset += 4;
      }
      dv.setUint16(offset, 0, true);
      offset += 2;
    }
  }
  return new Blob([buffer], { type: 'model/stl' });
}
