const ALLOWED_ORIGIN = "https://ashishkr1616-jpg.github.io";
const MAX_BODY_BYTES = 24_000;
const MAX_MESSAGES = 10;
const MAX_MESSAGE_CHARS = 5_000;
const MAX_TOTAL_CHARS = 16_000;
const PER_IP_LIMIT = 20;
const PER_IP_WINDOW_MS = 60 * 60 * 1000;
const GLOBAL_DAILY_LIMIT = 100;
const GLOBAL_WINDOW_MS = 24 * 60 * 60 * 1000;

function cors(origin) {
  return {
    "Access-Control-Allow-Origin": origin === ALLOWED_ORIGIN ? ALLOWED_ORIGIN : "null",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}
function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors(origin), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (origin !== ALLOWED_ORIGIN) return json({ error: "Origin not allowed." }, 403, origin);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
    if (request.method !== "POST") return json({ error: "Method not allowed." }, 405, origin);
    if (!env.OPENROUTER_API_KEY) return json({ error: "AI service is not configured yet." }, 503, origin);
    const declaredLength = Number(request.headers.get("Content-Length") || 0);
    if (declaredLength > MAX_BODY_BYTES) return json({ error: "Request is too large." }, 413, origin);

    let body;
    try {
      const raw = await request.text();
      if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) return json({ error: "Request is too large." }, 413, origin);
      body = JSON.parse(raw);
    } catch {
      return json({ error: "Invalid JSON request." }, 400, origin);
    }
    const messages = body?.messages;
    const system = typeof body?.system === "string" ? body.system : "";
    if (!Array.isArray(messages) || messages.length < 1 || messages.length > MAX_MESSAGES ||
        !system || system.length > 12_000) {
      return json({ error: "Invalid conversation payload." }, 400, origin);
    }
    let total = system.length;
    for (const item of messages) {
      if (!item || !["user", "assistant"].includes(item.role) ||
          typeof item.content !== "string" || !item.content.trim() ||
          item.content.length > MAX_MESSAGE_CHARS) {
        return json({ error: "Invalid message." }, 400, origin);
      }
      total += item.content.length;
    }
    if (total > MAX_TOTAL_CHARS || messages[messages.length - 1].role !== "user") {
      return json({ error: "Conversation exceeds the allowed size." }, 400, origin);
    }

    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const ipLimiter = env.RATE_LIMITER.get(env.RATE_LIMITER.idFromName("ip:" + ip));
    const ipLimitResponse = await ipLimiter.fetch(`https://rate-limit/check?limit=${PER_IP_LIMIT}&windowMs=${PER_IP_WINDOW_MS}`);
    if (ipLimitResponse.status === 429) return json({ error: "This network has reached its hourly AI limit. Please try again later." }, 429, origin);
    const globalLimiter = env.RATE_LIMITER.get(env.RATE_LIMITER.idFromName("global-daily"));
    const globalLimitResponse = await globalLimiter.fetch(`https://rate-limit/check?limit=${GLOBAL_DAILY_LIMIT}&windowMs=${GLOBAL_WINDOW_MS}`);
    if (globalLimitResponse.status === 429) return json({ error: "The shared daily AI capacity has been reached. Please try again tomorrow." }, 429, origin);

    const model = env.OPENROUTER_MODEL || "openrouter/free";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35_000);
    try {
      const upstream = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Authorization": `Bearer ${env.OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": ALLOWED_ORIGIN,
          "X-Title": "Urban Air Quality Assistant",
        },
        body: JSON.stringify({
          model,
          temperature: 0.4,
          max_tokens: 800,
          messages: [{ role: "system", content: system }, ...messages],
        }),
      });
      let data;
      try { data = await upstream.json(); } catch { return json({ error: "AI provider returned an unreadable response." }, 502, origin); }
      if (!upstream.ok) {
        const status = upstream.status === 429 ? 429 : 502;
        return json({ error: status === 429 ? "AI provider quota or rate limit reached. Please retry later." : "AI provider request failed. Please retry later." }, status, origin);
      }
      // OpenRouter may return an HTTP 200 with a per-choice error (for example,
      // when a free model has no available provider). Check it before reading content.
      const choice = data?.choices?.[0];
      if (data?.error || choice?.error) {
        const providerCode = Number(choice?.error?.code || data?.error?.code || 0);
        const status = providerCode === 429 ? 429 : 502;
        return json({
          error: status === 429
            ? "The AI provider is temporarily rate-limited. Please try again shortly."
            : "The selected AI model is temporarily unavailable. Please try again shortly."
        }, status, origin);
      }
      const content = choice?.message?.content;
      const reply = typeof content === "string"
        ? content
        : Array.isArray(content)
          ? content.filter(part => part && part.type === "text" && typeof part.text === "string").map(part => part.text).join("\\n")
          : "";
      if (!reply.trim()) {
        return json({ error: "The AI model returned no text. Please retry; the free provider may be temporarily unavailable." }, 502, origin);
      }
      return json({ reply: reply.trim() }, 200, origin);
    } catch (error) {
      const timedOut = error?.name === "AbortError";
      return json({ error: timedOut ? "AI request timed out. Please try again." : "AI service is temporarily unavailable." }, 502, origin);
    } finally {
      clearTimeout(timeout);
    }
  },
};

export class RateLimiter {
  constructor(state) {
    this.state = state;
  }
  async fetch(request) {
    const url = new URL(request.url);
    const limit = Math.max(1, Math.min(10_000, Number(url.searchParams.get("limit")) || PER_IP_LIMIT));
    const windowMs = Math.max(60_000, Math.min(7 * 24 * 60 * 60 * 1000, Number(url.searchParams.get("windowMs")) || PER_IP_WINDOW_MS));
    const now = Date.now();
    const result = await this.state.storage.transaction(async txn => {
      const current = await txn.get("window");
      if (!current || now - current.startedAt >= windowMs) {
        await txn.put("window", { startedAt: now, count: 1 });
        return { allowed: true };
      }
      if (current.count >= limit) return { allowed: false };
      current.count += 1;
      await txn.put("window", current);
      return { allowed: true };
    });
    return new Response(null, { status: result.allowed ? 204 : 429 });
  }
}
