// Provider-flexible, server-side LLM caller. No SDK dependency (uses fetch).
// Uses whichever key is present: ANTHROPIC_API_KEY or OPENAI_API_KEY.
// Override the model with LLM_MODEL.

export type LLMMessage = { role: "user" | "assistant"; content: string };

export function hasLLM(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY);
}

export function llmProvider(): "anthropic" | "openai" | "none" {
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  if (process.env.OPENAI_API_KEY) return "openai";
  return "none";
}

export async function callLLM(opts: {
  system: string;
  messages: LLMMessage[];
  maxTokens?: number;
  temperature?: number;
}): Promise<string> {
  const provider = llmProvider();
  const maxTokens = opts.maxTokens ?? 2000;
  const temperature = opts.temperature ?? 0.7;

  if (provider === "anthropic") {
    const model = process.env.LLM_MODEL || "claude-3-5-sonnet-latest";
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY as string,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        temperature,
        system: opts.system,
        messages: opts.messages.map((m) => ({ role: m.role, content: m.content })),
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`Anthropic error ${res.status}: ${t.slice(0, 300)}`);
    }
    const data = await res.json();
    return (data?.content?.[0]?.text ?? "").trim();
  }

  if (provider === "openai") {
    const model = process.env.LLM_MODEL || "gpt-4o-mini";
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${process.env.OPENAI_API_KEY as string}`,
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        temperature,
        messages: [
          { role: "system", content: opts.system },
          ...opts.messages.map((m) => ({ role: m.role, content: m.content })),
        ],
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`OpenAI error ${res.status}: ${t.slice(0, 300)}`);
    }
    const data = await res.json();
    return (data?.choices?.[0]?.message?.content ?? "").trim();
  }

  throw new Error("NO_LLM_KEY");
}

// Pull a JSON object/array out of a model reply, tolerating code fences and stray prose.
export function extractJSON<T = unknown>(text: string): T {
  let s = text.trim();
  // strip ```json ... ``` fences
  s = s.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  const firstBrace = Math.min(
    ...[s.indexOf("{"), s.indexOf("[")].filter((i) => i >= 0),
  );
  const lastBrace = Math.max(s.lastIndexOf("}"), s.lastIndexOf("]"));
  if (Number.isFinite(firstBrace) && lastBrace > firstBrace) {
    s = s.slice(firstBrace, lastBrace + 1);
  }
  return JSON.parse(s) as T;
}
