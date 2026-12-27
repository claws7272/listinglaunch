import { NextResponse } from "next/server";
import { hasLLM, llmProvider } from "@/lib/llm";

export async function GET() {
  return NextResponse.json({ ai: hasLLM(), provider: llmProvider() });
}
