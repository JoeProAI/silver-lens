import { getActivePreset, publicCatalogStatus } from "./catalog";
import { readVisionConfig, type VisionConfig } from "./config";
import { DEMO_NOTICE, getDemoIdentification } from "./demo";
import { assertImagePayload } from "./images";
import { buildSystemPrompt, buildUserPrompt } from "./prompt";
import {
  formatZodError,
  parseIdentificationFromModelText,
  type CatalogIdentification,
} from "./schema";
import { ZodError } from "zod";

export type IdentifyMode = "demo" | "live";

export type IdentifySuccess = {
  ok: true;
  mode: IdentifyMode;
  model: string | null;
  provider: string;
  notice: string | null;
  preset: ReturnType<typeof publicCatalogStatus>;
  result: CatalogIdentification;
};

export type IdentifyFailure = {
  ok: false;
  error: string;
  status: number;
};

export type IdentifyResponse = IdentifySuccess | IdentifyFailure;

type ChatCompletionsResponse = {
  choices?: Array<{
    message?: {
      content?: unknown;
    };
  }>;
  error?: {
    message?: string;
  };
};

function contentToText(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part) {
          const text = (part as { text?: unknown }).text;
          return typeof text === "string" ? text : "";
        }
        return "";
      })
      .join("");
  }
  return "";
}

export async function callVisionModel(
  images: string[],
  config: VisionConfig,
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  if (!config.apiKey) {
    throw new Error("No vision API key is configured.");
  }

  const { id, preset } = getActivePreset(env);
  const endpoint = `${config.baseUrl}/chat/completions`;
  const userContent: Array<Record<string, unknown>> = [
    { type: "text", text: buildUserPrompt(images.length, preset) },
    ...images.map((url) => ({
      type: "image_url",
      image_url: { url, detail: "high" },
    })),
  ];

  const response = await fetchImpl(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      temperature: 0.1,
      max_tokens: 2200,
      messages: [
        { role: "system", content: buildSystemPrompt(id, preset) },
        { role: "user", content: userContent },
      ],
    }),
  });

  const payload = (await response.json().catch(() => null)) as ChatCompletionsResponse | null;

  if (!response.ok) {
    const detail = payload?.error?.message || `HTTP ${response.status}`;
    throw new Error(`Vision request failed: ${detail}`);
  }

  const text = contentToText(payload?.choices?.[0]?.message?.content);
  if (!text.trim()) {
    throw new Error("The vision model returned no catalog text.");
  }
  return text;
}

export async function identifyItem(
  images: unknown,
  options?: {
    env?: Record<string, string | undefined>;
    fetchImpl?: typeof fetch;
    forceDemo?: boolean;
  },
): Promise<IdentifyResponse> {
  let parsedImages: string[];
  try {
    parsedImages = assertImagePayload(images);
  } catch (error) {
    return {
      ok: false,
      status: 400,
      error: error instanceof Error ? error.message : "Invalid photo payload.",
    };
  }

  const env = options?.env ?? process.env;
  const config = readVisionConfig(env);
  const useDemo = Boolean(options?.forceDemo) || config.demo;
  const preset = publicCatalogStatus(env);

  if (useDemo) {
    try {
      return {
        ok: true,
        mode: "demo",
        model: null,
        provider: "Demo plate",
        notice: DEMO_NOTICE,
        preset,
        result: getDemoIdentification(env),
      };
    } catch (error) {
      return {
        ok: false,
        status: 500,
        error: error instanceof Error ? error.message : "The demo plate could not be loaded.",
      };
    }
  }

  try {
    const raw = await callVisionModel(parsedImages, config, env, options?.fetchImpl ?? fetch);
    const result = parseIdentificationFromModelText(raw, env);
    return {
      ok: true,
      mode: "live",
      model: config.model,
      provider: config.providerLabel,
      notice: null,
      preset,
      result,
    };
  } catch (error) {
    if (error instanceof ZodError) {
      return {
        ok: false,
        status: 502,
        error: `The model JSON did not match the catalog schema. ${formatZodError(error)}`,
      };
    }
    return {
      ok: false,
      status: 502,
      error: error instanceof Error ? error.message : "Identification failed.",
    };
  }
}
