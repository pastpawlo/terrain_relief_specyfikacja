// Szablon nawierceń PDF (skala 1:1) dla pleców ramki IKEA 25x25cm.
// Drukowany na A4, przyklejany do pleców ramki, nawiercany przez papier.

import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { FRAME_INNER_CM } from '../../config/constants.js';

const MM_TO_PT = 72 / 25.4; // 1mm w punktach PDF

export async function generateDrillTemplate({ projectName, meta, drillPositionsMm }) {
  const pdf = await PDFDocument.create();
  // A4 = 210x297mm
  const pageW = 210 * MM_TO_PT;
  const pageH = 297 * MM_TO_PT;
  const page = pdf.addPage([pageW, pageH]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);

  const frameMm = FRAME_INNER_CM * 10; // 250mm
  const frameW = frameMm * MM_TO_PT;

  // Wyśrodkuj ramkę poziomo, górny margines na opis.
  const offsetX = (pageW - frameW) / 2;
  const offsetTopMm = 35;
  const offsetY = pageH - offsetTopMm * MM_TO_PT - frameW;

  // Tytuł i instrukcja.
  page.drawText('Szablon nawierceń — Terrain Relief Generator', {
    x: offsetX, y: pageH - 20 * MM_TO_PT, size: 12, font, color: rgb(0.1, 0.1, 0.1),
  });
  page.drawText(`Projekt: ${projectName}  •  Ramka IKEA ${FRAME_INNER_CM}×${FRAME_INNER_CM} cm  •  Skala 1:1`, {
    x: offsetX, y: pageH - 27 * MM_TO_PT, size: 8, font, color: rgb(0.3, 0.3, 0.3),
  });

  // Obrys tylnej ścianki ramki.
  page.drawRectangle({
    x: offsetX, y: offsetY, width: frameW, height: frameW,
    borderColor: rgb(0.2, 0.2, 0.2), borderWidth: 1,
  });

  // Środek ramki w układzie PDF.
  const cxPt = offsetX + frameW / 2;
  const cyPt = offsetY + frameW / 2;

  // Pozycje nawierceń: model wyśrodkowany, X w prawo, Z w dół ekranu -> Y w dół strony.
  for (const d of drillPositionsMm) {
    const px = cxPt + d.xMm * MM_TO_PT;
    const py = cyPt - d.zMm * MM_TO_PT;
    const r = (d.boltDiameterMm / 2) * MM_TO_PT;
    // krzyż celowniczy
    page.drawLine({ start: { x: px - 5, y: py }, end: { x: px + 5, y: py }, thickness: 0.5, color: rgb(0.8, 0, 0) });
    page.drawLine({ start: { x: px, y: py - 5 }, end: { x: px, y: py + 5 }, thickness: 0.5, color: rgb(0.8, 0, 0) });
    page.drawCircle({ x: px, y: py, size: r, borderColor: rgb(0.8, 0, 0), borderWidth: 0.7 });
    page.drawText(`Ø${d.boltDiameterMm}mm`, { x: px + 7, y: py - 3, size: 7, font, color: rgb(0.5, 0, 0) });
  }

  // Marker kalibracji 100mm do weryfikacji skali wydruku.
  const calY = offsetY - 12 * MM_TO_PT;
  page.drawLine({ start: { x: offsetX, y: calY }, end: { x: offsetX + 100 * MM_TO_PT, y: calY }, thickness: 1, color: rgb(0, 0, 0) });
  page.drawText('100 mm — sprawdź skalę po wydruku (druk bez skalowania / 100%)', {
    x: offsetX, y: calY - 12, size: 8, font, color: rgb(0.3, 0.3, 0.3),
  });

  page.drawText('Bolce: standardowe wkręty do drewna / kołki montażowe (IKEA, Clas Ohlson) — kupowane osobno.', {
    x: offsetX, y: 20 * MM_TO_PT, size: 7, font, color: rgb(0.4, 0.4, 0.4),
  });

  const bytes = await pdf.save();
  return new Blob([bytes], { type: 'application/pdf' });
}
