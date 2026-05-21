import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import ThreePreview from './ThreePreview.jsx';
import RouteMap from './RouteMap.jsx';
import { fetchDEM } from '../lib/mapbox/terrain.js';
import { fetchLandCover, heuristicLandCover } from '../lib/landcover/worldcover.js';
import { buildAll, resolveLayerColors } from '../lib/buildAll.js';
import { parseGpx, gpxBounds } from '../lib/gpx/parseGpx.js';
import { routeSnapToTrail, ROUTE_PROFILES } from '../lib/routing/ors.js';
import { MAPBOX_TOKEN, hasMapbox, hasORS } from '../lib/util/env.js';
import { COLOR_LAYERS, VERTICAL_EXAGGERATION, SNOW_THRESHOLD, ROUTE, DEM_GRID } from '../config/constants.js';

const legendOrder = ['forest', 'rock', 'water', 'builtup', 'neutral', 'snow', 'route'];

export default function PreviewStep({ project, update, onNext }) {
  const [viewMode, setViewMode] = useState('route');
  const [bundle, setBundle] = useState(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const [profile, setProfile] = useState(project.route?.profile || 'hiking');
  const demCache = useRef({}); // boundsKey -> { dem, landcover }
  const rebuildTimer = useRef(null);

  const area = project.area;
  const aesthetics = project.aesthetics;
  const route = project.route;
  const layerColors = useMemo(() => resolveLayerColors(aesthetics.colors), [aesthetics.colors]);
  const boundsKey = JSON.stringify(area.bounds);

  const setAesthetics = useCallback((patch) => {
    update((prev) => ({ ...prev, aesthetics: { ...prev.aesthetics, ...patch } }));
  }, [update]);

  // Pobiera DEM + land-cover (z cache).
  async function ensureData() {
    if (demCache.current[boundsKey]) return demCache.current[boundsKey];
    setStatus('Pobieram dane wysokości (Mapbox Terrain-RGB)…');
    const dem = await fetchDEM(area.bounds, MAPBOX_TOKEN, { gridN: DEM_GRID });
    setStatus('Klasyfikuję pokrycie terenu (ESA WorldCover)…');
    let landcover = await fetchLandCover(area.bounds, { gridN: DEM_GRID });
    if (!landcover) landcover = heuristicLandCover(dem);
    const data = { dem, landcover };
    demCache.current[boundsKey] = data;
    return data;
  }

  async function generatePreview() {
    if (!hasMapbox()) { setStatus('Brak tokena Mapbox — nie mogę pobrać DEM.'); return; }
    setLoading(true);
    try {
      const { dem, landcover } = await ensureData();
      setStatus('Generuję geometrię 3D…');
      const b = buildAll({ dem, landcover, project });
      setBundle(b);
      setViewMode('3d');
      setStatus(`Gotowe — ${b.bodyCount} brył (${landcover.source === 'heuristic' ? 'land-cover: heurystyka' : 'ESA WorldCover'}).`);
    } catch (e) {
      setStatus('Błąd: ' + e.message);
    } finally {
      setLoading(false);
    }
  }

  // Przebudowa na żywo przy zmianie estetyki (jeśli DEM już pobrany).
  useEffect(() => {
    if (viewMode !== '3d' || !demCache.current[boundsKey]) return;
    clearTimeout(rebuildTimer.current);
    rebuildTimer.current = setTimeout(() => {
      const { dem, landcover } = demCache.current[boundsKey];
      setBundle(buildAll({ dem, landcover, project }));
    }, 250);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aesthetics, route, boundsKey, viewMode]);

  // --- Trasa: waypoints + ORS ---
  async function addWaypoint(lngLat) {
    const waypoints = [...(route?.waypoints || []), lngLat];
    update((prev) => ({ ...prev, route: { ...(prev.route || {}), waypoints, profile } }));
    if (waypoints.length >= 2 && hasORS()) {
      setStatus('Wyznaczam trasę (snap-to-trail)…');
      const r = await routeSnapToTrail(waypoints, profile, import.meta.env.VITE_ORS_API_KEY);
      update((prev) => ({ ...prev, route: { ...prev.route, waypoints, points: r.points, profile, source: 'ors', fallback: r.fallback } }));
      setStatus(r.fallback ? r.message : `Trasa: ${r.points.length} punktów po szlakach.`);
    } else if (waypoints.length >= 2) {
      // brak ORS — linie proste
      update((prev) => ({ ...prev, route: { ...prev.route, waypoints, points: waypoints, profile, source: 'straight', fallback: true } }));
      setStatus('Brak klucza ORS — trasa jako linie proste.');
    }
  }

  function clearRoute() {
    update((prev) => ({ ...prev, route: null }));
    setStatus('Trasa wyczyszczona.');
  }

  async function importGpx(file) {
    try {
      const text = await file.text();
      const parsed = parseGpx(text);
      const b = gpxBounds(parsed.points);
      update((prev) => ({ ...prev, route: { points: parsed.points, source: 'gpx', waypoints: [], fallback: false } }));
      setStatus(`GPX: ${parsed.rawCount} → ${parsed.simplifiedCount} pkt (Douglas-Peucker), ${(parsed.lengthMeters / 1000).toFixed(1)} km.`);
      // dopasuj widok do trasy jeśli w trybie mapy
    } catch (e) {
      setStatus('Błąd GPX: ' + e.message);
    }
  }

  function onDrop(e) {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (f && f.name.toLowerCase().endsWith('.gpx')) importGpx(f);
  }

  function setColor(layerId, hex) {
    setAesthetics({ colors: { ...aesthetics.colors, [layerId]: hex } });
  }

  return (
    <>
      <div className="main-view" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
        {viewMode === '3d' ? (
          bundle ? <ThreePreview bundle={bundle} layerColors={layerColors} /> : <div className="center-msg">Brak podglądu.</div>
        ) : (
          <RouteMap bounds={area.bounds} waypoints={route?.waypoints} routePoints={route?.points} onAddWaypoint={addWaypoint} />
        )}
        {loading && <div className="center-msg"><div className="spinner" /><div>{status}</div></div>}
      </div>

      <div className="side-panel">
        <div className="seg field">
          <button className={viewMode === 'route' ? 'active' : ''} onClick={() => setViewMode('route')}>Mapa trasy</button>
          <button className={viewMode === '3d' ? 'active' : ''} onClick={() => setViewMode('3d')} disabled={!bundle}>Podgląd 3D</button>
        </div>

        <button className="primary" style={{ width: '100%', marginBottom: 16 }} onClick={generatePreview} disabled={loading}>
          {loading ? 'Generuję…' : 'Generuj podgląd 3D'}
        </button>
        {status && <div className="hint" style={{ marginBottom: 16 }}>{status}</div>}

        <h3>Trasa</h3>
        <div className="field">
          <label>Profil ruchu</label>
          <div className="seg">
            {ROUTE_PROFILES.map((p) => (
              <button key={p.id} className={profile === p.id ? 'active' : ''} onClick={() => setProfile(p.id)}>{p.label}</button>
            ))}
          </div>
          <div className="hint">W trybie „Mapa trasy" klikaj punkty kontrolne — trasa przyciągnie się do szlaków OSM (ORS). Albo upuść plik .gpx na widok.</div>
          <div className="row" style={{ marginTop: 8 }}>
            <label className="primary" style={{ display: 'inline-block', padding: '8px 14px', borderRadius: 6, background: 'var(--panel-2)', border: '1px solid var(--border)' }}>
              Wczytaj GPX
              <input type="file" accept=".gpx" style={{ display: 'none' }} onChange={(e) => e.target.files[0] && importGpx(e.target.files[0])} />
            </label>
            <button onClick={clearRoute} disabled={!route}>Wyczyść</button>
          </div>
          {route?.points?.length > 0 && <div className="hint">Punktów trasy: {route.points.length}{route.fallback ? ' · linie proste (fallback)' : ''}</div>}
        </div>

        <h3>Estetyka</h3>
        <div className="field">
          <label>Spłaszczenie (vertical exaggeration): <span className="val">{aesthetics.verticalExaggeration.toFixed(1)}×</span></label>
          <input type="range" min={VERTICAL_EXAGGERATION.min} max={VERTICAL_EXAGGERATION.max} step={VERTICAL_EXAGGERATION.step}
            value={aesthetics.verticalExaggeration} onChange={(e) => setAesthetics({ verticalExaggeration: parseFloat(e.target.value) })} />
        </div>
        <div className="field">
          <label className="checkbox-row"><input type="checkbox" checked={aesthetics.snowEnabled} onChange={(e) => setAesthetics({ snowEnabled: e.target.checked })} /> Śnieg (overlay)</label>
          {aesthetics.snowEnabled && (
            <>
              <label style={{ marginTop: 8 }}>Próg śniegu: <span className="val">{aesthetics.snowThresholdM} m</span></label>
              <input type="range" min={SNOW_THRESHOLD.min} max={SNOW_THRESHOLD.max} step={SNOW_THRESHOLD.step}
                value={aesthetics.snowThresholdM} onChange={(e) => setAesthetics({ snowThresholdM: parseInt(e.target.value) })} />
            </>
          )}
        </div>
        <div className="field">
          <label>Szerokość trasy: <span className="val">{aesthetics.routeWidthMm.toFixed(1)} mm</span></label>
          <input type="range" min={ROUTE.widthRangeMm[0]} max={ROUTE.widthRangeMm[1]} step={0.1}
            value={aesthetics.routeWidthMm} onChange={(e) => setAesthetics({ routeWidthMm: parseFloat(e.target.value) })} />
        </div>
        <div className="field">
          <label>Wyniesienie trasy: <span className="val">{aesthetics.routeRaiseMm.toFixed(1)} mm</span></label>
          <input type="range" min={ROUTE.raiseRangeMm[0]} max={ROUTE.raiseRangeMm[1]} step={0.1}
            value={aesthetics.routeRaiseMm} onChange={(e) => setAesthetics({ routeRaiseMm: parseFloat(e.target.value) })} />
        </div>

        <h3>Kolory warstw</h3>
        <div className="field">
          {legendOrder.map((id) => {
            const layer = COLOR_LAYERS[id];
            return (
              <div className="legend-row" key={id}>
                <input type="color" className="swatch" value={layerColors[id]} onChange={(e) => setColor(id, e.target.value)} />
                <div className="lbl">{layer.label}<div className="fil">{layer.filament} · slot AMS {layer.amsSlot}</div></div>
              </div>
            );
          })}
        </div>

        <button className="primary" style={{ width: '100%' }} onClick={onNext}>Dalej → konfigurator druku</button>
      </div>
    </>
  );
}
