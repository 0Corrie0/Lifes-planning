import Anthropic from "@anthropic-ai/sdk";

// The scan proxy. The browser sends a photo and the list of ingredients MixMind
// knows about; this returns the subset it can actually see on the shelf.
//
// The API key lives in Cloudflare's secret store (`wrangler secret put
// ANTHROPIC_API_KEY`) and never reaches the browser.

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;   // ~5MB decoded; phone photos land well under
const MAX_KNOWN = 500;

const SCHEMA = {
  type: "object",
  properties: {
    bottles: {
      type: "array",
      items: { type: "string" },
      description: "Ingredient names copied verbatim from the supplied list.",
    },
  },
  required: ["bottles"],
  additionalProperties: false,
};

function corsHeaders(env, request) {
  const allowed = (env.ALLOWED_ORIGIN || "*").split(",").map(s => s.trim());
  const origin = request.headers.get("Origin") || "";
  const allow = allowed.includes("*") ? "*"
    : allowed.includes(origin) ? origin
    : allowed[0] || "";
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

const json = (body, status, headers) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });

export default {
  async fetch(request, env) {
    const cors = corsHeaders(env, request);

    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "POST") return json({ error: "POST only" }, 405, cors);
    if (!env.ANTHROPIC_API_KEY) {
      return json({ error: "The reader is not configured yet." }, 500, cors);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "Bad request." }, 400, cors);
    }

    const { image, media_type: mediaType, known } = body || {};
    if (typeof image !== "string" || !image) {
      return json({ error: "No image supplied." }, 400, cors);
    }
    if (image.length * 0.75 > MAX_IMAGE_BYTES) {
      return json({ error: "That photo is too large. Try a smaller one." }, 413, cors);
    }
    if (!Array.isArray(known) || known.length === 0 || known.length > MAX_KNOWN) {
      return json({ error: "Bad request." }, 400, cors);
    }

    const allowed = new Set(known.filter(k => typeof k === "string"));
    const type = ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(mediaType)
      ? mediaType
      : "image/jpeg";

    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

    const prompt = `You are looking at a photograph of someone's drinks shelf.

Identify every alcoholic bottle, liqueur, mixer, syrup and bitters you can read from the labels, then map each one to the closest entry in this list:

${[...allowed].join(", ")}

Rules:
- Only include an entry if you can see evidence for it in the image. Do not guess at what a home bar usually contains.
- If a bottle is clearly a spirit but the brand is unreadable, map it by category — a clear bottle labelled gin maps to "Gin".
- If nothing in the list fits a bottle you can see, leave it out.
- Copy names verbatim from the list. Do not invent variations.`;

    try {
      const message = await client.messages.create({
        model: "claude-opus-5",
        max_tokens: 2048,
        output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
        messages: [{
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: type, data: image } },
            { type: "text", text: prompt },
          ],
        }],
      });

      if (message.stop_reason === "refusal") {
        return json({ bottles: [], error: "The reader declined that image." }, 200, cors);
      }

      const text = message.content.filter(b => b.type === "text").map(b => b.text).join("");
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        return json({ error: "The reader returned something unreadable." }, 502, cors);
      }

      // Never trust the model to have stayed inside the list.
      const bottles = [...new Set(
        (Array.isArray(parsed.bottles) ? parsed.bottles : []).filter(b => allowed.has(b))
      )];

      return json({ bottles }, 200, cors);
    } catch (err) {
      const status = err?.status;
      if (status === 429) return json({ error: "The reader is busy. Try again shortly." }, 429, cors);
      if (status === 401) return json({ error: "The reader is not configured correctly." }, 500, cors);
      return json({ error: "The reader could not process that photo." }, 502, cors);
    }
  },
};
