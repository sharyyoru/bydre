import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { requireWorkspaceMember } from "@/app/api/veo/_helpers"
import { startRender } from "@/lib/video-studio/jobs"
import { assertOwnPath } from "@/lib/video-studio/storage"
import { ASPECT_SIZES, AspectRatio, JobInputs, VIDEO_TEMPLATES, VideoStudioError, VideoStudioJob } from "@/lib/video-studio/types"
import { errorResponse } from "../_shared"
import { toView } from "./_view"

export const maxDuration = 60

/** GET — the signed-in agent's videos (admins can pass all=1 to see everyone's). */
export async function GET(request: NextRequest) {
  const workspaceId = request.nextUrl.searchParams.get("workspace_id")
  if (!workspaceId) return NextResponse.json({ error: "workspace_id required" }, { status: 400 })
  const auth = await requireWorkspaceMember(workspaceId)
  if ("error" in auth) return auth.error

  const supabase = await createClient()
  let query = supabase
    .from("video_studio_jobs")
    .select("*")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false })
    .limit(50)
  if (!(auth.role === "admin" && request.nextUrl.searchParams.get("all") === "1")) query = query.eq("created_by", auth.userId)
  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const jobs = await Promise.all(((data || []) as VideoStudioJob[]).map(toView))
  return NextResponse.json({ jobs })
}

const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null)

/**
 * POST — create a video and send it to the renderer. The response comes back once
 * rendering has started; the browser then polls /api/video-studio/jobs/[id].
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const workspaceId = str(body?.workspace_id, 100)
    if (!workspaceId) return NextResponse.json({ error: "workspace_id required" }, { status: 400 })
    const auth = await requireWorkspaceMember(workspaceId)
    if ("error" in auth) return auth.error

    const mode = body.mode === "upload" ? "upload" : "template"
    const title = str(body.title, 120)
    const agentName = str(body.agent_name, 100)
    const permit = str(body.permit_number, 40)
    const qrPath = str(body.qr_path, 400)
    if (!title) throw new VideoStudioError("Add a headline", 400, "invalid")
    if (!agentName) throw new VideoStudioError("Add the agent's name", 400, "invalid")
    if (!permit) throw new VideoStudioError("Add the DLD advertising permit number", 400, "invalid")
    if (!qrPath) throw new VideoStudioError("Upload the permit's QR code", 400, "invalid")
    const aspect = (Object.keys(ASPECT_SIZES).includes(body.aspect_ratio) ? body.aspect_ratio : "9:16") as AspectRatio
    const template = mode === "template" ? VIDEO_TEMPLATES.find((t) => t.id === body.template)?.id || VIDEO_TEMPLATES[0].id : null

    const raw = (body.inputs || {}) as JobInputs
    const paths = (v: unknown, max: number) => (Array.isArray(v) ? v.filter((p): p is string => typeof p === "string").slice(0, max) : [])
    const inputs: JobInputs = {
      photos: paths(raw.photos, 15),
      clips: paths(raw.clips, 12),
      clipDurations: Array.isArray(raw.clipDurations) ? raw.clipDurations.slice(0, 12).map((n) => Math.min(600, Math.max(0, Number(n) || 0))) : [],
      audio: typeof raw.audio === "string" ? raw.audio : undefined,
      options: {
        targetSeconds: Math.min(180, Math.max(0, Number(raw.options?.targetSeconds) || 0)) || undefined,
        subtitles: raw.options?.subtitles !== false,
        aiVoice: !!raw.options?.aiVoice,
        notes: str(raw.options?.notes, 2000) || undefined,
      },
    }
    for (const p of [qrPath, ...(inputs.photos || []), ...(inputs.clips || []), ...(inputs.audio ? [inputs.audio] : [])]) {
      assertOwnPath(p, workspaceId, auth.userId)
    }

    const admin = createAdminClient()
    const { data, error } = await admin
      .from("video_studio_jobs")
      .insert({
        workspace_id: workspaceId,
        created_by: auth.userId,
        mode,
        template,
        title,
        subtitle: str(body.subtitle, 200),
        script: str(body.script, 2500),
        voice_id: str(body.voice_id, 100),
        voice_name: str(body.voice_name, 100),
        aspect_ratio: aspect,
        agent_name: agentName,
        agent_phone: str(body.agent_phone, 40),
        permit_number: permit,
        qr_path: qrPath,
        inputs,
        status: "preparing",
      })
      .select("*")
      .single()
    if (error || !data) throw new VideoStudioError(error?.message || "Could not create the video", 500)

    const job = data as VideoStudioJob
    try {
      await startRender(job)
    } catch (err) {
      const { data: failed } = await admin.from("video_studio_jobs").select("*").eq("id", job.id).single()
      const res = errorResponse(err, "Render failed")
      const payload = await res.json()
      return NextResponse.json({ ...payload, job: failed ? await toView(failed as VideoStudioJob) : null }, { status: res.status })
    }
    const { data: fresh } = await admin.from("video_studio_jobs").select("*").eq("id", job.id).single()
    return NextResponse.json({ job: await toView((fresh || job) as VideoStudioJob) })
  } catch (err) {
    return errorResponse(err, "Could not create the video")
  }
}
