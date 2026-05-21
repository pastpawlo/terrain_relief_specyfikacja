import { useState } from 'react';
import { fetchDEM } from '../lib/mapbox/terrain.js';
import { fetchLandCover, heuristicLandCover } from '../lib/landcover/worldcover.js';
import { buildAll } from '../lib/buildAll.js';
import { export3MF } from '../lib/export/threeMF.js';
import { exportSTL } from '../lib/export/stl.js';
import { generateDrillTemplate } from '../lib/export/pdfTemplate.js';
import { MAPBOX_TOKEN, hasMapbox } from '../lib/util/env.js';
import { DEM_GRID } from '../config/constants.js';

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const FLOW = [
  'Otwórz .3MF w Bambu Studio',
  'Załaduj 5–6 filamentów do AMS zgodnie z legendą kolorów',
  'Wydrukuj — plik nie wymaga dodatkowej konfiguracji',
  'Wydrukuj szablon PDF na drukarce A4 (skala 100%)',
  'Przyklej szablon do pleców ramki IKEA, nawierć, wkręć bolce',
  'Nałóż wydrukowaną mapę na bolce — pamiątka gotowa',
];

export default function ExportStep({ project }) {
  const [includeStl, setIncludeStl] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [toast, setToast] = useState('');

  const safeName = (project.name || 'terrain-relief').replace(/[^\w\-]+/g, '_');

  async function doExport() {
    if (!hasMapbox()) { setStatus('Brak tokena Mapbox — nie mogę pobrać DEM do eksportu.'); return; }
    setBusy(true);
    try {
      setStatus('Pobieram dane i buduję geometrię…');
      const dem = await fetchDEM(project.area.bounds, MAPBOX_TOKEN, { gridN: DEM_GRID });
      let landcover = await fetchLandCover(project.area.bounds, { gridN: DEM_GRID });
      if (!landcover) landcover = heuristicLandCover(dem);
      const bundle = buildAll({ dem, landcover, project });

      setStatus('Serializuję .3MF…');
      const blob3mf = export3MF({ objects: bundle.exportObjects, printConfig: bundle.printConfig, projectName: project.name });
      download(blob3mf, `${safeName}.3mf`);

      setStatus('Generuję szablon PDF…');
      const pdf = await generateDrillTemplate({ projectName: project.name, meta: bundle.meta, drillPositionsMm: bundle.drillPositionsMm });
      download(pdf, `${safeName}_szablon_nawiercen.pdf`);

      if (includeStl) {
        const arrays = bundle.exportObjects.map((o) => o.positions);
        if (bundle.hookGeo) arrays.push(bundle.hookGeo.positions);
        download(exportSTL(arrays), `${safeName}.stl`);
      }

      setStatus(`Gotowe — ${bundle.bodyCount} brył w .3MF.`);
      setToast('Pliki pobrane!');
      setTimeout(() => setToast(''), 3000);
    } catch (e) {
      setStatus('Błąd eksportu: ' + e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="main-view" style={{ overflowY: 'auto', padding: 32 }}>
        <h2 style={{ marginTop: 0 }}>Eksport</h2>
        <p style={{ color: 'var(--muted)', maxWidth: 620 }}>
          Generujemy dwa pliki: <code>.3MF</code> (geometria + przypisania kolorów do slotów AMS + ustawienia druku)
          oraz <code>PDF</code> (szablon nawierceń ramki, skala 1:1). Opcjonalnie <code>.STL</code> bez kolorów.
        </p>

        <h3>Główny przepływ — od pliku do pamiątki</h3>
        <ol className="flow-list" style={{ maxWidth: 620 }}>
          {FLOW.map((f, i) => <li key={i}>{String(i + 1).padStart(2, '0')} · {f}</li>)}
        </ol>
      </div>

      <div className="side-panel">
        <h3>Pobierz pliki</h3>
        <div className="field">
          <label className="checkbox-row">
            <input type="checkbox" checked={includeStl} onChange={(e) => setIncludeStl(e.target.checked)} /> Dołącz .STL (bez kolorów)
          </label>
        </div>
        <button className="primary" style={{ width: '100%' }} onClick={doExport} disabled={busy}>
          {busy ? 'Eksportuję…' : 'Eksportuj .3MF + PDF'}
        </button>
        {status && <div className="hint" style={{ marginTop: 12 }}>{status}</div>}

        <div style={{ marginTop: 24, fontSize: 12, color: 'var(--muted)', lineHeight: 1.6 }}>
          Plik <code>.3MF</code> celuje w Bambu Studio (X2D). Strukturę OPC/3MF zweryfikuj otwierając plik —
          szczegóły w README.
        </div>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
