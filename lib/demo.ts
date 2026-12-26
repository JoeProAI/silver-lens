import demoGeneral from "../data/demo-identification.json" with { type: "json" };
import demoSilver from "../data/demo-silver.json" with { type: "json" };
import { getActivePreset } from "./catalog";
import { parseIdentification, type CatalogIdentification } from "./schema";

const DEMO_BY_PRESET: Record<string, unknown> = {
  general: demoGeneral,
  silver: demoSilver,
};

export function getDemoIdentification(
  env: Record<string, string | undefined> = process.env,
): CatalogIdentification {
  const { id } = getActivePreset(env);
  const raw = DEMO_BY_PRESET[id] ?? demoGeneral;
  return parseIdentification(raw, { ...env, CATALOG_PRESET: id });
}

export const DEMO_NOTICE =
  "Demo plate: no vision key is loaded, so Silver Lens is showing a bundled example catalog record. Your photo was not sent to a model.";
