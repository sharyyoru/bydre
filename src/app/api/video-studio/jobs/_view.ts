import { signedUrl } from "@/lib/video-studio/storage"
import { VideoStudioJob } from "@/lib/video-studio/types"

/** What the browser needs to show a job: the row plus short-lived links to its poster and video. */
export async function toView(job: VideoStudioJob) {
  const [poster_url, video_url] = await Promise.all([
    job.poster_path ? signedUrl(job.poster_path, 60 * 60).catch(() => null) : null,
    job.output_path ? signedUrl(job.output_path, 60 * 60).catch(() => null) : job.assets?.renderUrl || null,
  ])
  return { ...job, poster_url, video_url }
}
