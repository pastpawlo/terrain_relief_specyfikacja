import { useEffect, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import { MAPBOX_TOKEN, hasMapbox } from '../lib/util/env.js';
import { SIZE_PRESETS, SHAPES, DEM_GRID } from '../config/constants.js';
import { bboxSizeKm, haversineMeters } from '../lib/geo/mercator.js';

mapboxgl.accessToken = MAPBOX_TOKEN;

function circlePolygon(bounds, steps = 64) {
  const cx = (bounds.west + bounds.east) / 2;
  const cy = (bounds.south + bounds.north) / 2;
  const rx = (bounds.east - bounds.west) / 2;
  const ry = (bounds.north - bounds.south) / 2;
  const coords = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    coords.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return coords;
}

function bboxPolygon(b) {
  return [[b.west, b.north], [b.east, b.north], [b.east, b.south], [b.west, b.south], [b.west, b.north]];
}

export default function MapStep({ project, update, onNext }) {
  const mapEl = useRef(null);
  const mapRef = useRef(null);
  const [shape, setShape] = useState(project.area?.shape || 'square');
  const [sizePreset, setSizePreset] = useState(project.area?.sizePreset || 'L');
  const [bounds, setBounds] = useState(project.area?.bounds || null);
  const [drawing, setDrawing] = useState(false);
  const [search, setSearch] = useState('');
  const [elev, setElev] = useState(null);
  const [mouse, setMouse] = useState({ x: 0, y: 0 });
  const drawState = useRef({ active: false, start: null });
  const shapeRef = useRef(shape);
  shapeRef.current = shape;

  // init map
  useEffect(() => {
    if (!hasMapbox() || mapRef.current) return;
    const map = new mapboxgl.Map({
      container: mapEl.current,
      style: 'mapbox://styles/mapbox/outdoors-v12',
      center: project.area?.center || [19.5, 49.2],
      zoom: project.area?.center ? 11 : 6,
    });
    mapRef.current = map;

    map.on('load', () => {
      map.addSource('mapbox-dem', { type: 'raster-dem', url: 'mapbox://mapbox.terrain-rgb', tileSize: 512 });
      map.setTerrain({ source: 'mapbox-dem', exaggeration: 1 });
      map.addSource('area', { type: 'geojson', data: emptyFC() });
      map.addLayer({ id: 'area-fill', type: 'fill', source: 'area', paint: { 'fill-color': '#e23b2e', 'fill-opacity': 0.25 } });
      map.addLayer({ id: 'area-line', type: 'line', source: 'area', paint: { 'line-color': '#e23b2e', 'line-width': 2 } });
      if (project.area?.bounds) drawArea(project.area.bounds, project.area.shape);
    });

    map.on('mousemove', (e) => {
      setMouse({ x: e.point.x, y: e.point.y });
      const el = map.queryTerrainElevation(e.lngLat, { exaggerated: false });
      setElev(el != null ? Math.round(el) : null);
    });

    // rysowanie obszaru
    map.on('mousedown', (e) => {
      if (!drawState.current.armed) return;
      e.preventDefault();
      drawState.current.active = true;
      drawState.current.start = e.lngLat;
      map.dragPan.disable();
    });
    map.on('mousemove', (e) => {
      if (!drawState.current.active) return;
      const b = computeBounds(drawState.current.start, e.lngLat, shapeRef.current);
      drawArea(b, shapeRef.current);
      setBounds(b);
    });
    map.on('mouseup', () => {
      if (!drawState.current.active) return;
      drawState.current.active = false;
      drawState.current.armed = false;
      setDrawing(false);
      map.dragPan.enable();
    });

    return () => { map.remove(); mapRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function emptyFC() { return { type: 'FeatureCollection', features: [] }; }

  function computeBounds(start, end, shp) {
    const west = Math.min(start.lng, end.lng);
    const east = Math.max(start.lng, end.lng);
    const north = Math.max(start.lat, end.lat);
    const midLat = (start.lat + end.lat) / 2;
    const widthM = haversineMeters({ lat: midLat, lng: west }, { lat: midLat, lng: east });
    const aspect = SHAPES[shp].aspect;
    const heightM = widthM / aspect;
    const dLat = heightM / 111320;
    return { west, east, north, south: north - dLat };
  }

  function drawArea(b, shp) {
    const map = mapRef.current;
    if (!map || !map.getSource('area')) return;
    const ring = shp === 'circle' ? circlePolygon(b) : bboxPolygon(b);
    map.getSource('area').setData({
      type: 'FeatureCollection',
      features: [{ type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] } }],
    });
  }

  function armDraw() {
    drawState.current.armed = true;
    setDrawing(true);
  }

  async function doSearch(e) {
    e.preventDefault();
    if (!search || !hasMapbox()) return;
    const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(search)}.json?access_token=${MAPBOX_TOKEN}&limit=1`;
    const res = await fetch(url);
    const json = await res.json();
    const f = json.features?.[0];
    if (f) mapRef.current?.flyTo({ center: f.center, zoom: 11 });
  }

  function confirmArea() {
    if (!bounds) return;
    const center = [(bounds.west + bounds.east) / 2, (bounds.south + bounds.north) / 2];
    update({ area: { bounds, shape, sizePreset, center } });
    onNext();
  }

  const dims = bounds ? bboxSizeKm(bounds) : null;
  const preset = SIZE_PRESETS[sizePreset];

  return (
    <>
      <div className="main-view">
        {!hasMapbox() ? (
          <div className="center-msg">
            <p>Mapa wymaga tokena Mapbox.<br />Uzupełnij <code>VITE_MAPBOX_TOKEN</code> w <code>.env</code>.</p>
          </div>
        ) : (
          <>
            <div id="map" ref={mapEl} />
            {elev != null && (
              <div className="elev-tooltip" style={{ left: mouse.x + 14, top: mouse.y + 14 }}>{elev} m n.p.m.</div>
            )}
            <div className="map-overlay">
              <form onSubmit={doSearch} className="row">
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Szukaj lokalizacji…" style={{ flex: 1 }} />
                <button type="submit">Szukaj</button>
              </form>
              {dims && (
                <div className="dims">
                  Obszar: {dims.widthKm.toFixed(1)} × {dims.heightKm.toFixed(1)} km<br />
                  Druk: {preset.sizeCm} × {(preset.sizeCm / SHAPES[shape].aspect).toFixed(0)} cm
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <div className="side-panel">
        <h3>Kształt obszaru</h3>
        <div className="seg field">
          {Object.entries(SHAPES).map(([id, s]) => (
            <button key={id} className={shape === id ? 'active' : ''} onClick={() => { setShape(id); if (bounds) drawArea(computeBoundsKeep(bounds, id), id); }}>
              {s.label}
            </button>
          ))}
        </div>

        <h3>Rozmiar druku</h3>
        <div className="field">
          {Object.entries(SIZE_PRESETS).map(([id, p]) => (
            <label key={id} className="checkbox-row" style={{ marginBottom: 6 }}>
              <input type="radio" name="size" checked={sizePreset === id} onChange={() => setSizePreset(id)} />
              <span><b>{p.label}</b> · {p.sizeCm}×{p.sizeCm} cm · {p.printTime} · {p.filament}</span>
            </label>
          ))}
        </div>

        <div className="field">
          <button className={drawing ? 'primary' : ''} onClick={armDraw} disabled={!hasMapbox()}>
            {drawing ? 'Rysuj na mapie (przeciągnij)…' : 'Zaznacz obszar'}
          </button>
          <div className="hint">Kliknij i przeciągnij po mapie. Proporcje dopasują się do wybranego kształtu. Najedź kursorem, by zobaczyć wysokość n.p.m.</div>
        </div>

        <button className="primary" disabled={!bounds} onClick={confirmArea} style={{ width: '100%' }}>
          Dalej → podgląd 3D
        </button>
      </div>
    </>
  );

  function computeBoundsKeep(b, shp) {
    // przelicz proporcje przy zmianie kształtu, zachowując NW i szerokość
    const midLat = (b.north + b.south) / 2;
    const widthM = haversineMeters({ lat: midLat, lng: b.west }, { lat: midLat, lng: b.east });
    const heightM = widthM / SHAPES[shp].aspect;
    const dLat = heightM / 111320;
    const nb = { ...b, south: b.north - dLat };
    setBounds(nb);
    return nb;
  }
}
