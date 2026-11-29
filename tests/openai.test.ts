import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from "vitest";

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("OpenAI Client Configuration", () => {
  it("rejects a missing API key", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");

    const { getOpenAIClient } = await import("../src/lib/openai");

    expect(() => getOpenAIClient()).toThrow(
      "OpenAI API key is missing."
    );
  });

  it("creates a client when an API key is provided", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-api-key");

    const { getOpenAIClient } = await import("../src/lib/openai");

    const client = getOpenAIClient();

    expect(client).toBeDefined();
    expect(client.responses).toBeDefined();
  });

  it("uses GPT-4o-mini as the default model", async () => {
    vi.stubEnv("OPENAI_MODEL", "");

    const { OPENAI_MODEL } = await import("../src/lib/openai");

    expect(OPENAI_MODEL).toBe("gpt-4o-mini");
  });

  it("uses a model configured through environment variables", async () => {
    vi.stubEnv("OPENAI_MODEL", "custom-test-model");

    const { OPENAI_MODEL } = await import("../src/lib/openai");

    expect(OPENAI_MODEL).toBe("custom-test-model");
  });
});