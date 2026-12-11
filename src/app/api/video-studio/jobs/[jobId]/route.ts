import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { refreshJob } from "@/lib/video-studio/jobs"
import { VIDEO_STUDIO_BUCKET, VideoStudioJob } from "@/lib/video-studio/types"
import { errorResponse } from "../../_shared"
import { toView } from "../_view"

export const maxDuration = 60

/** Loads the job with the caller's own session, so row-level security decides who may see it. */
async function loadVisible(jobId: string) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  const { data } = await supabase.from("video_studio_jobs").select("*").eq("id", jobId).maybeSingle()
  if (!data) return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) }
  return { job: data as VideoStudioJob, userId: user.id }
}

/** GET — job status; while rendering, asks the renderer and saves the finished MP4. */
export async function GET(_request: NextRequest, { params }: { params: { jobId: string } }) {
  const found = await loadVisible(params.jobId)
  if ("error" in found) return found.error
  try {
    return NextResponse.json({ job: await toView(await refreshJob(found.job)) })
  } catch (err) {
    return errorResponse(err, "Could not check the video")
  }
}

/** DELETE — remove one of your own videos and its files. */
export async function DELETE(_request: NextRequest, { params }: { params: { jobId: string } }) {
  const found = await loadVisible(params.jobId)
  if ("error" in found) return found.error
  if (found.job.created_by !== found.userId) return NextResponse.json({ error: "Only the agent who made it can delete it" }, { status: 403 })

  const admin = createAdminClient()
  const folder = `${found.job.workspace_id}/${found.job.created_by}/jobs/${found.job.id}`
  const { data: files } = await admin.storage.from(VIDEO_STUDIO_BUCKET).list(folder, { limit: 100 })
  const { data: caps } = await admin.storage.from(VIDEO_STUDIO_BUCKET).list(`${folder}/captions`, { limit: 200 })
  const paths = [
    ...(files || []).filter((f) => f.id).map((f) => `${folder}/${f.name}`),
    ...(caps || []).map((f) => `${folder}/captions/${f.name}`),
  ]
  if (paths.length) await admin.storage.from(VIDEO_STUDIO_BUCKET).remove(paths)
  const { error } = await admin.from("video_studio_jobs").delete().eq("id", found.job.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
