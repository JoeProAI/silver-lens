import demoGeneral from "../data/demo-identification.json" with { type: "json" };
import demoSilver from "../data/demo-silver.json" with { type: "json" };
import { getActivePreset, type CatalogField, type CatalogPreset } from "./catalog";
import { buildIdentificationSchema, type CatalogIdentification } from "./schema";

const DEMO_BY_PRESET: Record<string, Record<string, unknown>> = {
  general: demoGeneral as Record<string, unknown>,
  silver: demoSilver as Record<string, unknown>,
};

function demoFieldValue(field: CatalogField, preset: CatalogPreset): unknown {
  switch (field.kind) {
    case "itemType":
      return {
        value: "Example item",
        category: preset.categories.includes("unknown") ? "unknown" : preset.categories[0],
        confidence: 0.35,
      };
    case "nullableText":
      return { value: null, confidence: 0.2 };
    case "markings":
      return [];
    case "reasonedText":
      return {
        value: "Not determined from the demo plate",
        reasoning: "This bundled demo record fills a custom field with a placeholder, not a live reading.",
        confidence: 0.2,
      };
    case "notes":
      return { notes: "Demo plate placeholder for this field.", confidence: 0.25 };
    case "estimate":
      return {
        range: null,
        reasoning: "The demo plate has no measurement for this field.",
        confidence: 0.15,
      };
    case "enumGuess":
      return {
        guess: field.options?.includes("unknown") ? "unknown" : (field.options?.[0] ?? "unknown"),
        reasoning: "Demo plate placeholder. No live reading was made.",
        confidence: 0.2,
      };
    default:
      return null;
  }
}

export function buildDemoRecord(presetId: string, preset: CatalogPreset): CatalogIdentification {
  const generated: Record<string, unknown> = {
    preset: presetId,
    catalogTitle: `${preset.label} demo plate`,
    description: "Bundled demo plate. This JSON is an example catalog record, not a live reading of your photo.",
    tags: ["demo-plate"],
    undetermined: [
      {
        field: "live reading",
        reason: "Demo mode does not send the photo to a vision model.",
        helpfulPhoto: "Add a vision API key and catalog the item again.",
      },
    ],
    overallConfidence: 0.3,
    notes: "Bundled demo plate. This JSON is an example catalog record, not a live reading of your photo.",
  };

  for (const field of preset.fields) {
    generated[field.id] = demoFieldValue(field, preset);
  }

  const bundled = DEMO_BY_PRESET[presetId];
  const merged = bundled && bundled.preset === presetId ? { ...generated, ...bundled } : generated;
  for (const field of preset.fields) {
    if (merged[field.id] === undefined) {
      merged[field.id] = generated[field.id];
    }
  }

  return buildIdentificationSchema(presetId, preset).parse(merged) as CatalogIdentification;
}

export function getDemoIdentification(
  env: Record<string, string | undefined> = process.env,
): CatalogIdentification {
  const { id, preset } = getActivePreset(env);
  return buildDemoRecord(id, preset);
}

export const DEMO_NOTICE =
  "Demo plate: no vision key is loaded, so Silver Lens is showing a bundled example catalog record. Your photo was not sent to a model.";
