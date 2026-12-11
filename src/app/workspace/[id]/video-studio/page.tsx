"use client"

import { useParams } from "next/navigation"
import { AppShell } from "@/components/app-shell"
import { VideoStudio } from "@/components/video-studio/video-studio"

export default function VideoStudioPage() {
  const params = useParams()
  const workspaceId = params.id as string
  return (
    <AppShell>
      <VideoStudio workspaceId={workspaceId} />
    </AppShell>
  )
}
