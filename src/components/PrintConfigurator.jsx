import { useCallback } from 'react';
import { PRINT_QUALITY, INFILL_OPTIONS, BRIM_OPTIONS, CHAMBER_TEMP } from '../config/constants.js';

export default function PrintConfigurator({ project, update, onNext }) {
  const print = project.print;
  const hasRoute = project.route?.points?.length >= 2;

  const setPrint = useCallback((patch) => {
    update((prev) => ({ ...prev, print: { ...prev.print, ...patch } }));
  }, [update]);

  return (
    <>
      <div className="main-view" style={{ overflowY: 'auto', padding: 32 }}>
        <h2 style={{ marginTop: 0 }}>Konfigurator druku</h2>
        <p style={{ color: 'var(--muted)', maxWidth: 620 }}>
          Tylko parametry, które realnie wpływają na ten typ wydruku. Każda opcja opisuje swoją konsekwencję —
          nie musisz znać teorii druku 3D ani slicera.
        </p>

        <div style={{ maxWidth: 620 }}>
          <div className="config-param">
            <h4>Jakość wydruku (wysokość warstwy)</h4>
            <div className="seg">
              {Object.entries(PRINT_QUALITY).map(([id, q]) => (
                <button key={id} className={print.quality === id ? 'active' : ''} onClick={() => setPrint({ quality: id })}>
                  {q.label} ({q.layerHeight}mm)
                </button>
              ))}
            </div>
            <div className="note">{PRINT_QUALITY[print.quality].note}</div>
          </div>

          <div className="config-param">
            <h4>Orientacja druku</h4>
            <div className="forced">Pozioma — wymuszona przez aplikację. Druk pionowy oznaczałby supporty na wszystkich zboczach i chaos kolorów AMS.</div>
          </div>

          <div className="config-param">
            <h4>Wypełnienie (infill) · wzór gyroid</h4>
            <div className="seg">
              {INFILL_OPTIONS.map((o) => (
                <button key={o.value} className={print.infill === o.value ? 'active' : ''} onClick={() => setPrint({ infill: o.value })}>{o.label}</button>
              ))}
            </div>
            <div className="note">{INFILL_OPTIONS.find((o) => o.value === print.infill)?.note}</div>
          </div>

          <div className="config-param">
            <h4>Pierścień adhezji (brim)</h4>
            <div className="seg">
              {BRIM_OPTIONS.map((o) => (
                <button key={o.value} className={print.brim === o.value ? 'active' : ''} onClick={() => setPrint({ brim: o.value })}>{o.label}</button>
              ))}
            </div>
            <div className="note">{BRIM_OPTIONS.find((o) => o.value === print.brim)?.note}</div>
          </div>

          <div className="config-param">
            <h4>Dodatkowa dysza supportów</h4>
            <label className="checkbox-row">
              <input type="checkbox" checked={print.support} onChange={(e) => setPrint({ support: e.target.checked })} />
              Włącz supporty (domyślnie wyłączone)
            </label>
            <div className="note">Relief poziomy zwykle nie ma overhangów &gt; kąt drukowalny. Włącz tylko dla bardzo stromych klifów.</div>
          </div>

          <div className="config-param">
            <h4>Temperatura komory</h4>
            <div className="note" style={{ minHeight: 0 }}>
              Ustawiana automatycznie: PLA {CHAMBER_TEMP.pla}°C{hasRoute ? `, PETG (trasa) ${CHAMBER_TEMP.petg}°C` : ''}.
            </div>
          </div>
        </div>
      </div>

      <div className="side-panel">
        <h3>Podsumowanie</h3>
        <div className="export-summary">
          Jakość: <b>{PRINT_QUALITY[print.quality].label}</b> ({PRINT_QUALITY[print.quality].layerHeight}mm)<br />
          Orientacja: <b>pozioma</b><br />
          Infill: <b>{print.infill}%</b> gyroid<br />
          Brim: <b>{BRIM_OPTIONS.find((o) => o.value === print.brim)?.label}</b><br />
          Supporty: <b>{print.support ? 'tak' : 'nie'}</b><br />
          Komora: <b>{hasRoute ? CHAMBER_TEMP.petg : CHAMBER_TEMP.pla}°C</b>
        </div>
        <button className="primary" style={{ width: '100%', marginTop: 20 }} onClick={onNext}>Dalej → eksport</button>
      </div>
    </>
  );
}
