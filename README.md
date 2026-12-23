# Radiografía de la cuadra

*"An X-ray of your block."* Open the site and the map of the City of Buenos Aires is already there. **Tap a spot, drag the marker or search for an address** and get, in a single report, the **registered crimes**, **noise complaints**, **flood-prone areas** and **nearest subway station**, plus **what's around** on the map: subway, butchers, greengrocers, bakeries, pharmacies, supermarkets and more, as pins with their own icons. Every figure comes with its source, license and limits. The app itself is in Spanish.

<p align="center">
  <img src="docs/capturas/inicio-claro.png" alt="Start screen: map of the City of Buenos Aires with its outline, the address search and six examples" width="760">
</p>
<p align="center">
  <img src="docs/capturas/informe-claro.png" alt="Report for Av. Corrientes 1234: the map with the 300 meter circle and the indicator cards on the left" width="560">
  <img src="docs/capturas/telefono-claro.png" alt="The same screen on a phone: search on top, then the map and the report below" width="180">
</p>

> **What it is and isn't.** These are counts from the city government's open data. They are not a safety or quality rating of an area, and the site never calls a block "dangerous" or "quiet".

**Try it: https://radiografia-de-cuadra.vercel.app** · [Design system catalog](https://radiografia-de-cuadra.vercel.app/sistema-de-diseno) · [API documentation](https://radiografia-de-cuadra.vercel.app/docs)

A portfolio project by a full-stack developer from Buenos Aires.

## How to use it

- **Tap the map** inside the city outline to get the report for that spot. The "Elegir el centro del mapa" (pick the map center) button, or the keyboard, selects what you're looking at.
- **Rentals nearby:** three buttons (ZonaProp, Argenprop, Mercado Libre) open a rental search for the neighborhood. We don't use their APIs or show their listings: we only send you to the portal.
- **Toggle categories** with the chips at the top (subway, supermarkets, butchers, greengrocers, bakeries, pharmacies, kiosks, bars, cafés, health, schools, banks, squares). Tap a pin to see what it is, or open a category in the list to see the closest ones and their distance.
- On phones the report is a **bottom sheet**: closed, it shows the title and three figures; the handle opens it.
- **Drag the marker** to move the spot; the report updates when you drop it.
- **Search for an address** and the map zooms in to frame the circle. Or try one of the six examples.
- **Change the radius** (150 to 500 m): the circle changes instantly and the report is requested only once.
- Everything lives in the URL (`/?lat=-34.60371&lon=-58.38156&radio=300` or `/?direccion=…`): you can share it, reload it, and the back button works.
- Tapping **outside the city** shows a notice and makes no API request.

> **About the shops on the map.** They come from OpenStreetMap (through OpenFreeMap's maps), not from the city's data: it is a collaborative map, so some may be missing or outdated, and the site says so where it shows them. The report figures (crimes, noise, flooding, subway) do come from official data.

## What makes it different

- **It says what it doesn't know.** Every indicator carries plain-language warnings: crime locations are approximate (45% of incidents share a point with others), the official source flags 2025 data as "under review for errors", and the flooding survey is from 2019. The drop in robberies and thefts from 2024 to 2025 has no confirmed explanation, so **it isn't compared with other years**.
- **It doesn't make up sentences.** The web app shows the sentences built by the domain layer, and a test bans words such as "trend", "dangerous", "safe" or "flood risk" (in their Spanish forms).
- **It gets verified.** Each stage was researched, written and then reviewed by someone who didn't write it; when the reviewer found something, it went back. It is recorded in [`docs/`](docs/) (in Spanish).

## How it works

```mermaid
flowchart LR
    User["Browser<br/>React + MapLibre"] -->|"GET /v1/informe"| API["NestJS API"]
    API -->|"Geocoder port"| USIG["USIG<br/>address normalizer"]
    API -->|"City queries port"| PostGIS[("PostgreSQL + PostGIS")]
    Load["Repeatable load<br/>CSV · GeoJSON · WKT"] -->|"one transaction,<br/>verified totals"| PostGIS
    Domain["packages/dominio<br/>rules and copy (pure TypeScript)"] -.-> API
    Domain -.->|"contract and types only"| User
```

| Part | What it does | Details (in Spanish) |
|---|---|---|
| [`packages/dominio`](packages/dominio) | What is counted around an address, how it compares with the city and what is said. No HTTP, SQL or network. | [`docs/dominio.md`](docs/dominio.md) |
| [`apps/api`](apps/api) | NestJS + PostgreSQL with PostGIS. Repeatable data load that aborts if a source changed. | [`docs/api.md`](docs/api.md), [`docs/api-diseno.md`](docs/api-diseno.md) |
| [`apps/web`](apps/web) | React 19, Vite 8, Tailwind 4, MapLibre 6. Design system with a public catalog. | [`docs/web.md`](docs/web.md) |

## Design system

**Front end.** Tokens are CSS variables (a single source of truth), and a test measures every color pair with the WCAG contrast formula. The catalog at `/sistema-de-diseno` shows each component in all its states and both themes at once. A single petrol blue accent; no alarm reds or greens.

<p align="center">
  <img src="docs/capturas/sistema-de-diseno-claro.png" alt="Design system catalog, light theme" width="380">
  <img src="docs/capturas/sistema-de-diseno-oscuro.png" alt="Design system catalog, dark theme" width="380">
</p>

The comparison with the city is a thin bar with a single hue in three lightness steps (less, same, more) and the figures written underneath; with a count of 0 it doesn't rank, and says how much of the city also has 0. Every error has a title, an explanation and an action, and never shows a code.

<p align="center">
  <img src="docs/capturas/informe-oscuro.png" alt="Report in dark theme" width="380">
  <img src="docs/capturas/informe-radio-cortado-claro.png" alt="Report with the radius cut off by the city limit" width="380">
</p>

**Back end.** The API contract is its own design system: the unit is part of the field name (`distanciaMetros`), errors always have the shape `{ codigo, mensaje }` from a closed catalog, each indicator carries `fuente` (source), `advertencias` (warnings) and `texto` (copy), and the catalogs in the documentation are checked against the code. Details in [`docs/api-diseno.md`](docs/api-diseno.md) (in Spanish).

## Data

All from [BA Data](https://data.buenosaires.gob.ar) (CC-BY licenses), verified by downloading the files. What was and wasn't verified is detailed in [`docs/fuentes.md`](docs/fuentes.md) (in Spanish).

| Source | License | Latest data | Main limitation |
|---|---|---|---|
| Crimes (Mapa del Delito) | CC-BY | Full 2025 | Approximate location; 2025 "under review"; not compared with 2024 |
| 147 complaint line (SUACI), noise only | CC-BY-2.5-AR | Full 2025 | Measures how much people complain, not how much noise there is |
| Flood-prone sites | CC-BY-2.5-AR | 2019 survey | Small sectors from 2019: not the current risk |
| Subway stations | CC-BY-2.5-AR | 2022 file | Straight-line distance |
| Comunas (city limit) | CC-BY-2.5-AR | 2026 | Merged without the slivers between comunas |
| Neighborhoods | CC-BY-2.5-AR | Updated quarterly | Only used to pick the rental search; simplified outline |
| USIG (addresses) | No specific terms | Live service | Cached and rate limited; no fallback if it goes down |

## Running it locally

You need Node 20 or later. No Docker or PostgreSQL required: in development, PostGIS runs in memory.

```bash
npm install
npm run datos:descargar           # downloads about 300 MB from BA Data into ./datos (with retries)
PORT=3456 npm run dev:api         # loads the real data (~1 min) and starts the API
npm run dev:web                   # in another terminal: http://localhost:5173
```

In PowerShell: `$env:PORT=3456; npm run dev:api`. The interactive API documentation is at `http://localhost:3456/docs`.

## Tests

```bash
npm test                          # unit tests for all three parts
npm run typecheck
npm run e2e                       # Playwright: builds the web app and tests it in Chromium (once: npx playwright install chromium)
DATOS_DIR=datos npm test -w @radiografia/api   # also tests the load against the real files
```

| Suite | Count | What it covers |
|---|---|---|
| Domain | 133 | Rules, copy, percentiles, USIG parser |
| API | 182 (+14 that need a real PostgreSQL or the BA Data files) | PostGIS parity with the in-memory reference, data load, USIG, errors, security, contract against the docs |
| Web | 365 | API client, components, flows, map, contrast of every token pair, bundle size |
| e2e | 68 | Real browser and real MapLibre (clicks, marker dragging, keyboard), content security policy with no violations, axe accessibility in both themes (also with the map drawn), phone and 320 px |

API tests run against PGlite (PostGIS in memory). The same parity suite, plus data load, rollback and the `pg` pool, is also written for a **real PostgreSQL with PostGIS** (`apps/api/test/postgres-real.test.ts`), which runs in CI with `postgis/postgis`; it **could not be run locally** (the development machine has no Docker or PostgreSQL), so CI is what confirms it.

There is also an acceptance check against the real BA Data files: the load verifies inside a transaction that totals match the documented ones (for example 130,421 crimes with a valid location and 3,900 noise complaints) and, if a source changed, it rolls back and reports it.

## Status

All five stages are done and **deployed** (Vercel + Neon, BA Data loaded with verified totals). See [`docs/despliegue.md`](docs/despliegue.md) and [`PLAN.md`](PLAN.md) (in Spanish).

Measured on the live site (Lighthouse, mobile, median of 3 runs):

| Screen | Performance | Accessibility | Best practices | SEO | Notes |
|---|---|---|---|---|---|
| Start screen with map (previous design, without pins or floating panels; the new one hasn't been measured), 2026-12-22 | 75 | 100 | 100 | 100 | LCP 3.2 s; the map's JavaScript blocks the main thread for about 700 ms |
| Earlier landing page without map (before the redesign) | 100 | 100 | 100 | 100 | 93 KiB, LCP 0.9 s |

A smoke test with a real browser also runs against the live site (`apps/web/e2e-produccion`, 8 tests: public access, headers, the real report with its verified figures, the real map, axe on the live page, direct reload, radius change, errors and 320 px).

## Attribution

Data: Government of the City of Buenos Aires, [BA Data](https://data.buenosaires.gob.ar). Addresses: [USIG](https://servicios.usig.buenosaires.gob.ar/normalizar/). Map: [OpenFreeMap](https://openfreemap.org) © OpenMapTiles, data from [OpenStreetMap](https://www.openstreetmap.org/copyright).
