// Centralne stałe aplikacji — presety wymiarów, warstwy kolorów, parametry druku.
// Wartości pochodzą wprost ze specyfikacji technicznej v1.0.

// --- Presety rozmiaru modelu (build plate X2D = 256x256mm) ---
export const SIZE_PRESETS = {
  S: { label: 'S', sizeCm: 10, printTime: '~3 godziny', filament: '~80 g', baseThicknessMm: 7 },
  M: { label: 'M', sizeCm: 14, printTime: '~6 godzin', filament: '~160 g', baseThicknessMm: 8 },
  L: { label: 'L', sizeCm: 17, printTime: '~10 godzin', filament: '~250 g', baseThicknessMm: 10 },
  XL: { label: 'XL', sizeCm: 20, printTime: '~16 godzin', filament: '~360 g', baseThicknessMm: 12 },
};

export const SHAPES = {
  square: { label: 'Kwadrat', aspect: 1 },
  rectangle: { label: 'Prostokąt', aspect: 1.5 },
  circle: { label: 'Okrąg', aspect: 1 },
  // hexagon: odłożony do v2
};

// --- 5 (6 ze śniegiem) warstw kolorystycznych do druku AMS ---
// amsSlot = przypisanie do slotu AMS w eksportowanym .3MF
export const COLOR_LAYERS = {
  forest: {
    id: 'forest',
    label: 'Las',
    defaultColor: '#3A7D44', // ~RAL 6018
    filament: 'PLA Bambu Green',
    worldCoverClasses: [10, 20], // Tree cover, Shrubland
    amsSlot: 1,
  },
  rock: {
    id: 'rock',
    label: 'Skały / odsłonięcia',
    defaultColor: '#7C7C76', // ~RAL 7037
    filament: 'PLA Bambu Grey',
    worldCoverClasses: [60, 100], // Bare/sparse, Moss/lichen
    amsSlot: 2,
  },
  water: {
    id: 'water',
    label: 'Woda',
    defaultColor: '#2A6FB0', // ~RAL 5015
    filament: 'PLA Bambu Blue',
    worldCoverClasses: [80, 90], // Water bodies, Wetland
    amsSlot: 3,
  },
  builtup: {
    id: 'builtup',
    label: 'Zabudowa',
    defaultColor: '#B7B0A6', // ~RAL 7044
    filament: 'PLA Bambu Beige',
    worldCoverClasses: [50], // Built-up
    amsSlot: 4,
  },
  // Teren domyślny nieprzypisany (Grassland niżej, Cropland) — kolorowany neutralnie jak skała
  neutral: {
    id: 'neutral',
    label: 'Teren (neutralny)',
    defaultColor: '#9A9488',
    filament: 'PLA Bambu Grey',
    worldCoverClasses: [30, 40], // Grassland, Cropland
    amsSlot: 2,
  },
  route: {
    id: 'route',
    label: 'Trasa',
    defaultColor: '#E23B2E',
    filament: 'PETG Translucent Red',
    amsSlot: 5,
  },
  snow: {
    id: 'snow',
    label: 'Śnieg (overlay)',
    defaultColor: '#FFFFFF',
    filament: 'PLA Bambu White',
    amsSlot: 6,
  },
};

// Mapowanie klasy ESA WorldCover -> id warstwy koloru
export const WORLDCOVER_TO_LAYER = (() => {
  const map = {};
  for (const layer of Object.values(COLOR_LAYERS)) {
    if (!layer.worldCoverClasses) continue;
    for (const cls of layer.worldCoverClasses) map[cls] = layer.id;
  }
  return map;
})();

// --- Parametry geometrii trasy ---
export const ROUTE = {
  embedLayers: 2, // zagłębienie w teren = 2 warstwy druku
  defaultRaiseMm: 2.5,
  raiseRangeMm: [1.5, 3],
  widthRangeMm: [1.5, 4],
  defaultWidthMm: 2.5,
};

// --- Suwaki estetyki ---
export const VERTICAL_EXAGGERATION = { min: 1, max: 10, default: 2, step: 0.1 };
export const SNOW_THRESHOLD = { min: 0, max: 5000, default: 700, step: 10 };
export const SNOW_LAYER_THICKNESS_MM = 1.5;

// --- Konfigurator druku ---
export const PRINT_QUALITY = {
  draft: { label: 'Draft', layerHeight: 0.28, note: 'Krótki czas, widoczne linie warstw — dobry do testów.' },
  standard: { label: 'Standard', layerHeight: 0.2, note: 'Optymalny wybór — równowaga czasu i estetyki.' },
  high: { label: 'High Quality', layerHeight: 0.12, note: 'Maksymalna ostrość detali, ~2x dłuższy druk. Sens dla L/XL.' },
};

export const INFILL_OPTIONS = [
  { value: 5, label: '5%', note: 'Wystarcza dla większości modeli — baza jest gruba.' },
  { value: 10, label: '10%', note: 'Bezpieczniejszy wybór dla pewnej sztywności.' },
  { value: 15, label: '15%', note: 'Tylko XL z bardzo cienką bazą.' },
];

export const BRIM_OPTIONS = [
  { value: 0, label: 'Brak', note: 'OK dla S i M.' },
  { value: 5, label: 'Brim 5mm', note: 'Zalecany dla L.' },
  { value: 8, label: 'Brim 8mm', note: 'Konieczny dla XL — duża powierzchnia pierwszej warstwy.' },
];

export const HOOK_DEFAULTS = {
  boltDiameterMm: 4, // 3, 4 lub 5
  toleranceMm: 0.3, // 0.2 - 0.5
  count: 4,
};

export const FRAME_INNER_CM = 25; // ramka IKEA 25x25cm

export const CHAMBER_TEMP = { pla: 35, petg: 45 };

// Mesh / rozdzielczość
export const DEM_GRID = 256; // próbek na bok siatki terenu
export const MAX_BUILD_PLATE_MM = 256;
