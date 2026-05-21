# Terrain Relief Generator

Webowa aplikacja (browser-only, bez backendu) do projektowania reliefów 3D z trasą
wyścigu jako pamiątek w ramce. Produktem końcowym jest plik **`.3MF`** gotowy do
druku na **Bambu Lab X2D + AMS** oraz **szablon PDF** nawierceń ramki IKEA 25×25 cm.

Implementacja wg specyfikacji technicznej v1.0 (Paweł Pastuszka).

## Uruchomienie

```bash
npm install
cp .env.example .env   # i uzupełnij klucze (poniżej)
npm run dev            # http://localhost:5173 (interfejs desktop, min. 1280px)
npm run build          # produkcyjny bundle do dist/
```

## Klucze API — skąd je wziąć (oba mają darmowy tier)

Aplikacja działa w pełni po stronie klienta, ale potrzebuje dwóch darmowych kluczy.
Wklej je do pliku `.env`:

### 1. `VITE_MAPBOX_TOKEN` — mapa + dane wysokości (Terrain-RGB)
1. Załóż darmowe konto: https://account.mapbox.com/auth/signup/
2. Otwórz panel tokenów: https://account.mapbox.com/access-tokens/
3. Skopiuj **Default public token** (zaczyna się od `pk.`).
4. Wklej do `.env`: `VITE_MAPBOX_TOKEN=pk....`

Darmowy tier: 50 000 ładowań kafelków/mies. — dla kilku projektów miesięcznie
nigdy nie zostanie wyczerpany.

### 2. `VITE_ORS_API_KEY` — routing snap-to-trail (OpenRouteService)
1. Załóż darmowe konto: https://openrouteservice.org/dev/#/signup
2. W panelu dev wygeneruj token (Standard / free).
3. Wklej do `.env`: `VITE_ORS_API_KEY=...`

Darmowy tier: 2000 zapytań/dzień.

> Bez kluczy nadal działa: interfejs, import GPX (z fallbackiem do linii prostych),
> persistence projektów. Mapa, pobieranie wysokości i routing wymagają kluczy.

### Land-cover (ESA WorldCover) — bez klucza
Klasyfikacja terenu pobierana jest z publicznego WMTS Terrascope w układzie
EPSG:3857 (tym samym co Mapbox), co eliminuje ryzyko dryfu reprojekcji. Jeśli
usługa jest nieosiągalna, aplikacja używa heurystyki wysokościowej.

## Przepływ użytkownika

1. **Obszar mapy** — wyszukaj lokalizację, wybierz kształt (kwadrat / prostokąt /
   okrąg) i rozmiar (S/M/L/XL), zaznacz obszar przeciągając po mapie. Najechanie
   kursorem pokazuje wysokość n.p.m.
2. **Trasa i podgląd 3D** — wytycz trasę klikając punkty (snap-to-trail po szlakach
   OSM) lub upuść `.gpx`. Wygeneruj podgląd 3D, dostrój spłaszczenie, śnieg,
   szerokość trasy i kolory warstw (na żywo).
3. **Konfigurator druku** — jakość, infill, brim, supporty (orientacja pozioma
   wymuszona). Każda opcja opisuje konsekwencję.
4. **Eksport** — pobierz `.3MF` + `PDF` (opcjonalnie `.STL`).

## Architektura

- **React 18 + Vite** — UI i build.
- **Mapbox GL JS v3** — mapa topograficzna + Terrain-RGB (dekodowanie wysokości
  `lib/mapbox/terrain.js`).
- **Three.js** — generowanie geometrii: teren (`lib/three/terrainMesh.js`), śnieg
  jako overlay, trasa jako bryła 3D (zagłębienie 2 warstwy + wyniesienie),
  parametryczne haczyki.
- **ESA WorldCover** — 5 warstw kolorów (`lib/landcover/worldcover.js`).
- **OpenRouteService** — routing (`lib/routing/ors.js`) z fallbackiem.
- **Eksport** — własny serializer `.3MF` (`lib/export/threeMF.js`) + ZIP store
  (`lib/export/zip.js`), `pdf-lib` dla szablonu, binarny STL.
- **Dexie/IndexedDB** — lokalna persistence projektów (`db/db.js`).

## Mapowanie do .3MF / AMS

Model dzieli się na 5–6 osobnych brył (las, skały, woda, zabudowa, neutralny teren;
+ śnieg jeśli włączony; + trasa). Każda bryła ma przypisany slot AMS i kolor w
`Metadata/model_settings.config`, a parametry druku trafiają do
`Metadata/project_settings.config`. Trasa drukowana jest jako PETG Translucent.

## Znane uproszczenia / do weryfikacji

- **`.3MF` dla Bambu Studio**: struktura OPC/3MF + metadane Bambu są generowane
  programowo; finalne przypisanie slotów AMS należy zweryfikować otwierając plik
  w Bambu Studio. Format konfiguracji Bambu bywa aktualizowany między wersjami.
- **Web Worker dla DEM**: generowanie meshu jest obecnie synchroniczne przy siatce
  256×256 (płynne). Dla większych siatek warto przenieść `buildAll` do workera.
- **Krawędź okręgu** jest rastrowana po siatce (lekko schodkowa) — wygładzenie w v2.
- **Heksagon** — odłożony do v2 (zgodnie ze specyfikacją).
