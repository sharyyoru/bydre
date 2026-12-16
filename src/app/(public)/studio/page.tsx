import type { Metadata } from "next"
import { cookies } from "next/headers"
import { STUDIO_COOKIE, dailyLimit, hasStudioAccess, studioConfigured } from "@/lib/agent-studio/access"
import StudioGate from "./StudioGate"
import Studio from "./Studio"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "DRE Creative Studio",
  robots: { index: false, follow: false },
}

export default function StudioPage() {
  const allowed = hasStudioAccess(cookies().get(STUDIO_COOKIE)?.value)
  if (!allowed) return <StudioGate configured={studioConfigured()} />
  return <Studio dailyLimit={dailyLimit()} />
}
