# FLAGTONE

FLAGTONE is a multiplayer flag-colour precision game. This repository contains the first imported colour-reference database and the colour-scoring foundation.

## Imported coverage

The current database contains **3,130 flag assets** from the ISO 3166-1/2/3 catalog:

| Dataset | Records |
|---|---:|
| ISO 3166-1 country/territory and reserved-code flags | 263 |
| ISO 3166-2 regional/subdivision flags | 2,843 |
| ISO 3166-3 formerly used country flags | 24 |
| **Total** | **3,130** |

The source metadata contains **19,782 colour values** across these records. CIELAB D65 values are precomputed for the imported HEX values. The upstream metadata documentation defines `dominant_colours` as unique HEX/RGB fill values extracted from SVG `fill` attributes; these are not pixel-area measurements.

This is a broad ISO flag catalogue, not literally every flag in existence. Non-ISO organizations, cities, movements, historical subnational entities and other vexillological categories still need separate sourced collections.

## Data files

- `data/flagtone-database.json` — master manifest, counts, source policy and file index.
- `data/iso3166-1.json` — ISO 3166-1 records.
- `data/iso3166-2/part-01.json` … `part-19.json` — all 2,843 ISO 3166-2 subdivision records, split into manageable files.
- `data/iso3166-3.json` — formerly used country records.
- `scripts/import-flagtone.mjs` — importer for flags.page national flag specifications.
- `src/color-science.js` — sRGB → CIELAB (D65) and CIEDE2000 implementation.
- `tests/color-science.test.mjs` — published CIEDE2000 reference-pair test.

Each palette entry retains HEX, RGB, Lab, origin, confidence, and an explicit `official: false` marker. All current ISO catalogue palettes are artwork references, not automatic claims of official government colours. Missing palettes remain missing.

## Sources and licensing

1. **ISO flag catalogue:** https://github.com/amckenna41/iso3166-flags  
   Its metadata provides the ISO 3166-1/2/3 file inventory and artwork palette values. The repository is MIT-licensed; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Individual upstream artwork may have additional terms.
2. **National flag specification supplement:** https://flags.page/en/flag-data/  
   API: https://flags.page/wp-json/flagspage/v1/dataset.json  
   License: CC-BY 4.0. Required attribution: “Flag data by flags.page (https://flags.page), CC-BY 4.0.”

## Accuracy and data policy

- SVG/raster palette colours describe the artwork file, not necessarily a legally specified national colour.
- A colour is marked official only after checking a primary government or regulatory source.
- Do not invent missing HEX, Pantone, or official specifications.
- The ISO catalogue's `quality` metric is preserved as supplied; it is a quality proxy (vector-element count for SVGs or Laplacian variance for raster files), not colour area coverage.
- The imported records currently use ISO codes as stable IDs. Human-readable names and political-status labels need an authoritative metadata join before being shown to players.
- SVG palettes may contain emblem details, anti-aliasing or decorative colours. A future refinement should classify field colours versus emblem/details and retain source evidence.

## Run locally

Requires Node.js 18+:

```bash
npm test
npm run import:flags
```

The flags.page importer writes `data/flagtone-database.json`; use it as a supplementary national-specification source rather than overwriting the ISO catalogue manifest.

## Game implementation

- `index.html` contains the responsive single-player game UI and the online room/lobby client.
- `src/color-science.js` provides CIELAB D65 and CIEDE2000 scoring.
- The browser estimates visible field-colour coverage by sampling the SVG artwork; if a complete reliable match cannot be extracted, it falls back to equal weights rather than inventing area values.
- `worker/` contains the separate Cloudflare Durable Objects room service for 2–4 player rooms. Deploy it separately using [worker/README.md](worker/README.md), then enter its `workers.dev` URL in the game's online setup dialog.
- GitHub Actions checks the colour-science tests and JavaScript syntax on pushes to `main`.
