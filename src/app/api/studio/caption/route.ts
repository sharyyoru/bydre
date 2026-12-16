import { NextRequest, NextResponse } from "next/server"
import { guard, withUsage } from "@/lib/agent-studio/guard"
import { GatewayError, TEXT_MODEL, chat } from "@/lib/agent-studio/gateway"

export const runtime = "nodejs"
export const maxDuration = 60

const VOICE = `You write social media captions for DRE Real Estate (drehomes.com), a Dubai real estate brokerage.
Brand voice: confident, warm and premium. Plain, elegant English. No hype words like "insane" or "crazy deal", no ALL CAPS, at most two emojis.
Taglines you may use sparingly: "Find your DREam address in Dubai" and "Built on trust. Defined by excellence."
Never invent prices, returns, guarantees, handover dates or payment plans. Only use facts the agent gives you.
Never promise rental yields or capital growth. UAE advertising rules apply: real estate ads must not mislead.
End with a short call to action to contact the agent, then a line of 8 to 12 relevant hashtags (#DubaiRealEstate #DREHomes etc).`

const LIMIT = 1200

function clip(v: unknown) {
  return typeof v === "string" ? v.slice(0, LIMIT) : ""
}

export async function POST(req: NextRequest) {
  const g = guard(req)
  if (!g.ok) return g.res

  const body = await req.json().catch(() => ({}))
  const facts = clip(body?.facts)
  const kind = clip(body?.kind) || "listing post"
  const platform = clip(body?.platform) || "Instagram"
  const language = body?.language === "ar" ? "ar" : body?.language === "both" ? "both" : "en"
  const agent = clip(body?.agent)
  if (!facts.trim()) return NextResponse.json({ error: "Add a few details first, like the project, location and price." }, { status: 400 })

  const langLine =
    language === "ar"
      ? "Write the caption in Modern Standard Arabic suitable for Gulf readers. Hashtags may mix Arabic and English."
      : language === "both"
        ? "Write the caption in English, then the same caption in Modern Standard Arabic below it, then one shared hashtag line."
        : "Write the caption in English."

  try {
    const { text } = await chat(req, {
      model: TEXT_MODEL,
      temperature: 0.8,
      messages: [
        { role: "system", content: VOICE },
        {
          role: "user",
          content: `Write a ${platform} caption for a ${kind}.\n${langLine}\nAgent: ${agent || "(not given)"}\nDetails from the agent:\n${facts}\n\nReturn only the caption text.`,
        },
      ],
    })
    if (!text.trim()) return NextResponse.json({ error: "No caption came back. Please try again." }, { status: 502 })
    return withUsage(NextResponse.json({ caption: text.trim() }), g.used)
  } catch (e) {
    const status = e instanceof GatewayError ? e.status : 500
    const message = e instanceof GatewayError ? e.message : "Something went wrong. Please try again."
    return NextResponse.json({ error: message }, { status })
  }
}
