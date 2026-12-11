import { getCredential } from "@/lib/social-monitor/credentials"
import { CaptionChunk, VideoStudioError } from "./types"

const API = "https://api.elevenlabs.io/v1"
export const DEFAULT_TTS_MODEL = "eleven_multilingual_v2"

async function apiKey(workspaceId: string): Promise<string> {
  const cred = await getCredential(workspaceId, "elevenlabs")
  if (!cred) {
    throw new VideoStudioError("ElevenLabs API key not configured", 501, "not_configured")
  }
  return cred.secret
}

async function fail(res: Response, fallback: string): Promise<never> {
  let message = fallback
  try {
    const body = await res.json()
    message = body?.detail?.message || body?.detail || body?.message || fallback
    if (typeof message !== "string") message = JSON.stringify(message)
  } catch {
    // keep fallback
  }
  const code = res.status === 401 ? "auth" : res.status === 429 ? "quota" : "error"
  throw new VideoStudioError(`ElevenLabs: ${message}`, res.status, code)
}

export interface Voice {
  voice_id: string
  name: string
  category?: string
  labels?: Record<string, string>
  preview_url?: string
}

/** Voices on the workspace's ElevenLabs account (premade, cloned and library voices it added). */
export async function listVoices(workspaceId: string): Promise<Voice[]> {
  const key = await apiKey(workspaceId)
  const res = await fetch(`${API}/voices`, { headers: { "xi-api-key": key }, cache: "no-store" })
  if (!res.ok) await fail(res, "Could not load voices")
  const body = (await res.json()) as { voices?: Voice[] }
  return (body.voices || []).map((v) => ({
    voice_id: v.voice_id,
    name: v.name,
    category: v.category,
    labels: v.labels,
    preview_url: v.preview_url,
  }))
}

interface Alignment {
  characters: string[]
  character_start_times_seconds: number[]
  character_end_times_seconds: number[]
}

export interface Speech {
  audio: Buffer
  duration: number
  captions: CaptionChunk[]
}

/**
 * Turn the per-character timing ElevenLabs returns into short caption chunks
 * (a few words each) that can be burned in as subtitles.
 */
export function alignmentToCaptions(a: Alignment, maxWords = 4, maxChars = 26): CaptionChunk[] {
  const words: { text: string; start: number; end: number }[] = []
  let cur = ""
  let start = 0
  for (let i = 0; i < a.characters.length; i++) {
    const ch = a.characters[i]
    if (/\s/.test(ch)) {
      if (cur) words.push({ text: cur, start, end: a.character_end_times_seconds[i - 1] ?? start })
      cur = ""
      continue
    }
    if (!cur) start = a.character_start_times_seconds[i]
    cur += ch
  }
  if (cur) words.push({ text: cur, start, end: a.character_end_times_seconds[a.characters.length - 1] ?? start })

  const chunks: CaptionChunk[] = []
  let group: typeof words = []
  const flush = () => {
    if (!group.length) return
    chunks.push({ text: group.map((w) => w.text).join(" "), start: group[0].start, end: group[group.length - 1].end })
    group = []
  }
  for (const w of words) {
    const nextLen = group.map((g) => g.text).join(" ").length + w.text.length + 1
    if (group.length >= maxWords || nextLen > maxChars) flush()
    group.push(w)
    if (/[.!?,;:]$/.test(w.text)) flush()
  }
  flush()
  return chunks
}

/** Text-to-speech with timestamps, so we know the length and can build subtitles. */
export async function synthesize(workspaceId: string, voiceId: string, text: string): Promise<Speech> {
  if (!text.trim()) throw new VideoStudioError("Script is empty", 400, "invalid")
  if (text.length > 2500) throw new VideoStudioError("Script is too long (2,500 characters max)", 400, "invalid")
  const key = await apiKey(workspaceId)
  const res = await fetch(
    `${API}/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        model_id: DEFAULT_TTS_MODEL,
        voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.2, use_speaker_boost: true },
      }),
    }
  )
  if (!res.ok) await fail(res, "Voiceover failed")
  const body = (await res.json()) as { audio_base64: string; alignment?: Alignment; normalized_alignment?: Alignment }
  const alignment = body.normalized_alignment || body.alignment
  const audio = Buffer.from(body.audio_base64, "base64")
  const ends = alignment?.character_end_times_seconds || []
  const duration = ends.length ? ends[ends.length - 1] : 0
  return { audio, duration, captions: alignment ? alignmentToCaptions(alignment) : [] }
}
