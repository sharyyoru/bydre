import { NextRequest, NextResponse } from "next/server"
import { requireWorkspaceMember } from "@/app/api/veo/_helpers"
import { listVoices } from "@/lib/video-studio/elevenlabs"
import { errorResponse } from "../_shared"

/** GET — voices on the workspace's ElevenLabs account. */
export async function GET(request: NextRequest) {
  const workspaceId = request.nextUrl.searchParams.get("workspace_id")
  if (!workspaceId) return NextResponse.json({ error: "workspace_id required" }, { status: 400 })
  const auth = await requireWorkspaceMember(workspaceId)
  if ("error" in auth) return auth.error
  try {
    return NextResponse.json({ voices: await listVoices(workspaceId) })
  } catch (err) {
    return errorResponse(err, "Could not load voices")
  }
}
