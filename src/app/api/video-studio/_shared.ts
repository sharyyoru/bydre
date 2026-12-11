import { NextResponse } from "next/server"
import { VideoStudioError } from "@/lib/video-studio/types"

export function errorResponse(err: unknown, fallback = "Something went wrong") {
  if (err instanceof VideoStudioError) {
    return NextResponse.json({ error: err.message, code: err.code }, { status: err.status })
  }
  const message = err instanceof Error ? err.message : fallback
  return NextResponse.json({ error: message }, { status: 500 })
}
