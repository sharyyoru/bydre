import { getCredential } from "@/lib/social-monitor/credentials"
import { VideoStudioError } from "./types"

/**
 * Minimal Shotstack Edit API client. The sandbox ("stage") environment is free
 * and watermarks renders; switching the base URL to /edit/v1 uses paid credits.
 */
export const SHOTSTACK_STAGE_URL = "https://api.shotstack.io/edit/stage"

export interface ShotstackConfig {
  apiKey: string
  baseUrl: string
  sandbox: boolean
}

export async function shotstackConfig(workspaceId: string): Promise<ShotstackConfig> {
  const cred = await getCredential(workspaceId, "shotstack")
  if (!cred) throw new VideoStudioError("Add a Shotstack key in API Settings to render videos", 501, "not_configured")
  const raw = typeof cred.config?.base_url === "string" && cred.config.base_url.trim() ? cred.config.base_url.trim() : SHOTSTACK_STAGE_URL
  const baseUrl = raw.replace(/\/+$/, "")
  if (!/^https:\/\/api\.shotstack\.io\/edit\/(stage|v1)$/.test(baseUrl)) {
    throw new VideoStudioError("The Shotstack URL in API Settings should be https://api.shotstack.io/edit/stage", 400, "config")
  }
  return { apiKey: cred.secret, baseUrl, sandbox: baseUrl.endsWith("/stage") }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>

export interface Clip {
  asset: Json
  start: number
  length: number
  fit?: "cover" | "contain" | "crop" | "none"
  scale?: number
  position?: string
  offset?: { x?: number; y?: number }
  transition?: { in?: string; out?: string }
  effect?: string
  opacity?: number
}

export interface Edit {
  timeline: { background?: string; tracks: { clips: Clip[] }[]; soundtrack?: Json }
  output: { format: "mp4"; size: { width: number; height: number }; fps?: number }
}

async function call(cfg: ShotstackConfig, path: string, init?: RequestInit): Promise<Json> {
  const res = await fetch(`${cfg.baseUrl}${path}`, {
    ...init,
    headers: { "x-api-key": cfg.apiKey, "content-type": "application/json", accept: "application/json", ...(init?.headers || {}) },
    cache: "no-store",
  })
  const text = await res.text()
  let body: Json = {}
  try {
    body = text ? JSON.parse(text) : {}
  } catch {
    body = { message: text.slice(0, 300) }
  }
  if (!res.ok) {
    const msg = body?.message || body?.response?.error || `Shotstack error ${res.status}`
    const code = res.status === 401 || res.status === 403 ? "auth" : res.status === 429 ? "quota" : "render"
    throw new VideoStudioError(`Shotstack: ${msg}`, res.status === 401 || res.status === 403 ? 502 : res.status, code)
  }
  return body
}

export async function submitRender(cfg: ShotstackConfig, edit: Edit): Promise<string> {
  const body = await call(cfg, "/render", { method: "POST", body: JSON.stringify(edit) })
  const id = body?.response?.id
  if (!id) throw new VideoStudioError("Shotstack did not return a render id", 502, "render")
  return id as string
}

export interface RenderStatus {
  status: "queued" | "fetching" | "rendering" | "saving" | "done" | "failed" | string
  url?: string
  error?: string
}

export async function getRender(cfg: ShotstackConfig, id: string): Promise<RenderStatus> {
  const body = await call(cfg, `/render/${encodeURIComponent(id)}`)
  const r = body?.response || {}
  return { status: r.status, url: r.url, error: r.error }
}
