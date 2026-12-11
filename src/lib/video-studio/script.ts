import { GoogleGenAI } from "@google/genai"
import { getCredential } from "@/lib/social-monitor/credentials"
import { VIDEO_TEMPLATES, VideoStudioError } from "./types"

const MODELS = ["gemini-2.5-flash", "gemini-flash-latest", "gemini-1.5-flash", "gemini-1.5-pro"]

export interface ScriptRequest {
  template: string
  title: string
  subtitle?: string | null
  notes?: string | null
  agentName: string
}

/** Words per second for a calm property voiceover (~150 wpm). */
const WPS = 2.5

/** Write a short voiceover script in DRE's voice with Gemini. */
export async function writeScript(workspaceId: string, req: ScriptRequest): Promise<string> {
  const cred = await getCredential(workspaceId, "gemini")
  if (!cred) throw new VideoStudioError("Add a Gemini key in API Settings to write scripts", 501, "not_configured")
  const ai = new GoogleGenAI({ apiKey: cred.secret })

  const tpl = VIDEO_TEMPLATES.find((t) => t.id === req.template) || VIDEO_TEMPLATES[0]
  const words = Math.round(tpl.targetSeconds * WPS)
  const prompt = [
    `You write voiceover scripts for short real estate videos for DRE, a Dubai real estate brokerage.`,
    `Video type: ${tpl.name} (${tpl.description}).`,
    `Headline: ${req.title}`,
    req.subtitle ? `Key line: ${req.subtitle}` : "",
    req.notes ? `Agent's notes (facts to use, do not invent others): ${req.notes}` : "",
    `Presenting agent: ${req.agentName}.`,
    ``,
    `Write about ${words} words, spoken by the agent in the first person.`,
    `Open with the most interesting fact, keep sentences short and natural to say aloud, and end with a call to scan the QR code or call ${req.agentName}.`,
    `Do not invent prices, sizes, dates, returns or payment plans that are not in the notes. Never promise returns or guaranteed yields.`,
    `Return only the script text, with no title, labels, emojis, hashtags or stage directions.`,
  ]
    .filter(Boolean)
    .join("\n")

  let lastErr: unknown = null
  for (const model of MODELS) {
    try {
      const res = await ai.models.generateContent({ model, contents: [{ role: "user", parts: [{ text: prompt }] }] })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const text = String((res as any)?.text || "").trim()
      if (text) return text.replace(/^["']|["']$/g, "")
    } catch (err) {
      lastErr = err
      const msg = err instanceof Error ? err.message : ""
      if (!/404|not.?found|not available|unsupported|no longer/i.test(msg)) break
    }
  }
  const msg = lastErr instanceof Error ? lastErr.message : "Script writer returned nothing"
  throw new VideoStudioError(msg, 502, "script")
}
