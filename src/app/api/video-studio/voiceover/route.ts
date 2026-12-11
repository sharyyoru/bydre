import { NextRequest, NextResponse } from "next/server"
import { requireWorkspaceMember } from "@/app/api/veo/_helpers"
import { synthesize } from "@/lib/video-studio/elevenlabs"
import { errorResponse } from "../_shared"

export const maxDuration = 60

/** POST — hear a voiceover before rendering. Body: { workspace_id, voice_id, text } */
export async function POST(request: NextRequest) {
  try {
    const { workspace_id, voice_id, text } = (await request.json()) || {}
    if (!workspace_id || !voice_id || !text) {
      return NextResponse.json({ error: "workspace_id, voice_id and text required" }, { status: 400 })
    }
    const auth = await requireWorkspaceMember(workspace_id)
    if ("error" in auth) return auth.error
    const speech = await synthesize(workspace_id, String(voice_id), String(text))
    return NextResponse.json({
      audio: `data:audio/mpeg;base64,${speech.audio.toString("base64")}`,
      duration: speech.duration,
    })
  } catch (err) {
    return errorResponse(err, "Voiceover failed")
  }
}
