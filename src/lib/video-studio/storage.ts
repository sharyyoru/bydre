import { createAdminClient } from "@/lib/supabase/admin"
import { VIDEO_STUDIO_BUCKET, VideoStudioError } from "./types"

/** Paths agents may reference must sit in their own folder: <workspace>/<user>/... */
export function assertOwnPath(path: string, workspaceId: string, userId: string) {
  const parts = path.split("/")
  if (parts.length < 3 || parts[0] !== workspaceId || parts[1] !== userId || parts.some((p) => p === ".." || !p)) {
    throw new VideoStudioError("File is not in your upload folder", 403, "forbidden")
  }
}

export async function uploadBuffer(path: string, data: Buffer | ArrayBuffer, contentType: string) {
  const admin = createAdminClient()
  const { error } = await admin.storage.from(VIDEO_STUDIO_BUCKET).upload(path, data, { contentType, upsert: true })
  if (error) throw new VideoStudioError(`Storage upload failed: ${error.message}`, 500)
}

export async function downloadBuffer(path: string): Promise<{ data: Buffer; type: string }> {
  const admin = createAdminClient()
  const { data, error } = await admin.storage.from(VIDEO_STUDIO_BUCKET).download(path)
  if (error || !data) throw new VideoStudioError(`Could not read ${path}`, 404, "not_found")
  return { data: Buffer.from(await data.arrayBuffer()), type: data.type || "application/octet-stream" }
}

/** Short-lived signed URL, e.g. for the browser preview or an external renderer. */
export async function signedUrl(path: string, seconds = 60 * 60 * 6): Promise<string> {
  const admin = createAdminClient()
  const { data, error } = await admin.storage.from(VIDEO_STUDIO_BUCKET).createSignedUrl(path, seconds)
  if (error || !data) throw new VideoStudioError(`Could not sign ${path}`, 500)
  return data.signedUrl
}

export async function toDataUrl(path: string): Promise<string> {
  const { data, type } = await downloadBuffer(path)
  return `data:${type};base64,${data.toString("base64")}`
}
