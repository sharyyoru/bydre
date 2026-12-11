"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { resolveWorkspaceId } from "@/lib/workspace-client"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "sonner"
import { Clapperboard, Download, Film, LayoutTemplate, Loader2, Play, QrCode, RefreshCw, Sparkles, Trash2, Upload, Wand2, X } from "lucide-react"
import { AspectRatio, VIDEO_STUDIO_BUCKET, VIDEO_TEMPLATES, VideoStudioJob } from "@/lib/video-studio/types"

type JobView = VideoStudioJob & { poster_url: string | null; video_url: string | null }
interface Voice {
  voice_id: string
  name: string
  category?: string
  labels?: Record<string, string>
}
interface Uploaded {
  path: string
  name: string
  preview?: string
  duration?: number
}

const POLL_MS = 8000
const MAX_UPLOAD_MB = 50
const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  preparing: "Preparing",
  ready_to_render: "Queued",
  rendering: "Rendering",
  done: "Ready",
  failed: "Failed",
}

function videoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const v = document.createElement("video")
    v.preload = "metadata"
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(url)
      resolve(Number.isFinite(v.duration) ? v.duration : 5)
    }
    v.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(5)
    }
    v.src = url
  })
}

export function VideoStudio({ workspaceId: workspaceIdentifier }: { workspaceId: string }) {
  const [workspaceId, setWorkspaceId] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [tab, setTab] = useState("template")

  // Branding shared by both modes
  const [agentName, setAgentName] = useState("")
  const [agentPhone, setAgentPhone] = useState("")
  const [aspect, setAspect] = useState<AspectRatio>("9:16")
  const [permit, setPermit] = useState("")
  const [qr, setQr] = useState<Uploaded | null>(null)

  // Words and voice
  const [template, setTemplate] = useState(VIDEO_TEMPLATES[0].id)
  const [title, setTitle] = useState("")
  const [subtitle, setSubtitle] = useState("")
  const [notes, setNotes] = useState("")
  const [script, setScript] = useState("")
  const [voices, setVoices] = useState<Voice[]>([])
  const [voicesError, setVoicesError] = useState<string | null>(null)
  const [voiceId, setVoiceId] = useState("")
  const [subtitles, setSubtitles] = useState(true)
  const [previewAudio, setPreviewAudio] = useState<string | null>(null)

  // Media
  const [photos, setPhotos] = useState<Uploaded[]>([])
  const [clips, setClips] = useState<Uploaded[]>([])
  const [audioMode, setAudioMode] = useState<"own" | "upload" | "ai">("own")
  const [audioFile, setAudioFile] = useState<Uploaded | null>(null)
  const [targetSeconds, setTargetSeconds] = useState("")

  const [busy, setBusy] = useState<string | null>(null)
  const [jobs, setJobs] = useState<JobView[]>([])
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const supabase = createClient()
    resolveWorkspaceId(supabase, workspaceIdentifier).then((id) => setWorkspaceId(id))
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return
      setUserId(data.user.id)
      const saved = typeof window !== "undefined" ? window.localStorage.getItem("video-studio:agent") : null
      if (saved) {
        try {
          const s = JSON.parse(saved) as { name?: string; phone?: string }
          if (s.name) setAgentName(s.name)
          if (s.phone) setAgentPhone(s.phone)
          return
        } catch {
          /* ignore */
        }
      }
      const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", data.user.id).maybeSingle()
      const name = (profile as { full_name?: string } | null)?.full_name
      if (name) setAgentName(name)
    })
  }, [workspaceIdentifier])

  useEffect(() => {
    if (agentName || agentPhone) window.localStorage.setItem("video-studio:agent", JSON.stringify({ name: agentName, phone: agentPhone }))
  }, [agentName, agentPhone])

  const loadVoices = useCallback(async () => {
    if (!workspaceId) return
    const res = await fetch(`/api/video-studio/voices?workspace_id=${workspaceId}`)
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      setVoicesError(json.error || "Could not load voices")
      return
    }
    setVoicesError(null)
    setVoices(json.voices || [])
    if (!voiceId && json.voices?.[0]) setVoiceId(json.voices[0].voice_id)
  }, [workspaceId, voiceId])

  const loadJobs = useCallback(async () => {
    if (!workspaceId) return
    const res = await fetch(`/api/video-studio/jobs?workspace_id=${workspaceId}`)
    if (res.ok) setJobs((await res.json()).jobs || [])
  }, [workspaceId])

  useEffect(() => {
    loadVoices()
    loadJobs()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId])

  // Poll videos that are still rendering.
  useEffect(() => {
    if (pollTimer.current) clearTimeout(pollTimer.current)
    const pending = jobs.filter((j) => j.status === "rendering" || j.status === "preparing")
    if (!pending.length) return
    pollTimer.current = setTimeout(async () => {
      const updated = await Promise.all(
        pending.map(async (j) => {
          const res = await fetch(`/api/video-studio/jobs/${j.id}`)
          return res.ok ? ((await res.json()).job as JobView) : j
        })
      )
      setJobs((prev) => prev.map((j) => updated.find((u) => u.id === j.id) || j))
      for (const u of updated) {
        const before = pending.find((p) => p.id === u.id)
        if (before && before.status !== u.status && u.status === "done") toast.success(`"${u.title}" is ready`)
        if (before && before.status !== u.status && u.status === "failed") toast.error(`"${u.title}" failed: ${u.error || "render error"}`)
      }
    }, POLL_MS)
    return () => {
      if (pollTimer.current) clearTimeout(pollTimer.current)
    }
  }, [jobs])

  const upload = async (file: File): Promise<string> => {
    if (!workspaceId || !userId) throw new Error("Still loading, try again in a moment")
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) throw new Error(`${file.name} is over ${MAX_UPLOAD_MB} MB`)
    const safe = file.name.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-80)
    const path = `${workspaceId}/${userId}/uploads/${crypto.randomUUID()}-${safe}`
    const supabase = createClient()
    const { error } = await supabase.storage.from(VIDEO_STUDIO_BUCKET).upload(path, file, { contentType: file.type, upsert: false })
    if (error) throw new Error(error.message)
    return path
  }

  const handleFiles = async (kind: "qr" | "photos" | "clips" | "audio", files: FileList | null) => {
    if (!files?.length) return
    setBusy(`upload-${kind}`)
    try {
      const list = Array.from(files)
      const done: Uploaded[] = []
      for (const f of list) {
        const path = await upload(f)
        const item: Uploaded = { path, name: f.name }
        if (kind !== "audio") item.preview = URL.createObjectURL(f)
        if (kind === "clips") item.duration = await videoDuration(f)
        done.push(item)
      }
      if (kind === "qr") setQr(done[0])
      if (kind === "photos") setPhotos((p) => [...p, ...done].slice(0, 15))
      if (kind === "clips") setClips((c) => [...c, ...done].slice(0, 12))
      if (kind === "audio") setAudioFile(done[0])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed")
    } finally {
      setBusy(null)
    }
  }

  const writeScript = async () => {
    if (!title.trim()) return toast.error("Add a headline first")
    setBusy("script")
    const res = await fetch("/api/video-studio/script", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workspace_id: workspaceId, template, title, subtitle, notes, agent_name: agentName }),
    })
    const json = await res.json().catch(() => ({}))
    setBusy(null)
    if (!res.ok) return toast.error(json.error || "Could not write a script")
    setScript(json.script)
  }

  const previewVoice = async () => {
    if (!script.trim() || !voiceId) return toast.error("Add a script and pick a voice")
    setBusy("voice")
    setPreviewAudio(null)
    const res = await fetch("/api/video-studio/voiceover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workspace_id: workspaceId, voice_id: voiceId, text: script }),
    })
    const json = await res.json().catch(() => ({}))
    setBusy(null)
    if (!res.ok) return toast.error(json.error || "Voiceover failed")
    setPreviewAudio(json.audio)
  }

  const brandingProblem = () => {
    if (!agentName.trim()) return "Add your name for the video"
    if (!permit.trim()) return "Add the DLD advertising permit number"
    if (!qr) return "Upload the permit's QR code"
    if (!title.trim()) return "Add a headline"
    return null
  }

  const makeVideo = async (mode: "template" | "upload") => {
    const problem = brandingProblem()
    if (problem) return toast.error(problem)
    const useVoice = mode === "template" || audioMode === "ai"
    if (useVoice && (!script.trim() || !voiceId)) return toast.error("Add a script and pick a voice")
    if (mode === "upload" && !clips.length) return toast.error("Upload at least one clip")
    if (mode === "upload" && audioMode === "upload" && !audioFile) return toast.error("Upload the audio file")

    setBusy("make")
    const res = await fetch("/api/video-studio/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspace_id: workspaceId,
        mode,
        template: mode === "template" ? template : null,
        title,
        subtitle,
        script: useVoice ? script : null,
        voice_id: useVoice ? voiceId : null,
        voice_name: useVoice ? voices.find((v) => v.voice_id === voiceId)?.name : null,
        aspect_ratio: aspect,
        agent_name: agentName,
        agent_phone: agentPhone,
        permit_number: permit,
        qr_path: qr?.path,
        inputs: {
          photos: mode === "template" ? photos.map((p) => p.path) : [],
          clips: mode === "upload" ? clips.map((c) => c.path) : [],
          clipDurations: mode === "upload" ? clips.map((c) => c.duration || 5) : [],
          audio: mode === "upload" && audioMode === "upload" ? audioFile?.path : undefined,
          options: {
            subtitles,
            aiVoice: mode === "upload" && audioMode === "ai",
            targetSeconds: mode === "upload" ? Number(targetSeconds) || undefined : undefined,
            notes,
          },
        },
      }),
    })
    const json = await res.json().catch(() => ({}))
    setBusy(null)
    if (json.job) setJobs((prev) => [json.job as JobView, ...prev.filter((j) => j.id !== json.job.id)])
    if (!res.ok) return toast.error(json.error || "Could not make the video")
    toast.success("Rendering started. It shows up in My videos when it's ready.")
    setTab("videos")
  }

  const deleteJob = async (id: string) => {
    const res = await fetch(`/api/video-studio/jobs/${id}`, { method: "DELETE" })
    if (!res.ok) return toast.error((await res.json().catch(() => ({}))).error || "Could not delete")
    setJobs((prev) => prev.filter((j) => j.id !== id))
  }

  const voicePicker = (
    <div className="space-y-2">
      <Label>Voice</Label>
      {voicesError ? (
        <p className="text-sm text-amber-700">{voicesError}</p>
      ) : (
        <div className="flex gap-2">
          <Select value={voiceId} onValueChange={setVoiceId}>
            <SelectTrigger className="flex-1">
              <SelectValue placeholder={voices.length ? "Pick a voice" : "Loading voices…"} />
            </SelectTrigger>
            <SelectContent>
              {voices.map((v) => (
                <SelectItem key={v.voice_id} value={v.voice_id}>
                  {v.name}
                  {v.labels?.accent ? ` · ${v.labels.accent}` : ""}
                  {v.labels?.gender ? ` · ${v.labels.gender}` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="button" variant="outline" onClick={previewVoice} disabled={busy === "voice"}>
            {busy === "voice" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            <span className="ml-1">Listen</span>
          </Button>
        </div>
      )}
      {previewAudio && <audio src={previewAudio} controls className="w-full" />}
    </div>
  )

  const scriptEditor = (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label>Voiceover script</Label>
        <Button type="button" size="sm" variant="ghost" onClick={writeScript} disabled={busy === "script"}>
          {busy === "script" ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Wand2 className="h-4 w-4 mr-1" />}
          Write it for me
        </Button>
      </div>
      <Textarea
        value={script}
        onChange={(e) => setScript(e.target.value)}
        rows={6}
        maxLength={2500}
        placeholder="What you'd say on camera. Write it yourself or let Claude draft it from your headline and notes."
      />
      <p className="text-xs text-muted-foreground">{script.length} / 2,500 characters</p>
    </div>
  )

  const words = (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Headline (on the cover)</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Sea views from AED 1.2M" />
        </div>
        <div className="space-y-2">
          <Label>Second line</Label>
          <Input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} maxLength={200} placeholder="Dubai Creek Harbour · Handover 2027" />
        </div>
      </div>
      <div className="space-y-2">
        <Label>Facts for the script</Label>
        <Textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder="Price, payment plan, size, handover, nearby landmarks. The script only uses what you put here."
        />
      </div>
    </>
  )

  const fileButton = (kind: "qr" | "photos" | "clips" | "audio", label: string, accept: string, multiple = false) => (
    <label className="inline-flex">
      <input type="file" className="hidden" accept={accept} multiple={multiple} onChange={(e) => handleFiles(kind, e.target.files)} />
      <span className="inline-flex cursor-pointer items-center rounded-md border px-3 py-2 text-sm hover:bg-muted">
        {busy === `upload-${kind}` ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Upload className="h-4 w-4 mr-1" />}
        {label}
      </span>
    </label>
  )

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Clapperboard className="h-6 w-6 text-[#0A1628]" />
        <div>
          <h1 className="text-2xl font-bold text-[#0A1628]">Video Studio</h1>
          <p className="text-sm text-muted-foreground">
            Make DRE-branded videos with an AI voiceover, or upload your own footage. Every video ends with your DLD permit QR.
          </p>
        </div>
      </div>

      <Card className="rounded-2xl border-border/60">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <QrCode className="h-4 w-4" /> Branding and DLD permit
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-[1fr_1fr_auto]">
          <div className="space-y-3">
            <div className="space-y-2">
              <Label>Your name</Label>
              <Input value={agentName} onChange={(e) => setAgentName(e.target.value)} maxLength={100} />
            </div>
            <div className="space-y-2">
              <Label>Phone on the video</Label>
              <Input value={agentPhone} onChange={(e) => setAgentPhone(e.target.value)} maxLength={40} placeholder="+971 …" />
            </div>
          </div>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label>DLD advertising permit no.</Label>
              <Input value={permit} onChange={(e) => setPermit(e.target.value)} maxLength={40} placeholder="Trakheesi permit number" />
              <p className="text-xs text-muted-foreground">Each ad has its own permit and QR from DLD. Use the ones for this listing.</p>
            </div>
            <div className="space-y-2">
              <Label>Format</Label>
              <Select value={aspect} onValueChange={(v) => setAspect(v as AspectRatio)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="9:16">Vertical 9:16 (Reels, TikTok, Shorts)</SelectItem>
                  <SelectItem value="1:1">Square 1:1 (feed)</SelectItem>
                  <SelectItem value="16:9">Landscape 16:9 (YouTube, website)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex flex-col items-center gap-2">
            <div className="flex h-32 w-32 items-center justify-center rounded-xl border bg-muted/40 overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {qr?.preview ? <img src={qr.preview} alt="Permit QR" className="h-full w-full object-contain" /> : <QrCode className="h-10 w-10 text-muted-foreground" />}
            </div>
            {fileButton("qr", qr ? "Replace QR" : "Upload permit QR", "image/png,image/jpeg,image/webp")}
          </div>
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="template"><LayoutTemplate className="h-4 w-4 mr-1" />Make from a template</TabsTrigger>
          <TabsTrigger value="upload"><Upload className="h-4 w-4 mr-1" />Upload and edit</TabsTrigger>
          <TabsTrigger value="videos"><Film className="h-4 w-4 mr-1" />My videos</TabsTrigger>
        </TabsList>

        <TabsContent value="template" className="space-y-4">
          <Card className="rounded-2xl border-border/60">
            <CardContent className="space-y-4 pt-6">
              <div className="grid gap-2 sm:grid-cols-4">
                {VIDEO_TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTemplate(t.id)}
                    className={`rounded-xl border p-3 text-left text-sm transition ${template === t.id ? "border-[#D4AF37] bg-[#D4AF37]/10" : "hover:bg-muted"}`}
                  >
                    <div className="font-medium">{t.name}</div>
                    <div className="text-xs text-muted-foreground">{t.description}</div>
                  </button>
                ))}
              </div>
              {words}
              {scriptEditor}
              {voicePicker}
              <div className="space-y-2">
                <Label>Listing photos (up to 15)</Label>
                <div className="flex flex-wrap gap-2">
                  {photos.map((p, i) => (
                    <div key={p.path} className="relative h-20 w-20 overflow-hidden rounded-lg border">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.preview} alt={p.name} className="h-full w-full object-cover" />
                      <button type="button" className="absolute right-1 top-1 rounded bg-black/60 p-0.5 text-white" onClick={() => setPhotos((all) => all.filter((_x, j) => j !== i))}>
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
                {fileButton("photos", "Add photos", "image/png,image/jpeg,image/webp", true)}
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={subtitles} onCheckedChange={(v) => setSubtitles(v === true)} /> Burn in subtitles
              </label>
              <Button onClick={() => makeVideo("template")} disabled={busy === "make"} className="bg-[#0A1628] hover:bg-[#0A1628]/90">
                {busy === "make" ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Sparkles className="h-4 w-4 mr-1" />}
                Make video
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="upload" className="space-y-4">
          <Card className="rounded-2xl border-border/60">
            <CardContent className="space-y-4 pt-6">
              {words}
              <div className="space-y-2">
                <Label>Your clips (in order, up to 12, {MAX_UPLOAD_MB} MB each)</Label>
                <div className="space-y-1">
                  {clips.map((c, i) => (
                    <div key={c.path} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                      <span className="truncate">{i + 1}. {c.name}</span>
                      <span className="flex items-center gap-2 text-muted-foreground">
                        {c.duration ? `${c.duration.toFixed(1)}s` : ""}
                        <button type="button" onClick={() => setClips((all) => all.filter((_x, j) => j !== i))}>
                          <X className="h-4 w-4" />
                        </button>
                      </span>
                    </div>
                  ))}
                </div>
                {fileButton("clips", "Add clips", "video/mp4,video/quicktime,video/webm", true)}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Sound</Label>
                  <Select value={audioMode} onValueChange={(v) => setAudioMode(v as "own" | "upload" | "ai")}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="own">Keep the clips&apos; own sound</SelectItem>
                      <SelectItem value="upload">Use an audio file I upload</SelectItem>
                      <SelectItem value="ai">AI voiceover from a script</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Shorten to about (seconds)</Label>
                  <Input type="number" min={5} max={180} value={targetSeconds} onChange={(e) => setTargetSeconds(e.target.value)} placeholder="Leave empty to keep full length" />
                </div>
              </div>
              {audioMode === "upload" && (
                <div className="space-y-2">
                  {audioFile && <p className="text-sm">{audioFile.name}</p>}
                  {fileButton("audio", audioFile ? "Replace audio" : "Upload audio", "audio/mpeg,audio/mp4,audio/wav,audio/x-m4a,audio/aac")}
                </div>
              )}
              {audioMode === "ai" && (
                <>
                  {scriptEditor}
                  {voicePicker}
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox checked={subtitles} onCheckedChange={(v) => setSubtitles(v === true)} /> Burn in subtitles
                  </label>
                </>
              )}
              <Button onClick={() => makeVideo("upload")} disabled={busy === "make"} className="bg-[#0A1628] hover:bg-[#0A1628]/90">
                {busy === "make" ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Sparkles className="h-4 w-4 mr-1" />}
                Make video
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="videos" className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" variant="outline" onClick={loadJobs}>
              <RefreshCw className="h-4 w-4 mr-1" /> Refresh
            </Button>
          </div>
          {!jobs.length && <p className="text-sm text-muted-foreground">No videos yet.</p>}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {jobs.map((j) => (
              <Card key={j.id} className="rounded-2xl border-border/60 overflow-hidden">
                <div className="bg-black">
                  {j.status === "done" && j.video_url ? (
                    <video src={j.video_url} poster={j.poster_url || undefined} controls className="mx-auto max-h-96 w-full" />
                  ) : j.poster_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={j.poster_url} alt={j.title} className="mx-auto max-h-96 w-full object-contain" />
                  ) : (
                    <div className="flex h-48 items-center justify-center text-white/60">
                      <Film className="h-8 w-8" />
                    </div>
                  )}
                </div>
                <CardContent className="space-y-2 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{j.title}</div>
                      <div className="text-xs text-muted-foreground">
                        Permit {j.permit_number} · {j.aspect_ratio} · {new Date(j.created_at).toLocaleString()}
                      </div>
                    </div>
                    <Badge variant={j.status === "failed" ? "destructive" : j.status === "done" ? "default" : "secondary"}>
                      {(j.status === "rendering" || j.status === "preparing") && <Loader2 className="h-3 w-3 animate-spin mr-1" />}
                      {STATUS_LABEL[j.status] || j.status}
                    </Badge>
                  </div>
                  {j.error && <p className="text-xs text-red-600">{j.error}</p>}
                  {j.renderer === "shotstack-sandbox" && j.status === "done" && (
                    <p className="text-xs text-muted-foreground">Test render: it carries the renderer&apos;s watermark.</p>
                  )}
                  <div className="flex gap-2">
                    {j.video_url && (
                      <a href={j.video_url} download className="flex-1">
                        <Button size="sm" variant="outline" className="w-full">
                          <Download className="h-4 w-4 mr-1" /> Download
                        </Button>
                      </a>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => deleteJob(j.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
