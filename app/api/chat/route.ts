import { NextResponse } from "next/server";
import { ATLAS_SYSTEM } from "@/lib/atlas";
import { callLLM, extractJSON, hasLLM, LLMMessage } from "@/lib/llm";

export const maxDuration = 60;

const COLLECT_INSTRUCTIONS = `You are running the intake conversation. Collect what you need to plan the campaign, asking ONE short, warm question at a time.

Track everything you learn in a "collected" object with these keys (fill what you know, leave the rest blank):
address, area, price, beds, baths, propertyType, features, buyer, goal, days (a number), channels (an array using only "Facebook","Instagram","Email").
Infer "area" from the address if the agent gives a full address. Default days to 14 and channels to all three only if the agent says "whatever you think" or similar.

You have enough to build once you have: a location (address or area), price, beds, baths, property type, at least one standout feature, the goal, days, and channels. When you have enough, set done=true and make the reply a short wrap-up like "Perfect — building your campaign now."

ALWAYS respond with ONLY a JSON object, no other text:
{"reply": "<your next message to the agent>", "collected": { ...everything you know so far... }, "done": <true|false>}`;

export async function POST(req: Request) {
  if (!hasLLM()) {
    return NextResponse.json({ error: "no_ai" }, { status: 503 });
  }
  let messages: LLMMessage[] = [];
  let collected: Record<string, unknown> = {};
  try {
    const body = await req.json();
    messages = Array.isArray(body.messages) ? body.messages : [];
    collected = body.collected || {};
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }

  const convo: LLMMessage[] = [
    {
      role: "user",
      content: `${COLLECT_INSTRUCTIONS}\n\nSo far collected: ${JSON.stringify(collected)}\n\nConversation so far follows. Produce the next JSON turn.`,
    },
    ...messages,
  ];

  try {
    const text = await callLLM({
      system: ATLAS_SYSTEM,
      messages: convo,
      maxTokens: 900,
      temperature: 0.6,
    });
    const parsed = extractJSON<{ reply: string; collected: Record<string, unknown>; done: boolean }>(text);
    return NextResponse.json({
      reply: String(parsed.reply ?? "").trim() || "Tell me a bit more about the listing.",
      collected: parsed.collected ?? collected,
      done: Boolean(parsed.done),
    });
  } catch (e) {
    return NextResponse.json({
      reply: "Got it. What else should I know about the listing?",
      collected,
      done: false,
      detail: String(e).slice(0, 200),
    });
  }
}
