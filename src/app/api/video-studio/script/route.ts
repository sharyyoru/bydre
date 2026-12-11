import { NextRequest, NextResponse } from "next/server"
import { requireWorkspaceMember } from "@/app/api/veo/_helpers"
import { writeScript } from "@/lib/video-studio/script"
import { errorResponse } from "../_shared"

export const maxDuration = 60

/** POST — draft a voiceover script. Body: { workspace_id, template, title, subtitle?, notes?, agent_name } */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { workspace_id, template, title, subtitle, notes, agent_name } = body || {}
    if (!workspace_id || !title) return NextResponse.json({ error: "workspace_id and title required" }, { status: 400 })
    const auth = await requireWorkspaceMember(workspace_id)
    if ("error" in auth) return auth.error
    const script = await writeScript(workspace_id, {
      template: String(template || "launch"),
      title: String(title).slice(0, 200),
      subtitle: subtitle ? String(subtitle).slice(0, 300) : null,
      notes: notes ? String(notes).slice(0, 2000) : null,
      agentName: String(agent_name || "your DRE agent").slice(0, 100),
    })
    return NextResponse.json({ script })
  } catch (err) {
    return errorResponse(err, "Could not write a script")
  }
}
