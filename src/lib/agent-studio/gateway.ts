import type { NextRequest } from "next/server"

// Server-side only. Calls Vercel AI Gateway (OpenAI-compatible) so no API key reaches the browser.
const BASE = "https://ai-gateway.vercel.sh/v1"

export const TEXT_MODEL = process.env.STUDIO_TEXT_MODEL || "google/gemini-2.5-flash"
export const IMAGE_MODEL = process.env.STUDIO_IMAGE_MODEL || "google/gemini-2.5-flash-image"
export const ASSISTANT_MODEL = process.env.STUDIO_ASSISTANT_MODEL || "anthropic/claude-sonnet-5"

function token(req: NextRequest) {
  return (
    process.env.AI_GATEWAY_API_KEY ||
    req.headers.get("x-vercel-oidc-token") ||
    process.env.VERCEL_OIDC_TOKEN ||
    ""
  )
}

type Part =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } }
  | { type: "file"; file: { filename: string; file_data: string } }

type Message = { role: "system" | "user" | "assistant"; content: string | Part[] }

type ChatResult = {
  text: string
  images: string[]
}

export class GatewayError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export async function chat(
  req: NextRequest,
  opts: { model: string; messages: Message[]; image?: boolean; temperature?: number; maxTokens?: number }
): Promise<ChatResult> {
  const key = token(req)
  if (!key) throw new GatewayError("AI is not switched on for this site yet.", 503)

  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: opts.model,
      messages: opts.messages,
      stream: false,
      ...(opts.image ? { modalities: ["text", "image"] } : {}),
      ...(typeof opts.temperature === "number" ? { temperature: opts.temperature } : {}),
      ...(typeof opts.maxTokens === "number" ? { max_tokens: opts.maxTokens } : {}),
    }),
  })

  if (!res.ok) {
    const body = await res.text().catch(() => "")
    console.error("[studio] gateway error", res.status, body.slice(0, 500))
    if (res.status === 402) throw new GatewayError("AI credits have run out. Ask the marketing team to top up.", 402)
    if (res.status === 403 && /free tier/i.test(body))
      throw new GatewayError("AI isn't active yet: the site's AI credit needs a top-up. Ask the marketing team.", 503)
    if (res.status === 401 || res.status === 403) throw new GatewayError("AI is not switched on for this site yet.", 503)
    throw new GatewayError("The AI service is busy. Please try again in a moment.", 502)
  }

  const json = await res.json()
  const message = json?.choices?.[0]?.message ?? {}
  const text = typeof message.content === "string" ? message.content : ""
  const images: string[] = Array.isArray(message.images)
    ? message.images.map((i: { image_url?: { url?: string } }) => i?.image_url?.url).filter(Boolean)
    : []
  return { text, images }
}
