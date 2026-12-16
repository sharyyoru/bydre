import { NextRequest, NextResponse } from "next/server"
import { STUDIO_COOKIE, checkAccessCode, createStudioToken, sessionMaxAge, studioConfigured } from "@/lib/agent-studio/access"

export async function POST(request: NextRequest) {
  if (!studioConfigured()) {
    return NextResponse.json({ error: "The studio isn't set up yet." }, { status: 503 })
  }
  const body = await request.json().catch(() => ({}))
  if (!checkAccessCode(body?.code)) {
    return NextResponse.json({ error: "That code isn't right. Ask the marketing team for the studio code." }, { status: 401 })
  }
  const response = NextResponse.json({ ok: true })
  response.cookies.set(STUDIO_COOKIE, createStudioToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: sessionMaxAge,
    path: "/",
  })
  return response
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true })
  response.cookies.set(STUDIO_COOKIE, "", { httpOnly: true, maxAge: 0, path: "/" })
  return response
}
