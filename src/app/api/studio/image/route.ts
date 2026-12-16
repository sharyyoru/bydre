import { NextRequest, NextResponse } from "next/server"
import { guard, withUsage } from "@/lib/agent-studio/guard"
import { GatewayError, IMAGE_MODEL, chat } from "@/lib/agent-studio/gateway"

export const runtime = "nodejs"
export const maxDuration = 120

const STYLE = `Style: premium Dubai real estate photography, natural light, clean composition, realistic materials,
warm neutral palette (taupe, sand, soft white, deep navy accents). No text, no logos, no watermarks, no people's faces unless asked.
The image must look like a real photo, not an illustration.`

const EDIT_RULES = `Edit the attached photo as asked. Keep the building, layout, rooms, windows and views exactly as they are.
Do not add, remove or move walls, windows, balconies or structures, and do not change the view, because the photo must still show the real property.
Only improve lighting, sky, colour, tidiness, staging or furniture if asked. Do not add any text or logos.`

const ASPECTS: Record<string, string> = {
  portrait: "Portrait 4:5 framing.",
  story: "Tall vertical 9:16 framing.",
  square: "Square 1:1 framing.",
  landscape: "Wide 16:9 framing.",
}

const MAX_IMAGE_CHARS = 6_000_000

export async function POST(req: NextRequest) {
  const g = guard(req)
  if (!g.ok) return g.res

  const body = await req.json().catch(() => ({}))
  const mode = body?.mode === "edit" ? "edit" : "generate"
  const prompt = typeof body?.prompt === "string" ? body.prompt.slice(0, 1500).trim() : ""
  const aspect = ASPECTS[body?.aspect as string] || ASPECTS.portrait
  const image = typeof body?.image === "string" ? body.image : ""

  if (!prompt) return NextResponse.json({ error: "Describe what you want first." }, { status: 400 })
  if (mode === "edit") {
    if (!/^data:image\/(png|jpe?g|webp);base64,/.test(image)) {
      return NextResponse.json({ error: "Upload a photo to edit first." }, { status: 400 })
    }
    if (image.length > MAX_IMAGE_CHARS) {
      return NextResponse.json({ error: "That photo is too large. Try a smaller one." }, { status: 413 })
    }
  }

  const instruction =
    mode === "edit"
      ? `${EDIT_RULES}\n${STYLE}\nRequest: ${prompt}`
      : `Create one image. ${aspect}\n${STYLE}\nRequest: ${prompt}`

  try {
    const { images, text } = await chat(req, {
      model: IMAGE_MODEL,
      image: true,
      messages: [
        {
          role: "user",
          content:
            mode === "edit"
              ? [
                  { type: "text", text: instruction },
                  { type: "image_url", image_url: { url: image } },
                ]
              : instruction,
        },
      ],
    })
    if (!images.length) {
      return NextResponse.json(
        { error: text ? `The AI didn't return an image: ${text.slice(0, 200)}` : "No image came back. Try rewording it." },
        { status: 502 }
      )
    }
    return withUsage(NextResponse.json({ image: images[0] }), g.used)
  } catch (e) {
    const status = e instanceof GatewayError ? e.status : 500
    const message = e instanceof GatewayError ? e.message : "Something went wrong. Please try again."
    return NextResponse.json({ error: message }, { status })
  }
}
