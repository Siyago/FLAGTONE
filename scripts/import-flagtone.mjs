import fs from "node:fs/promises";
import { hexToLab } from "../src/color-science.js";

const SOURCE = "https://flags.page/wp-json/flagspage/v1/dataset.json";
const OUTPUT = new URL("../data/flags-page-supplement.json", import.meta.url);

function listHex(value = "") {
  const found = String(value).match(/#[0-9a-f]{6}/gi) ?? [];
  return [...new Set(found.map(x => x.toUpperCase()))];
}
function rgb(hex) {
  return [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16));
}
function get(row, ...keys) {
  for (const key of keys) if (row?.[key] !== undefined && row[key] !== "") return row[key];
  return null;
}
function normalize(row) {
  const hexes = listHex(get(row, "hex", "colors_hex", "colour_hex") ?? "");
  const official = String(get(row, "official_status", "is_official") ?? "unknown").toLowerCase();
  return {
    id: get(row, "slug", "iso_code", "code") ?? null,
    name: get(row, "country", "name", "title") ?? "Unnamed flag",
    official_name: get(row, "name_official", "official_name"),
    iso_code: get(row, "iso_code", "iso", "code"),
    entity_status: get(row, "entity_status", "status") ?? "unknown",
    proportions: get(row, "proportions", "ratio"),
    adopted: get(row, "adopted", "adoption_date"),
    official_status: official,
    pantone: get(row, "pantone", "pantone_colors"),
    colors: hexes.map(hex => ({
      hex,
      rgb: rgb(hex),
      lab: hexToLab(hex),
      role: "unspecified",
      origin: "source_hex",
      confidence: official === "yes" || official === "official" ? "source_claimed_official_needs_primary_source_check" : "reference",
      official: official === "yes" || official === "official",
      source_url: get(row, "url", "source_url") ?? SOURCE
    })),
    flag_image_url: get(row, "flag_image_url", "image", "svg_url"),
    source_url: get(row, "url", "source_url") ?? SOURCE,
    regulatory_document: get(row, "regulatory_document", "document"),
    regulatory_url: get(row, "regulatory_url", "document_url"),
    review: {
      has_hex: hexes.length > 0,
      has_pantone: Boolean(get(row, "pantone", "pantone_colors")),
      has_regulatory_source: Boolean(get(row, "regulatory_url", "document_url")),
      needs_manual_review: hexes.length === 0 || !(official === "yes" || official === "official")
    }
  };
}

const response = await fetch(SOURCE, { headers: { accept: "application/json" } });
if (!response.ok) throw new Error(`Dataset request failed: HTTP ${response.status}`);
const raw = await response.json();
const rows = Array.isArray(raw) ? raw : raw.flags ?? raw.data ?? raw.records;
if (!Array.isArray(rows)) throw new Error("Unknown source schema: expected flags[], data[], records[], or a top-level array.");

const records = rows.map(normalize);
const colors = records.flatMap(x => x.colors);
const report = {
  project: "FLAGTONE",
  dataset_version: "0.2.0",
  imported_at: new Date().toISOString(),
  source: {
    name: raw.dataset ?? "flags.page",
    url: SOURCE,
    documentation_url: "https://flags.page/en/flag-data/",
    license: "CC-BY 4.0",
    attribution: "Flag data by flags.page (https://flags.page), CC-BY 4.0.",
    upstream_count: raw.count ?? rows.length,
    upstream_version: raw.version ?? null
  },
  scope: "all_available_records_from_this_source; not a claim of all flags worldwide",
  color_policy: {
    missing_values: "null; never infer",
    source_hex_is_not_automatically_legally_official: true,
    scoring_space: "CIELAB D65",
    distance: "CIEDE2000",
    svg_palette_extraction: "not performed by this importer"
  },
  stats: {
    records: records.length,
    records_with_colors: records.filter(x => x.colors.length).length,
    records_without_colors: records.filter(x => !x.colors.length).length,
    colors_total: colors.length,
    official_marked_by_source: colors.filter(x => x.official).length,
    records_needing_review: records.filter(x => x.review.needs_manual_review).length
  },
  records
};
await fs.mkdir(new URL("../data/", import.meta.url), { recursive: true });
await fs.writeFile(OUTPUT, JSON.stringify(report, null, 2) + "\n", "utf8");
console.log(JSON.stringify(report.stats, null, 2));
console.log("Reminder: source-marked official values still require checking against primary government/regulatory evidence.");
