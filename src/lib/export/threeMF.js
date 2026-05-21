// Eksport .3MF — własny serializer XML zgodny z 3MF Consortium spec,
// rozszerzony o metadane Bambu Studio (przypisanie obiektów do slotów AMS oraz
// ustawienia druku z konfiguratora). Każda warstwa koloru = osobny obiekt = osobny slot AMS.
//
// Uwaga: testowane pod kątem struktury OPC/3MF. Finalną weryfikację należy wykonać
// otwierając plik w Bambu Studio (patrz README → sekcja Eksport).

import { createZip } from './zip.js';
import { hexToRgb255 } from '../util/color.js';

// objects: [{ id, name, layerId, positions: Float32Array, color: hex, amsSlot }]
function meshXml(positions) {
  // deduplikacja wierzchołków
  const map = new Map();
  const verts = [];
  const tris = [];
  const key = (a, b, c) => `${a.toFixed(4)},${b.toFixed(4)},${c.toFixed(4)}`;
  for (let i = 0; i < positions.length; i += 9) {
    const idx = [];
    for (let t = 0; t < 3; t++) {
      const x = positions[i + t * 3], y = positions[i + t * 3 + 1], z = positions[i + t * 3 + 2];
      const k = key(x, y, z);
      let vi = map.get(k);
      if (vi === undefined) {
        vi = verts.length;
        verts.push([x, y, z]);
        map.set(k, vi);
      }
      idx.push(vi);
    }
    if (idx[0] !== idx[1] && idx[1] !== idx[2] && idx[0] !== idx[2]) tris.push(idx);
  }
  const vXml = verts.map(([x, y, z]) => `<vertex x="${x.toFixed(4)}" y="${z.toFixed(4)}" z="${y.toFixed(4)}"/>`).join('');
  const tXml = tris.map(([a, b, c]) => `<triangle v1="${a}" v2="${b}" v3="${c}"/>`).join('');
  return `<mesh><vertices>${vXml}</vertices><triangles>${tXml}</triangles></mesh>`;
}

function buildModelXml(objects) {
  const objXml = objects.map((o, i) => {
    const oid = i + 1;
    return `<object id="${oid}" type="model" pid="1" pindex="${i}" p:UUID="obj-${oid}">${meshXml(o.positions)}</object>`;
  }).join('');

  const items = objects.map((_, i) => `<item objectid="${i + 1}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>`).join('');

  const colorGroup = `<m:colorgroup id="1">${objects
    .map((o) => {
      const [r, g, b] = hexToRgb255(o.color);
      const hex = '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase() + 'FF';
      return `<m:color color="${hex}"/>`;
    })
    .join('')}</m:colorgroup>`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US"
  xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"
  xmlns:m="http://schemas.microsoft.com/3dmanufacturing/material/2015/02"
  xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06">
  <metadata name="Application">Terrain Relief Generator v1.0</metadata>
  <metadata name="Title">${escapeXml(objects[0]?.projectName || 'Terrain Relief')}</metadata>
  <resources>
    ${colorGroup}
    ${objXml}
  </resources>
  <build>${items}</build>
</model>`;
}

function escapeXml(s) {
  return String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
}

// Metadane Bambu: przypisanie obiektów do ekstruderów (slotów AMS) + ustawienia.
function buildModelSettings(objects) {
  const parts = objects
    .map((o, i) => `  <object id="${i + 1}">
    <metadata key="name" value="${escapeXml(o.name)}"/>
    <metadata key="extruder" value="${o.amsSlot}"/>
  </object>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<config>
${parts}
</config>`;
}

function buildProjectSettings(printConfig, objects) {
  const filamentColors = objects.map((o) => {
    const [r, g, b] = hexToRgb255(o.color);
    return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
  });
  const cfg = {
    printer_model: 'Bambu Lab X2D',
    layer_height: printConfig.layerHeight,
    sparse_infill_density: `${printConfig.infill}%`,
    sparse_infill_pattern: 'gyroid',
    brim_type: printConfig.brim > 0 ? 'outer_only' : 'no_brim',
    brim_width: printConfig.brim,
    enable_support: printConfig.support ? '1' : '0',
    chamber_temperature: printConfig.chamberTemp,
    filament_colour: filamentColors,
    filament_type: objects.map((o) => o.filamentType || 'PLA'),
  };
  return JSON.stringify(cfg, null, 2);
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
  <Default Extension="config" ContentType="application/vnd.ms-printing.printticket+xml"/>
  <Default Extension="png" ContentType="image/png"/>
</Types>`;

const RELS = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rel0" Target="/3D/3dmodel.model" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>`;

// objects: jak wyżej + projectName. printConfig: { layerHeight, infill, brim, support, chamberTemp }
export function export3MF({ objects, printConfig, projectName }) {
  if (objects.length) objects[0].projectName = projectName;
  const files = [
    { name: '[Content_Types].xml', data: CONTENT_TYPES },
    { name: '_rels/.rels', data: RELS },
    { name: '3D/3dmodel.model', data: buildModelXml(objects) },
    { name: 'Metadata/model_settings.config', data: buildModelSettings(objects) },
    { name: 'Metadata/project_settings.config', data: buildProjectSettings(printConfig, objects) },
  ];
  return createZip(files);
}
