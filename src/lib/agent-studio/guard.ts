import { NextRequest, NextResponse } from "next/server"
import {
  STUDIO_COOKIE,
  STUDIO_USAGE_COOKIE,
  dailyLimit,
  hasStudioAccess,
  readUsage,
  writeUsage,
} from "./access"

export function guard(req: NextRequest): { ok: true; used: number } | { ok: false; res: NextResponse } {
  if (!hasStudioAccess(req.cookies.get(STUDIO_COOKIE)?.value)) {
    return { ok: false, res: NextResponse.json({ error: "Please enter the studio access code again." }, { status: 401 }) }
  }
  const used = readUsage(req.cookies.get(STUDIO_USAGE_COOKIE)?.value)
  if (used >= dailyLimit()) {
    return {
      ok: false,
      res: NextResponse.json(
        { error: `You've used today's ${dailyLimit()} AI requests. Templates still work, and AI resets tomorrow.` },
        { status: 429 }
      ),
    }
  }
  return { ok: true, used }
}

export function withUsage(res: NextResponse, used: number) {
  const next = used + 1
  res.cookies.set(STUDIO_USAGE_COOKIE, writeUsage(next), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 26,
    path: "/",
  })
  res.headers.set("x-studio-remaining", String(Math.max(0, dailyLimit() - next)))
  return res
}
