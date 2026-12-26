import { z } from "zod";
import { getActivePreset, type CatalogField, type CatalogPreset } from "./catalog";

const confidenceSchema = z
  .number()
  .min(0)
  .max(1)
  .describe("0 to 1. Low confidence must stay low; do not inflate.");

export const markingSchema = z.object({
  transcription: z
    .string()
    .min(1)
    .describe("Marks copied as seen. Never invent letters or symbols."),
  location: z.string().nullable(),
  confidence: confidenceSchema,
});

export const undeterminedSchema = z.object({
  field: z.string().min(1),
  reason: z.string().min(1),
  helpfulPhoto: z
    .string()
    .min(1)
    .describe("Which extra photo would help, e.g. a sharp close-up of a label."),
});

export type CatalogIdentification = {
  preset: string;
  catalogTitle: string;
  description: string;
  tags: string[];
  undetermined: Array<z.infer<typeof undeterminedSchema>>;
  overallConfidence: number;
  notes: string | null;
  [fieldId: string]: unknown;
};

function enumTuple(values: string[]): [string, ...string[]] {
  if (values.length === 0) {
    throw new Error("Enum fields need at least one option.");
  }
  return values as [string, ...string[]];
}

function schemaForField(field: CatalogField, preset: CatalogPreset): z.ZodTypeAny {
  switch (field.kind) {
    case "itemType":
      return z.object({
        value: z.string().min(1),
        category: z.enum(enumTuple(preset.categories)),
        confidence: confidenceSchema,
      });
    case "nullableText":
      return z.object({
        value: z.string().nullable(),
        confidence: confidenceSchema,
      });
    case "markings":
      return z.array(markingSchema);
    case "reasonedText":
      return z.object({
        value: z.string().min(1),
        reasoning: z.string().min(1),
        confidence: confidenceSchema,
      });
    case "notes":
      return z.object({
        notes: z.string().min(1),
        confidence: confidenceSchema,
      });
    case "estimate":
      return z.object({
        range: z.string().nullable(),
        reasoning: z.string().min(1),
        confidence: confidenceSchema,
      });
    case "enumGuess":
      return z.object({
        guess: z.enum(enumTuple(field.options ?? [])),
        reasoning: z.string().min(1),
        confidence: confidenceSchema,
      });
    default: {
      const exhaustive: never = field.kind;
      throw new Error(`Unknown field kind: ${exhaustive}`);
    }
  }
}

export function buildIdentificationSchema(presetId: string, preset: CatalogPreset) {
  const shape: Record<string, z.ZodTypeAny> = {
    preset: z.literal(presetId),
    catalogTitle: z.string().min(1),
    description: z.string().min(1),
    tags: z.array(z.string().min(1)),
    undetermined: z.array(undeterminedSchema),
    overallConfidence: confidenceSchema,
    notes: z.string().nullable(),
  };

  for (const field of preset.fields) {
    shape[field.id] = schemaForField(field, preset);
  }

  return z.object(shape);
}

export function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("The vision model returned an empty response.");
  }

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1]?.trim() ?? trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error("The vision model did not return JSON.");
  }
}

export function parseIdentification(
  raw: unknown,
  env: Record<string, string | undefined> = process.env,
): CatalogIdentification {
  const { id, preset } = getActivePreset(env);
  return buildIdentificationSchema(id, preset).parse(raw) as CatalogIdentification;
}

export function parseIdentificationFromModelText(
  raw: string,
  env: Record<string, string | undefined> = process.env,
): CatalogIdentification {
  return parseIdentification(extractJsonObject(raw), env);
}

export function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
    .join("; ");
}
