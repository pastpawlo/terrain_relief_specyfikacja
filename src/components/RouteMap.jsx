import { useEffect, useRef } from 'react';
import mapboxgl from 'mapbox-gl';
import { MAPBOX_TOKEN, hasMapbox } from '../lib/util/env.js';

// Mapa do wytyczania trasy: klikanie waypoints + podgląd geometrii trasy.
// onAddWaypoint(lngLat); waypoints i routePoints rysowane na bieżąco.
export default function RouteMap({ bounds, waypoints, routePoints, onAddWaypoint }) {
  const el = useRef(null);
  const mapRef = useRef(null);

  useEffect(() => {
    if (!hasMapbox() || mapRef.current) return;
    mapboxgl.accessToken = MAPBOX_TOKEN;
    const map = new mapboxgl.Map({
      container: el.current,
      style: 'mapbox://styles/mapbox/outdoors-v12',
      bounds: [[bounds.west, bounds.south], [bounds.east, bounds.north]],
      fitBoundsOptions: { padding: 40 },
    });
    mapRef.current = map;
    map.on('load', () => {
      map.addSource('route', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: 'route-line', type: 'line', source: 'route', paint: { 'line-color': '#e23b2e', 'line-width': 4 } });
      map.addSource('wp', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: 'wp-pts', type: 'circle', source: 'wp', paint: { 'circle-radius': 6, 'circle-color': '#fff', 'circle-stroke-color': '#e23b2e', 'circle-stroke-width': 3 } });
      // obrys wybranego obszaru
      map.addSource('area-outline', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[bounds.west, bounds.north], [bounds.east, bounds.north], [bounds.east, bounds.south], [bounds.west, bounds.south], [bounds.west, bounds.north]]] } } });
      map.addLayer({ id: 'area-outline-line', type: 'line', source: 'area-outline', paint: { 'line-color': '#4a90d9', 'line-dasharray': [2, 2], 'line-width': 2 } });
      redraw();
    });
    map.on('click', (e) => onAddWaypoint({ lng: e.lngLat.lng, lat: e.lngLat.lat }));
    return () => { map.remove(); mapRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function redraw() {
    const map = mapRef.current;
    if (!map || !map.getSource || !map.getSource('route')) return;
    map.getSource('route').setData({
      type: 'FeatureCollection',
      features: routePoints?.length ? [{ type: 'Feature', geometry: { type: 'LineString', coordinates: routePoints.map((p) => [p.lng, p.lat]) } }] : [],
    });
    map.getSource('wp').setData({
      type: 'FeatureCollection',
      features: (waypoints || []).map((p) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lng, p.lat] } })),
    });
  }

  useEffect(redraw, [waypoints, routePoints]);

  if (!hasMapbox()) return <div className="center-msg"><p>Mapa trasy wymaga tokena Mapbox.</p></div>;
  return <div ref={el} style={{ position: 'absolute', inset: 0 }} />;
}
