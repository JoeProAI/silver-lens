export const DEFAULT_XAI_BASE_URL = "https://api.x.ai/v1";
export const DEFAULT_OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";
export const DEFAULT_XAI_MODEL = "grok-4.7";
export const DEFAULT_OPENROUTER_MODEL = "x-ai/grok-4.7";
export const DEFAULT_VISION_MODEL = DEFAULT_XAI_MODEL;

export type VisionConfig = {
  apiKey: string | null;
  baseUrl: string;
  model: string;
  demo: boolean;
  providerLabel: string;
};

function trimSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

function firstKey(...values: Array<string | undefined>): string {
  for (const value of values) {
    const trimmed = value?.trim() || "";
    if (trimmed) return trimmed;
  }
  return "";
}

/**
 * Key precedence, first match wins:
 * 1. VISION_API_KEY
 * 2. OPENROUTER_API_KEY
 * 3. XAI_API_KEY
 * 4. none → demo mode
 *
 * Only one key is required. VISION_BASE_URL and VISION_MODEL always override
 * the host and model chosen by the winning key.
 */
export function readVisionConfig(
  env: Record<string, string | undefined> = process.env,
): VisionConfig {
  const forcedDemo = env.SILVER_LENS_DEMO === "1" || env.SILVER_LENS_DEMO === "true";
  const visionKey = env.VISION_API_KEY?.trim() || "";
  const openRouterKey = env.OPENROUTER_API_KEY?.trim() || "";
  const xaiKey = env.XAI_API_KEY?.trim() || "";
  const apiKey = firstKey(visionKey, openRouterKey, xaiKey) || null;

  const usingOpenRouterShortcut = !visionKey && Boolean(openRouterKey);
  const defaultBase = usingOpenRouterShortcut
    ? DEFAULT_OPENROUTER_BASE_URL
    : DEFAULT_XAI_BASE_URL;
  const defaultModel = usingOpenRouterShortcut
    ? DEFAULT_OPENROUTER_MODEL
    : DEFAULT_XAI_MODEL;

  const baseUrl = trimSlash(env.VISION_BASE_URL?.trim() || defaultBase);
  const model = env.VISION_MODEL?.trim() || defaultModel;
  const demo = forcedDemo || !apiKey;

  let providerLabel = "xAI";
  if (baseUrl.includes("openrouter.ai") || usingOpenRouterShortcut) {
    providerLabel = "OpenRouter";
  } else if (!baseUrl.includes("api.x.ai") && !baseUrl.includes("api.grok.com")) {
    providerLabel = "OpenAI-compatible host";
  }

  return {
    apiKey: demo ? null : apiKey,
    baseUrl,
    model,
    demo,
    providerLabel: demo ? "Demo plate" : providerLabel,
  };
}

export function publicVisionStatus(
  env: Record<string, string | undefined> = process.env,
) {
  const config = readVisionConfig(env);
  return {
    demo: config.demo,
    model: config.demo ? null : config.model,
    provider: config.providerLabel,
    baseUrl: config.demo ? null : config.baseUrl,
  };
}
