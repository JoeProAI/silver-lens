# Silver Lens

## Keys you need

Demo mode needs **no key**. Live cataloging needs **exactly one** of the keys below. If more than one is set, the first match wins: `VISION_API_KEY`, then `OPENROUTER_API_KEY`, then `XAI_API_KEY`.

| Key | Host | Default model |
| --- | --- | --- |
| *(none)* | Demo plate | Bundled example JSON |
| `XAI_API_KEY` | `https://api.x.ai/v1` | `grok-4.7` |
| `OPENROUTER_API_KEY` | `https://openrouter.ai/api/v1` (set automatically) | `x-ai/grok-4.7` |
| `VISION_API_KEY` | `VISION_BASE_URL`, or xAI if that is empty | `VISION_MODEL`, or `grok-4.7` |

`VISION_MODEL` overrides the default model for whichever key wins. `VISION_BASE_URL` overrides the host. Copy `.env.example` for the same table.

Point a phone or webcam at an item and get a catalog card plus JSON: item type, brand or maker, model, markings transcribed as seen, materials, era, condition, size estimate, and what still needs another photo.

Silver Lens is named for its owner, Rich Silver. It is a general item identifier and cataloger, not a silver-only tool. The repo name stays `silver-lens`.

This is a small Next.js (App Router, TypeScript) app. Capture stays in the browser. Identification runs on the server through an OpenAI-compatible chat completions API. There is no database; the session cabinet lives in `sessionStorage` and can be exported as JSON or CSV.

The camera capture and vision-call ideas were adapted from an earlier private camera-scanner prototype. This rewrite drops food, barcode, and unrelated services.

## Quickstart

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

With no API key, the bench runs in **demo plate** mode: it is labeled in the header, and identification returns a bundled example record from `data/demo-identification.json`. Your photo is not sent to a model.

To catalog from a live model, copy `.env.example` to `.env.local` and set a key.

```bash
cp .env.example .env.local
```

Then restart `npm run dev`.

```bash
npm run build
npm run lint
npm test
```

## Catalog presets

The catalog profile lives in [`catalog.config.json`](catalog.config.json). The default preset is `general`. A `silver` preset is included as an example for silver and collectibles, with hallmark and alloy fields.

To switch presets, set `activePreset` in that file, or set `CATALOG_PRESET=silver` in the environment.

To add your own fields, edit the preset in `catalog.config.json`. Each field needs an `id`, `label`, and `kind`:

| kind | JSON shape |
| --- | --- |
| `itemType` | `{ value, category, confidence }` |
| `nullableText` | `{ value, confidence }` |
| `markings` | `[{ transcription, location, confidence }]` |
| `reasonedText` | `{ value, reasoning, confidence }` |
| `notes` | `{ notes, confidence }` |
| `estimate` | `{ range, reasoning, confidence }` |
| `enumGuess` | `{ guess, reasoning, confidence }` plus `options` |

You can also add a whole new preset object under `presets`. The schema, prompt, catalog card, and CSV export follow the active preset. No app code change is required for extra fields.

Field ids must start with a letter and use only letters, numbers, or underscores. These ids are reserved: `preset`, `catalogTitle`, `description`, `tags`, `undetermined`, `overallConfidence`, `notes`, `id`, `capturedAt`, `mode`. Demo mode fills missing custom fields with placeholders so a config edit does not break the demo plate.

## Environment variables

| Variable | Role |
| --- | --- |
| `VISION_API_KEY` | Generic OpenAI-compatible key. Highest precedence. |
| `OPENROUTER_API_KEY` | OpenRouter shortcut. Used when `VISION_API_KEY` is empty. Sets `https://openrouter.ai/api/v1` and default model `x-ai/grok-4.7`. |
| `XAI_API_KEY` | xAI shortcut. Used when the two keys above are empty. Sets `https://api.x.ai/v1` and default model `grok-4.7`. |
| `VISION_BASE_URL` | Optional host override for whichever key wins. |
| `VISION_MODEL` | Optional model override for whichever key wins. |
| `CATALOG_PRESET` | Optional preset id from `catalog.config.json`. Defaults to `general`. |
| `SILVER_LENS_DEMO` | Set to `1` to force the demo plate even if a key is present. |

OpenRouter with only the shortcut:

```bash
OPENROUTER_API_KEY=...
# optional: VISION_MODEL=x-ai/grok-4.7
```

Never commit `.env`, `.env.local`, or any file that holds a real key. `.gitignore` ignores env files and keeps `.env.example`.

## How a reading works

1. Open the loupe (live camera) or upload up to six angles of the **same** item. A front view plus a sharp close-up of labels or markings is the useful pair.
2. The browser posts JPEG data URLs to `POST /api/identify`.
3. The server sends the images to the resolved chat completions host (`/chat/completions`) with a prompt built from the active catalog preset.
4. The model must return JSON. Silver Lens extracts that JSON and validates it against the active preset with Zod. Invalid shapes fail loudly.
5. The catalog card, copyable JSON, and session cabinet update in the browser.

`GET /api/status` reports whether the bench is in demo mode, plus the model, provider label, and active catalog preset. It never returns a key.

## JSON schema

Every successful general-preset reading matches this shape. Confidence values are numbers from 0 to 1. Other presets add or replace fields from `catalog.config.json`.

```json
{
  "preset": "general",
  "catalogTitle": "Glazed ceramic mug with MADE IN JAPAN stamp, brand unread",
  "description": "A handled ceramic mug with a cream glaze.",
  "itemType": { "value": "Mug", "category": "household", "confidence": 0.9 },
  "brandOrMaker": { "value": null, "confidence": 0.16 },
  "modelName": { "value": null, "confidence": 0.14 },
  "markings": [
    { "transcription": "MADE IN JAPAN", "location": "underside of the base", "confidence": 0.81 }
  ],
  "materials": {
    "value": "Glazed ceramic",
    "reasoning": "Fired clay with a glossy glaze. A photo cannot confirm the clay body.",
    "confidence": 0.7
  },
  "era": { "value": "Possibly mid to late 20th century", "confidence": 0.32 },
  "condition": { "notes": "Light utensil marks inside the bowl.", "confidence": 0.58 },
  "sizeEstimate": {
    "range": "About 8–10 cm tall",
    "reasoning": "Typical mug proportions. No ruler is in frame.",
    "confidence": 0.3
  },
  "tags": ["household", "mug", "ceramic"],
  "undetermined": [
    {
      "field": "brandOrMaker",
      "reason": "No maker name or logo is readable.",
      "helpfulPhoto": "A sharp close-up of the full underside."
    }
  ],
  "overallConfidence": 0.52,
  "notes": "Optional clerk note, or null."
}
```

Allowed general `itemType.category` values: `household`, `electronics`, `clothing`, `tool`, `furniture`, `toy`, `collectible`, `document`, `other`, `unknown`.

The silver example preset adds `hallmarks`, `alloyGuess` (`sterling_925`, `coin_silver`, `silverplate_epns`, `800_835`, `unknown`), and `estimatedWeight`.

Markings must be transcribed as seen. The prompt forbids inventing a mark the model cannot read. Low confidence has to stay low. Fields the photos cannot support belong in `undetermined`, with the extra photo that would help.

## Known limits

- Vision models guess. A confident sentence is not a lab result.
- Labels and markings need a sharp, well-lit close-up. Motion blur and glare produce unread marks or wrong transcriptions.
- Photos cannot prove materials, measure size, or replace a hands-on inspection.
- Brand and model names are easy to over-claim. Treat null and low confidence as the honest outcome.
- Size and weight ranges are inferences unless a ruler or scale is in the photo.
- This is a catalog aid, **not an appraisal**.
- Demo mode returns the same example record for every photo. Use it to try the bench, not to identify a real item.
- A public deployment with a vision key lets any caller spend that key's quota. Keep the app private, or put it behind your own access control.
- Demo mode still needs the app server. It does not run from a disconnected browser tab.
- The session cabinet is per browser tab session. Export JSON or CSV if you want to keep a list.

## License

MIT. See [LICENSE](LICENSE).
