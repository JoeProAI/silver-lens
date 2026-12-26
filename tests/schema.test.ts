import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { getActivePreset, parseCatalogConfig } from "../lib/catalog.ts";
import {
  buildIdentificationSchema,
  extractJsonObject,
  parseIdentification,
  parseIdentificationFromModelText,
} from "../lib/schema.ts";

const root = dirname(fileURLToPath(import.meta.url));
const demo = JSON.parse(readFileSync(join(root, "../data/demo-identification.json"), "utf8"));
const silverDemo = JSON.parse(readFileSync(join(root, "../data/demo-silver.json"), "utf8"));
const catalogConfig = JSON.parse(readFileSync(join(root, "../catalog.config.json"), "utf8"));

describe("catalog identification schema", () => {
  it("accepts the bundled general demo plate", () => {
    const parsed = parseIdentification(demo, {});
    assert.equal(parsed.preset, "general");
    assert.equal((parsed.itemType as { category: string }).category, "household");
    assert.ok(Array.isArray(parsed.markings));
    assert.ok(parsed.undetermined.length >= 1);
  });

  it("accepts the silver preset demo when that preset is active", () => {
    const parsed = parseIdentification(silverDemo, { CATALOG_PRESET: "silver" });
    assert.equal(parsed.preset, "silver");
    assert.ok(Array.isArray(parsed.hallmarks));
    assert.equal((parsed.alloyGuess as { guess: string }).guess, "sterling_925");
  });

  it("rejects a marking object that is missing transcription", () => {
    const broken = structuredClone(demo);
    broken.markings = [{ location: "base", confidence: 0.9 }];
    const { id, preset } = getActivePreset({});
    const result = buildIdentificationSchema(id, preset).safeParse(broken);
    assert.equal(result.success, false);
  });

  it("rejects a category outside the active preset", () => {
    const broken = structuredClone(demo);
    broken.itemType.category = "flatware";
    const { id, preset } = getActivePreset({});
    const result = buildIdentificationSchema(id, preset).safeParse(broken);
    assert.equal(result.success, false);
  });

  it("rejects confidence outside 0 to 1", () => {
    const broken = structuredClone(demo);
    broken.overallConfidence = 1.4;
    const { id, preset } = getActivePreset({});
    const result = buildIdentificationSchema(id, preset).safeParse(broken);
    assert.equal(result.success, false);
  });

  it("parses JSON wrapped in a markdown fence", () => {
    const raw = "```json\n" + JSON.stringify(demo) + "\n```";
    const parsed = parseIdentificationFromModelText(raw, {});
    assert.equal(parsed.catalogTitle, demo.catalogTitle);
  });

  it("extracts a JSON object from surrounding model chatter", () => {
    const raw = `Here is the catalog record:\n${JSON.stringify(demo)}\nThanks.`;
    const extracted = extractJsonObject(raw) as { catalogTitle: string };
    assert.equal(extracted.catalogTitle, demo.catalogTitle);
  });

  it("lets a site owner add a field in config without changing schema code", () => {
    const custom = structuredClone(catalogConfig);
    custom.presets.general.fields.push({
      id: "ownerNote",
      label: "Owner note",
      kind: "nullableText",
      prompt: "Any extra owner field.",
    });
    parseCatalogConfig(custom);
    const withField = { ...demo, ownerNote: { value: "shelf B", confidence: 0.4 } };
    const schema = buildIdentificationSchema("general", custom.presets.general);
    assert.equal(schema.safeParse(withField).success, true);
    assert.equal(schema.safeParse(demo).success, false);
  });
});
