import { env, isRealKey } from "../env";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

/** All three providers expose an OpenAI-compatible /chat/completions endpoint with a free tier. */
function provider() {
  switch (env.llmProvider) {
    case "groq": return isRealKey(env.groqKey) ? { name: "groq", url: "https://api.groq.com/openai/v1", key: env.groqKey, model: env.groqModel } : null;
    case "openrouter": return isRealKey(env.openrouterKey) ? { name: "openrouter", url: "https://openrouter.ai/api/v1", key: env.openrouterKey, model: env.openrouterModel } : null;
    case "gemini": return isRealKey(env.geminiKey) ? { name: "gemini", url: "https://generativelanguage.googleapis.com/v1beta/openai", key: env.geminiKey, model: env.geminiModel } : null;
    default: return null;
  }
}

export const llmStatus = () => { const p = provider(); return p ? `${p.name}:${p.model}` : "mock"; };

export async function complete(
  messages: ChatMessage[],
  opts: { json?: boolean; temperature?: number; maxTokens?: number; mock: () => string },
): Promise<string> {
  const p = provider();
  if (!p) return opts.mock();
  const reasoning = /gpt-oss|qwen3|deepseek-r1/i.test(p.model);
  try {
    const res = await fetch(`${p.url}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${p.key}` },
      body: JSON.stringify({
        model: p.model, messages,
        temperature: opts.temperature ?? 0.7,
        // reasoning models (gpt-oss, qwen3) spend tokens thinking first: keep it short and leave room for the answer
        max_tokens: (opts.maxTokens ?? 400) + (reasoning ? 400 : 0),
        ...(reasoning && p.model.includes("gpt-oss") ? { reasoning_effort: "low" } : {}),
        ...(reasoning && p.model.includes("qwen") ? { reasoning_format: "hidden" } : {}),
        ...(opts.json ? { response_format: { type: "json_object" } } : {}),
      }),
    });
    if (!res.ok) throw new Error(`${p.name} ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data = await res.json();
    // safety net: drop any <think>...</think> block a reasoning model might leave in the content
    const text = String(data.choices?.[0]?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    return text || opts.mock();
  } catch (e) {
    console.error("[llm] falling back to mock:", (e as Error).message);
    return opts.mock();
  }
}

export function parseJson<T>(text: string, fallback: T): T {
  try { return JSON.parse(text) as T; } catch { /* try to extract a JSON object */ }
  const m = text.match(/\{[\s\S]*\}/);
  if (m) try { return JSON.parse(m[0]) as T; } catch { /* ignore */ }
  return fallback;
}
