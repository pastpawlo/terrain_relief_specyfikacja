// Lokalna persistence projektów w IndexedDB przez Dexie.
// Eksportowane pliki .3MF/PDF NIE są przechowywane — generowane na żądanie.

import Dexie from 'dexie';

export const db = new Dexie('terrain-relief-generator');

db.version(1).stores({
  // klucz auto-inkrementowany; indeksujemy nazwę i datę
  projects: '++id, name, createdAt, updatedAt',
});

export async function listProjects() {
  return db.projects.orderBy('updatedAt').reverse().toArray();
}

export async function getProject(id) {
  return db.projects.get(id);
}

export async function createProject(name) {
  const now = Date.now();
  const id = await db.projects.add({
    name: name || 'Nowy projekt',
    createdAt: now,
    updatedAt: now,
    // domyślny stan projektu
    area: null, // { bounds, shape, sizePreset, center }
    route: null, // { points, waypoints, profile, source, fallback }
    aesthetics: {
      verticalExaggeration: 2,
      snowEnabled: false,
      snowThresholdM: 700,
      routeWidthMm: 2.5,
      routeRaiseMm: 2.5,
      colors: {}, // override domyślnych kolorów warstw
    },
    print: {
      quality: 'standard',
      infill: 10,
      brim: 5,
      support: false,
    },
    hooks: { boltDiameterMm: 4, toleranceMm: 0.3, count: 4 },
  });
  return id;
}

export async function saveProject(project) {
  project.updatedAt = Date.now();
  await db.projects.put(project);
  return project;
}

export async function duplicateProject(id, newName) {
  const src = await db.projects.get(id);
  if (!src) throw new Error('Projekt nie istnieje.');
  const now = Date.now();
  const { id: _omit, ...rest } = src;
  return db.projects.add({ ...structuredClone(rest), name: newName, createdAt: now, updatedAt: now });
}

export async function renameProject(id, name) {
  await db.projects.update(id, { name, updatedAt: Date.now() });
}

export async function deleteProject(id) {
  await db.projects.delete(id);
}
