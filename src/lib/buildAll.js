// Orkiestracja budowy całego modelu z aktualnego stanu projektu + DEM + land-cover.
// Zwraca geometrie do podglądu Three.js oraz dane do eksportu .3MF/STL/PDF.

import { buildTerrain } from './three/terrainMesh.js';
import { buildSnow } from './three/snowMesh.js';
import { buildRoute } from './three/routeMesh.js';
import { buildHooks } from './three/hooks.js';
import { COLOR_LAYERS, SIZE_PRESETS, SHAPES, ROUTE, PRINT_QUALITY, SNOW_LAYER_THICKNESS_MM, CHAMBER_TEMP } from '../config/constants.js';
import { bboxSizeKm } from './geo/mercator.js';

export function resolveLayerColors(overrides = {}) {
  const colors = {};
  for (const [id, layer] of Object.entries(COLOR_LAYERS)) {
    colors[id] = overrides[id] || layer.defaultColor;
  }
  return colors;
}

export function buildAll({ dem, landcover, project }) {
  const { area, route, aesthetics, print, hooks } = project;
  const preset = SIZE_PRESETS[area.sizePreset] || SIZE_PRESETS.L;
  const shapeDef = SHAPES[area.shape] || SHAPES.square;
  const sizeMm = preset.sizeCm * 10;
  const baseThicknessMm = preset.baseThicknessMm;
  const { widthKm } = bboxSizeKm(area.bounds);
  const horizontalRealMeters = widthKm * 1000;
  const ve = aesthetics.verticalExaggeration;
  const layerColors = resolveLayerColors(aesthetics.colors);

  // pełny dem z meta polami potrzebnymi do snow/route
  const demFull = { ...dem };

  const terrain = buildTerrain({
    dem: demFull,
    layerGrid: landcover.layerGrid,
    sizeMm,
    aspect: shapeDef.aspect,
    shape: area.shape,
    verticalExaggeration: ve,
    baseThicknessMm,
    horizontalRealMeters,
    layerColors,
  });
  // wzbogacamy meta o pola DEM dla mapperów
  const meta = { ...terrain.meta, min: dem.min, max: dem.max, grid: dem.grid };

  let snow = null;
  if (aesthetics.snowEnabled) {
    snow = buildSnow({
      dem: demFull,
      meta,
      sizeMm,
      aspect: shapeDef.aspect,
      shape: area.shape,
      verticalExaggeration: ve,
      baseThicknessMm,
      thresholdM: aesthetics.snowThresholdM,
      thicknessMm: SNOW_LAYER_THICKNESS_MM,
    });
  }

  let routeGeo = null;
  if (route?.points?.length >= 2) {
    const embedMm = ROUTE.embedLayers * PRINT_QUALITY[print.quality].layerHeight;
    routeGeo = buildRoute({
      points: route.points,
      bounds: area.bounds,
      dem: demFull,
      meta,
      verticalExaggeration: ve,
      widthMm: aesthetics.routeWidthMm,
      embedMm,
      raiseMm: aesthetics.routeRaiseMm,
    });
  }

  const hookGeo = buildHooks({
    meta,
    boltDiameterMm: hooks.boltDiameterMm,
    toleranceMm: hooks.toleranceMm,
    count: hooks.count,
  });

  // --- Lista obiektów do eksportu .3MF ---
  const exportObjects = [];
  for (const [layerId, positions] of Object.entries(terrain.layerSolids)) {
    const layer = COLOR_LAYERS[layerId] || COLOR_LAYERS.neutral;
    exportObjects.push({
      id: layerId,
      name: layer.label,
      layerId,
      positions,
      color: layerColors[layerId] || layer.defaultColor,
      amsSlot: layer.amsSlot,
      filamentType: 'PLA',
    });
  }
  // haczyki dołączamy do bryły neutralnej (ten sam materiał bazowy)
  const neutralObj = exportObjects.find((o) => o.layerId === 'neutral') || exportObjects[0];
  if (neutralObj && hookGeo) {
    const merged = new Float32Array(neutralObj.positions.length + hookGeo.positions.length);
    merged.set(neutralObj.positions, 0);
    merged.set(hookGeo.positions, neutralObj.positions.length);
    neutralObj.positions = merged;
  }
  if (snow) {
    exportObjects.push({
      id: 'snow', name: COLOR_LAYERS.snow.label, layerId: 'snow',
      positions: snow.positions, color: layerColors.snow, amsSlot: COLOR_LAYERS.snow.amsSlot, filamentType: 'PLA',
    });
  }
  if (routeGeo) {
    // trasa zawsze ostatnia w sekwencji
    exportObjects.push({
      id: 'route', name: COLOR_LAYERS.route.label, layerId: 'route',
      positions: routeGeo.positions, color: layerColors.route, amsSlot: COLOR_LAYERS.route.amsSlot, filamentType: 'PETG',
    });
  }

  const printConfig = {
    layerHeight: PRINT_QUALITY[print.quality].layerHeight,
    infill: print.infill,
    brim: print.brim,
    support: print.support,
    chamberTemp: routeGeo ? CHAMBER_TEMP.petg : CHAMBER_TEMP.pla,
  };

  return {
    terrain, snow, routeGeo, hookGeo, meta,
    exportObjects, printConfig,
    drillPositionsMm: hookGeo.drillPositionsMm,
    bodyCount: exportObjects.length,
  };
}
