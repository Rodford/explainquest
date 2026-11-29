import OpenAI from "openai";

// Initialize the OpenAI client using the environment API key.
export function getOpenAIClient() {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new Error("OpenAI API key is missing.");
  }

  return new OpenAI({
    apiKey,
  });
}

export const OPENAI_MODEL =
  process.env.OPENAI_MODEL || "gpt-4o-mini";