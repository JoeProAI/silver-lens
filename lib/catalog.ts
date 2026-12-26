import catalogConfigJson from "../catalog.config.json" with { type: "json" };
import { z } from "zod";

export const RESERVED_FIELD_IDS = [
  "preset",
  "catalogTitle",
  "description",
  "tags",
  "undetermined",
  "overallConfidence",
  "notes",
  "id",
  "capturedAt",
  "mode",
] as const;

const FIELD_ID = /^[A-Za-z][A-Za-z0-9_]*$/;

export const FIELD_KINDS = [
  "itemType",
  "nullableText",
  "markings",
  "reasonedText",
  "notes",
  "estimate",
  "enumGuess",
] as const;

export type FieldKind = (typeof FIELD_KINDS)[number];

export type CatalogField = {
  id: string;
  label: string;
  kind: FieldKind;
  prompt?: string;
  options?: string[];
};

export type CatalogPreset = {
  label: string;
  clerkRole: string;
  subjectHint: string;
  categories: string[];
  fields: CatalogField[];
};

export type CatalogConfig = {
  activePreset: string;
  presets: Record<string, CatalogPreset>;
};

const fieldSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  kind: z.enum(FIELD_KINDS),
  prompt: z.string().optional(),
  options: z.array(z.string().min(1)).optional(),
});

const presetSchema = z.object({
  label: z.string().min(1),
  clerkRole: z.string().min(1),
  subjectHint: z.string().min(1),
  categories: z.array(z.string().min(1)).min(1),
  fields: z.array(fieldSchema).min(1),
});

export const catalogConfigSchema = z.object({
  activePreset: z.string().min(1),
  presets: z.record(z.string(), presetSchema),
});

export function parseCatalogConfig(raw: unknown): CatalogConfig {
  const config = catalogConfigSchema.parse(raw);
  if (!config.presets[config.activePreset]) {
    throw new Error(`catalog.config.json activePreset "${config.activePreset}" is not defined.`);
  }
  for (const [presetId, preset] of Object.entries(config.presets)) {
    const ids = new Set<string>();
    for (const field of preset.fields) {
      if (!FIELD_ID.test(field.id)) {
        throw new Error(
          `Preset "${presetId}" field id "${field.id}" must start with a letter and use only letters, numbers, or underscores.`,
        );
      }
      if ((RESERVED_FIELD_IDS as readonly string[]).includes(field.id)) {
        throw new Error(`Preset "${presetId}" cannot use reserved field id "${field.id}".`);
      }
      if (ids.has(field.id)) {
        throw new Error(`Preset "${presetId}" repeats field id "${field.id}".`);
      }
      ids.add(field.id);
      if (field.kind === "enumGuess" && (!field.options || field.options.length === 0)) {
        throw new Error(`Preset "${presetId}" field "${field.id}" needs enum options.`);
      }
    }
  }
  return config;
}

export function loadCatalogConfig(
  raw: unknown = catalogConfigJson,
  env: Record<string, string | undefined> = process.env,
): CatalogConfig {
  const config = parseCatalogConfig(raw);
  const override = env.CATALOG_PRESET?.trim();
  if (override) {
    if (!config.presets[override]) {
      throw new Error(`CATALOG_PRESET "${override}" is not defined in catalog.config.json.`);
    }
    return { ...config, activePreset: override };
  }
  return config;
}

export function getActivePreset(
  env: Record<string, string | undefined> = process.env,
  raw: unknown = catalogConfigJson,
): { id: string; preset: CatalogPreset; config: CatalogConfig } {
  const config = loadCatalogConfig(raw, env);
  return {
    id: config.activePreset,
    preset: config.presets[config.activePreset],
    config,
  };
}

export function publicCatalogStatus(
  env: Record<string, string | undefined> = process.env,
) {
  const { id, preset, config } = getActivePreset(env);
  return {
    preset: id,
    presetLabel: preset.label,
    presets: Object.fromEntries(
      Object.entries(config.presets).map(([presetId, value]) => [presetId, value.label]),
    ),
    fields: preset.fields.map((field) => ({
      id: field.id,
      label: field.label,
      kind: field.kind,
    })),
  };
}
