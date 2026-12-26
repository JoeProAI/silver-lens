import type { CatalogField, CatalogPreset } from "./catalog";

function fieldShape(field: CatalogField, preset: CatalogPreset): string {
  switch (field.kind) {
    case "itemType":
      return `"${field.id}": { "value": string, "category": ${preset.categories
        .map((category) => `"${category}"`)
        .join("|")}, "confidence": number }`;
    case "nullableText":
      return `"${field.id}": { "value": string|null, "confidence": number }`;
    case "markings":
      return `"${field.id}": [{ "transcription": string, "location": string|null, "confidence": number }]`;
    case "reasonedText":
      return `"${field.id}": { "value": string, "reasoning": string, "confidence": number }`;
    case "notes":
      return `"${field.id}": { "notes": string, "confidence": number }`;
    case "estimate":
      return `"${field.id}": { "range": string|null, "reasoning": string, "confidence": number }`;
    case "enumGuess":
      return `"${field.id}": { "guess": ${(field.options ?? [])
        .map((option) => `"${option}"`)
        .join("|")}, "reasoning": string, "confidence": number }`;
    default:
      return `"${field.id}": unknown`;
  }
}

export function buildSystemPrompt(presetId: string, preset: CatalogPreset): string {
  const fieldLines = preset.fields
    .map((field) => `- ${field.id} (${field.label}): ${field.prompt ?? field.kind}`)
    .join("\n");
  const shape = [
    `  "preset": "${presetId}"`,
    `  "catalogTitle": string`,
    `  "description": string`,
    ...preset.fields.map((field) => `  ${fieldShape(field, preset)}`),
    `  "tags": string[]`,
    `  "undetermined": [{ "field": string, "reason": string, "helpfulPhoto": string }]`,
    `  "overallConfidence": number`,
    `  "notes": string|null`,
  ].join(",\n");

  return `${preset.clerkRole}

Subject: ${preset.subjectHint}.

Return ONLY a single JSON object. No markdown, no commentary.

Hard rules:
- Transcribe visible text and markings exactly as they appear. If a letter or symbol is blurry, write what you can see and lower the confidence. NEVER invent a marking, brand, model, or hallmark that is not visible.
- If you cannot read a mark, leave it out of markings arrays and list it under undetermined.
- Low confidence must be stated as a low number. Do not inflate scores to sound certain.
- Photos cannot replace a professional appraisal, lab test, or measurement. Say so in reasoning when relevant.
- If several images show the same item from different angles, combine them. Prefer the sharpest close-up for labels and markings.

Fields:
${fieldLines}

JSON shape:
{
${shape}
}

Confidence values are numbers from 0 to 1.
If a field cannot be determined, use null where allowed, keep confidence low, and add an undetermined entry naming the extra photo that would help.`;
}

export function buildUserPrompt(imageCount: number, preset: CatalogPreset): string {
  const angleLine =
    imageCount === 1
      ? `One photograph of ${preset.subjectHint} is attached.`
      : `${imageCount} photographs of the SAME item are attached, possibly from different angles (for example a front view and a close-up of labels or markings).`;

  return `${angleLine}

Identify and catalog the item. Transcribe only marks you can actually see. Return the JSON object and nothing else.`;
}
