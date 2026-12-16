import { createHmac, timingSafeEqual } from "crypto"

// Simple shared access code for the agent studio (/studio).
// The code lives in STUDIO_ACCESS_CODE. Cookies are signed so they cannot be forged.
export const STUDIO_COOKIE = "dre_studio"
export const STUDIO_USAGE_COOKIE = "dre_studio_usage"
const SESSION_SECONDS = 60 * 60 * 24 * 30

function secret() {
  return (
    process.env.STUDIO_COOKIE_SECRET ||
    process.env.PRESENTATION_COOKIE_SECRET ||
    process.env.STUDIO_ACCESS_CODE ||
    ""
  )
}

function sign(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("hex")
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false
  return timingSafeEqual(Buffer.from(a), Buffer.from(b))
}

export function studioConfigured() {
  return Boolean(process.env.STUDIO_ACCESS_CODE && secret())
}

export function checkAccessCode(code: unknown) {
  const expected = process.env.STUDIO_ACCESS_CODE
  if (!expected || typeof code !== "string") return false
  return safeEqual(code.trim(), expected)
}

export function createStudioToken() {
  const issuedAt = Math.floor(Date.now() / 1000)
  return `${issuedAt}.${sign(`dre-studio:${issuedAt}`)}`
}

export function hasStudioAccess(token?: string) {
  if (!token || !studioConfigured()) return false
  const [issuedAt, signature] = token.split(".")
  const ts = Number(issuedAt)
  if (!issuedAt || !signature || !Number.isFinite(ts)) return false
  if (ts < Math.floor(Date.now() / 1000) - SESSION_SECONDS) return false
  return safeEqual(signature, sign(`dre-studio:${issuedAt}`))
}

export const sessionMaxAge = SESSION_SECONDS

// Per-device daily cap on AI calls. A hard money cap should also be set as an AI Gateway budget.
export function dailyLimit() {
  const n = Number(process.env.STUDIO_DAILY_AI_LIMIT || 25)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 25
}

function today() {
  return new Date().toISOString().slice(0, 10)
}

export function readUsage(token?: string) {
  if (!token) return 0
  const [day, count, signature] = token.split(".")
  if (!day || !count || !signature || day !== today()) return 0
  if (!safeEqual(signature, sign(`dre-studio-usage:${day}:${count}`))) return 0
  const n = Number(count)
  return Number.isFinite(n) ? n : 0
}

export function writeUsage(count: number) {
  const day = today()
  return `${day}.${count}.${sign(`dre-studio-usage:${day}:${count}`)}`
}
