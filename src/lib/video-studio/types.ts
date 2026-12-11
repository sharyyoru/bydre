export const VIDEO_STUDIO_BUCKET = "video-studio"

export type AspectRatio = "9:16" | "1:1" | "16:9"
export type JobMode = "template" | "upload"
export type JobStatus = "draft" | "preparing" | "ready_to_render" | "rendering" | "done" | "failed"

export const ASPECT_SIZES: Record<AspectRatio, { width: number; height: number }> = {
  "9:16": { width: 1080, height: 1920 },
  "1:1": { width: 1080, height: 1080 },
  "16:9": { width: 1920, height: 1080 },
}

export interface VideoTemplate {
  id: string
  name: string
  description: string
  /** Rough target length of the voiceover in seconds, used to brief the AI script writer. */
  targetSeconds: number
  /** Small label shown above the headline on the cover frame. */
  kicker: string
}

export const VIDEO_TEMPLATES: VideoTemplate[] = [
  { id: "launch", name: "Project launch", description: "Hero shots, price and payment plan", targetSeconds: 30, kicker: "NEW LAUNCH" },
  { id: "walkthrough", name: "Listing walkthrough", description: "A guided tour of one unit", targetSeconds: 45, kicker: "PROPERTY TOUR" },
  { id: "market", name: "Market update", description: "A few talking points on the market", targetSeconds: 20, kicker: "MARKET UPDATE" },
  { id: "openhouse", name: "Open house invite", description: "Date, time and location", targetSeconds: 15, kicker: "OPEN HOUSE" },
]

export interface CaptionChunk {
  text: string
  start: number
  end: number
}

export interface JobInputs {
  /** Storage paths of listing photos (template mode). */
  photos?: string[]
  /** Storage paths of agent video clips (upload mode). */
  clips?: string[]
  /** Length in seconds of each clip, read in the browser (upload mode). */
  clipDurations?: number[]
  /** Storage path of the agent's own audio (upload mode). */
  audio?: string
  options?: {
    targetSeconds?: number
    subtitles?: boolean
    aiVoice?: boolean
    music?: boolean
    notes?: string
  }
}

export interface JobAssets {
  voiceover?: { path: string; duration: number }
  captions?: CaptionChunk[]
  cards?: { cover: string; lowerThird: string; endCard: string; logo: string }
  /** Renderer's own (expiring) link, kept only if copying the MP4 into storage failed. */
  renderUrl?: string
}

export interface VideoStudioJob {
  id: string
  workspace_id: string
  created_by: string | null
  mode: JobMode
  template: string | null
  title: string
  subtitle: string | null
  script: string | null
  voice_id: string | null
  voice_name: string | null
  aspect_ratio: AspectRatio
  agent_name: string
  agent_phone: string | null
  permit_number: string
  qr_path: string
  inputs: JobInputs
  assets: JobAssets
  status: JobStatus
  renderer: string | null
  render_id: string | null
  output_path: string | null
  poster_path: string | null
  error: string | null
  created_at: string
  updated_at: string
}

export class VideoStudioError extends Error {
  status: number
  code: string
  constructor(message: string, status = 502, code = "error") {
    super(message)
    this.name = "VideoStudioError"
    this.status = status
    this.code = code
  }
}
