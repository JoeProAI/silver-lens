import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { parseCatalogConfig } from "../lib/catalog.ts";
import { buildDemoRecord, getDemoIdentification } from "../lib/demo.ts";
import { recordsToCsv, recordsToJson, type CatalogRecord } from "../lib/export.ts";
import { mapCoverPoint } from "../lib/loupe.ts";

const catalogConfig = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../catalog.config.json"), "utf8"),
);

describe("review follow-up fixes", () => {
  it("builds a demo record for a new preset and for extra fields", () => {
    const custom = structuredClone(catalogConfig);
    custom.presets.general.fields.push({
      id: "ownerNote",
      label: "Owner note",
      kind: "nullableText",
    });
    custom.presets.tools = {
      ...custom.presets.general,
      label: "Tools",
    };
    const parsed = parseCatalogConfig(custom);
    const general = buildDemoRecord("general", parsed.presets.general);
    const tools = buildDemoRecord("tools", parsed.presets.tools);
    assert.equal(general.preset, "general");
    assert.deepEqual(general.ownerNote, { value: null, confidence: 0.2 });
    assert.equal(tools.preset, "tools");
    assert.equal(getDemoIdentification({}).preset, "general");
  });

  it("rejects reserved and unsafe field ids", () => {
    const reserved = structuredClone(catalogConfig);
    reserved.presets.general.fields.push({ id: "notes", label: "Notes", kind: "notes" });
    assert.throws(() => parseCatalogConfig(reserved), /reserved field id/);

    const unsafe = structuredClone(catalogConfig);
    unsafe.presets.general.fields.push({ id: "width, cm", label: "Width", kind: "nullableText" });
    assert.throws(() => parseCatalogConfig(unsafe), /letters, numbers, or underscores/);
  });

  it("maps a cover-cropped widescreen frame onto the visible preview", () => {
    const mapped = mapCoverPoint(0, 150, { left: 0, top: 0, width: 400, height: 300 }, 1600, 900);
    assert.ok(mapped.sourceX > 100);
    assert.ok(Math.abs(mapped.sourceY - 450) < 1);
  });

  it("escapes CSV headers, carriage returns, and spreadsheet formulas", () => {
    const record: CatalogRecord = {
      id: "row-1",
      capturedAt: "2026-12-26T00:00:00.000Z",
      mode: "demo",
      result: {
        preset: "general",
        catalogTitle: "=cmd",
        description: "Line A\rLine B",
        tags: ["demo"],
        undetermined: [],
        overallConfidence: 0.4,
        notes: null,
      },
    };
    const csv = recordsToCsv([record]);
    assert.match(csv, /'=cmd/);
    assert.match(csv, /"Line A\rLine B"/);
    const json = JSON.parse(recordsToJson([record])) as Array<{ id: string; result: { catalogTitle: string } }>;
    assert.equal(json[0].id, "row-1");
    assert.equal(json[0].result.catalogTitle, "=cmd");
  });
});
