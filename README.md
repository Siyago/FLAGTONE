# FLAGTONE

FLAGTONE is a multiplayer flag-colour precision game. This repository currently establishes the data pipeline and colour-scoring foundation; it does **not** yet contain a completed world flag database.

## Data scope

The target scope is `all`: sovereign states, territories, dependencies, subdivisions, and other flag-bearing entities where a usable, attributable source exists. Disputed or politically sensitive status is represented as metadata rather than silently excluding an entity.

## Data quality rules

- Never invent missing HEX, Pantone, or official specifications.
- A HEX sampled from an SVG/artwork is a digital artwork reference, not automatically an official national colour.
- Preserve provenance per colour: source URL, extraction method, confidence, and official-status evidence.
- Keep emblem details, field colours, gradients, and tiny decorative artefacts distinguishable.
- Store sRGB, derived CIELAB (D65), and use CIEDE2000 for gameplay scoring.

## Current status

The repository is at the foundation stage. The published flags.page dataset advertises a structured national-flag specification dataset and a JSON API. Its documentation states CC-BY 4.0 and requires attribution. The first import must be run and audited before any record count or completeness claim is made.

## Source

- flags.page dataset documentation: https://flags.page/en/flag-data/
- Dataset API: https://flags.page/wp-json/flagspage/v1/dataset.json
- Required attribution: `Flag data by flags.page (https://flags.page), CC-BY 4.0.`

Artwork and supplementary datasets may carry separate licences; check each upstream source before redistributing its files.

## Files

- `data/flagtone-database.json` — explicit empty manifest until a real import is completed.
- `scripts/import-flagtone.mjs` — imports the flags.page dataset without fabricating missing values.
- `src/color-science.js` — sRGB → CIELAB and CIEDE2000 implementation.
- `tests/color-science.test.mjs` — reference test for the CIEDE2000 implementation.

## Import

Requires Node.js 18+ and network access:

```bash
node scripts/import-flagtone.mjs
```

The importer writes `data/flagtone-database.json` and prints audit counts. Review the generated report before using the data in production.