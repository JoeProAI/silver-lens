import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { publicVisionStatus, readVisionConfig } from "../lib/config.ts";
import { getDemoIdentification } from "../lib/demo.ts";
import { identifyItem } from "../lib/identify.ts";

const TINY_JPEG =
  "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";

describe("demo mode path", () => {
  it("enters demo mode when no API key is set", () => {
    const config = readVisionConfig({});
    assert.equal(config.demo, true);
    assert.equal(config.apiKey, null);
    assert.equal(publicVisionStatus({}).demo, true);
  });

  it("uses xAI defaults when only XAI_API_KEY is present", () => {
    const config = readVisionConfig({ XAI_API_KEY: "test-key-not-real" });
    assert.equal(config.demo, false);
    assert.equal(config.model, "grok-4.7");
    assert.equal(config.baseUrl, "https://api.x.ai/v1");
  });

  it("uses the OpenRouter shortcut with automatic host and model", () => {
    const config = readVisionConfig({ OPENROUTER_API_KEY: "or-key-not-real" });
    assert.equal(config.demo, false);
    assert.equal(config.apiKey, "or-key-not-real");
    assert.equal(config.baseUrl, "https://openrouter.ai/api/v1");
    assert.equal(config.model, "x-ai/grok-4.7");
    assert.equal(config.providerLabel, "OpenRouter");
  });

  it("lets VISION_MODEL override the OpenRouter default", () => {
    const config = readVisionConfig({
      OPENROUTER_API_KEY: "or-key-not-real",
      VISION_MODEL: "google/gemini-2.5-flash",
    });
    assert.equal(config.baseUrl, "https://openrouter.ai/api/v1");
    assert.equal(config.model, "google/gemini-2.5-flash");
  });

  it("prefers VISION_API_KEY over the OpenRouter and xAI shortcuts", () => {
    const config = readVisionConfig({
      XAI_API_KEY: "xai-key",
      OPENROUTER_API_KEY: "or-shortcut",
      VISION_API_KEY: "generic-key",
      VISION_BASE_URL: "https://openrouter.ai/api/v1",
      VISION_MODEL: "x-ai/grok-4.7",
    });
    assert.equal(config.apiKey, "generic-key");
    assert.equal(config.baseUrl, "https://openrouter.ai/api/v1");
    assert.equal(config.model, "x-ai/grok-4.7");
    assert.equal(config.providerLabel, "OpenRouter");
  });

  it("prefers OPENROUTER_API_KEY over XAI_API_KEY when both shortcuts are set", () => {
    const config = readVisionConfig({
      XAI_API_KEY: "xai-key",
      OPENROUTER_API_KEY: "or-shortcut",
    });
    assert.equal(config.apiKey, "or-shortcut");
    assert.equal(config.baseUrl, "https://openrouter.ai/api/v1");
    assert.equal(config.model, "x-ai/grok-4.7");
  });

  it("returns the bundled example without calling fetch", async () => {
    let called = false;
    const outcome = await identifyItem([TINY_JPEG], {
      env: {},
      fetchImpl: async () => {
        called = true;
        throw new Error("fetch should not run in demo mode");
      },
    });

    assert.equal(called, false);
    assert.equal(outcome.ok, true);
    if (outcome.ok) {
      assert.equal(outcome.mode, "demo");
      assert.equal(outcome.result.catalogTitle, getDemoIdentification({}).catalogTitle);
      assert.equal(outcome.result.preset, "general");
      assert.match(outcome.notice ?? "", /Demo plate/);
    }
  });

  it("rejects an empty image list before demo or live work", async () => {
    const outcome = await identifyItem([], { env: {} });
    assert.equal(outcome.ok, false);
    if (!outcome.ok) {
      assert.equal(outcome.status, 400);
    }
  });
});
