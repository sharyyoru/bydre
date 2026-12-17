import { NextRequest, NextResponse } from "next/server"
import { guard, withUsage } from "@/lib/agent-studio/guard"
import { ASSISTANT_MODEL, GatewayError, chat } from "@/lib/agent-studio/gateway"
import { ASSISTANT_SYSTEM } from "@/lib/agent-studio/assistant-prompt"

export const runtime = "nodejs"
export const maxDuration = 120

const MAX_TURNS = 16
const MAX_TEXT = 6000
const MAX_PDF_BYTES = 3.2 * 1024 * 1024 // Vercel caps request bodies at 4.5 MB

type InMsg = { role?: unknown; content?: unknown }

function clean(messages: unknown) {
  if (!Array.isArray(messages)) return []
  return (messages as InMsg[])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-MAX_TURNS)
    .map((m) => ({ role: m.role as "user" | "assistant", content: (m.content as string).slice(0, MAX_TEXT) }))
}

function pdfPart(dataUrl: unknown, name: unknown) {
  if (typeof dataUrl !== "string") return null
  const m = /^data:application\/pdf;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl)
  if (!m) return null
  if ((m[1].length * 3) / 4 > MAX_PDF_BYTES) return "too-big" as const
  const filename = typeof name === "string" && name.trim() ? name.slice(0, 120).replace(/[^\w .()-]/g, "_") : "brochure.pdf"
  return { type: "file" as const, file: { filename, file_data: dataUrl } }
}

export async function POST(req: NextRequest) {
  const g = guard(req)
  if (!g.ok) return g.res

  const body = await req.json().catch(() => ({}))
  const messages = clean(body?.messages)
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return NextResponse.json({ error: "Type a question or what you'd like to make." }, { status: 400 })
  }

  const pdf = pdfPart(body?.pdf, body?.pdfName)
  if (pdf === "too-big") return NextResponse.json({ error: "That PDF is too big. Use one under 3 MB, or a compressed version." }, { status: 400 })

  const context = typeof body?.context === "string" ? body.context.slice(0, 2000) : ""
  const system = context ? `${ASSISTANT_SYSTEM}\n\nWhat the agent has in the Design tab right now:\n${context}` : ASSISTANT_SYSTEM

  const last = messages[messages.length - 1]
  const history = messages.slice(0, -1)
  const lastContent = pdf ? [{ type: "text" as const, text: last.content }, pdf] : last.content

  try {
    const { text } = await chat(req, {
      model: ASSISTANT_MODEL,
      temperature: 0.7,
      maxTokens: 2500,
      messages: [{ role: "system", content: system }, ...history, { role: "user", content: lastContent }],
    })
    if (!text.trim()) return NextResponse.json({ error: "No answer came back. Please try again." }, { status: 502 })
    return withUsage(NextResponse.json({ reply: text.trim() }), g.used)
  } catch (e) {
    const status = e instanceof GatewayError ? e.status : 500
    const message = e instanceof GatewayError ? e.message : "Something went wrong. Please try again."
    return NextResponse.json({ error: message }, { status })
  }
}
