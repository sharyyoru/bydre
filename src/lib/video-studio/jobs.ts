import { createAdminClient } from "@/lib/supabase/admin"
import { renderCaption, renderCover, renderEndCard, renderLogoBug, renderLowerThird, NAVY } from "./cards"
import { synthesize } from "./elevenlabs"
import { Clip, Edit, getRender, shotstackConfig, submitRender } from "./shotstack"
import { signedUrl, toDataUrl, uploadBuffer } from "./storage"
import { ASPECT_SIZES, CaptionChunk, JobAssets, VIDEO_TEMPLATES, VideoStudioError, VideoStudioJob } from "./types"

/** How long the renderer may fetch our files for. Long enough for queues; short enough not to linger. */
const RENDER_URL_TTL = 60 * 60 * 24
const COVER_SECONDS = 2.5
const VO_LEAD_IN = 0.8
const VO_TAIL = 0.5
const END_CARD_SECONDS = 4
const MAX_CAPTIONS = 80

function jobFolder(job: VideoStudioJob) {
  return `${job.workspace_id}/${job.created_by}/jobs/${job.id}`
}

async function update(jobId: string, patch: Partial<VideoStudioJob>) {
  const admin = createAdminClient()
  const { error } = await admin.from("video_studio_jobs").update(patch).eq("id", jobId)
  if (error) throw new VideoStudioError(`Could not save the job: ${error.message}`, 500)
}

async function inBatches<T, R>(items: T[], size: number, fn: (t: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = []
  for (let i = 0; i < items.length; i += size) {
    out.push(...(await Promise.all(items.slice(i, i + size).map((t, j) => fn(t, i + j)))))
  }
  return out
}

const round = (n: number) => Math.round(n * 100) / 100

/** Builds the voiceover, cards and timeline for a job, then hands it to Shotstack. */
export async function startRender(job: VideoStudioJob): Promise<void> {
  try {
    await update(job.id, { status: "preparing", error: null })
    const cfg = await shotstackConfig(job.workspace_id)
    const { width, height } = ASPECT_SIZES[job.aspect_ratio] || ASPECT_SIZES["9:16"]
    const folder = jobFolder(job)
    const opts = job.inputs.options || {}
    const tpl = VIDEO_TEMPLATES.find((t) => t.id === job.template)
    const wantsVoice = job.mode === "template" || !!opts.aiVoice
    const assets: JobAssets = {}

    // 1. Voiceover from the script, with word timings for subtitles.
    let vo: { url: string; duration: number } | null = null
    let captions: CaptionChunk[] = []
    if (wantsVoice) {
      if (!job.script?.trim()) throw new VideoStudioError("Add a script for the voiceover", 400, "invalid")
      if (!job.voice_id) throw new VideoStudioError("Pick a voice for the voiceover", 400, "invalid")
      const speech = await synthesize(job.workspace_id, job.voice_id, job.script)
      const duration = speech.duration > 0 ? speech.duration : (speech.audio.length * 8) / 128000
      const path = `${folder}/voiceover.mp3`
      await uploadBuffer(path, speech.audio, "audio/mpeg")
      assets.voiceover = { path, duration: round(duration) }
      captions = opts.subtitles === false ? [] : speech.captions.slice(0, MAX_CAPTIONS)
      assets.captions = captions
      vo = { url: await signedUrl(path, RENDER_URL_TTL), duration }
    }

    // 2. Branded cards (cover, agent lower third, logo, end card with the DLD permit QR).
    const qr = await toDataUrl(job.qr_path)
    const kicker = tpl?.kicker || "DRE"
    const [cover, poster, lowerThird, logoBug, endCard] = await Promise.all([
      renderCover({ width, height, kicker, title: job.title, subtitle: job.subtitle, agentName: job.agent_name, overlay: true }),
      renderCover({ width, height, kicker, title: job.title, subtitle: job.subtitle, agentName: job.agent_name }),
      renderLowerThird({ width, agentName: job.agent_name, agentPhone: job.agent_phone }),
      renderLogoBug(width),
      renderEndCard({ width, height, agentName: job.agent_name, agentPhone: job.agent_phone, permitNumber: job.permit_number, qr }),
    ])
    const cardPaths = {
      cover: `${folder}/cover.png`,
      lowerThird: `${folder}/lower-third.png`,
      endCard: `${folder}/end-card.png`,
      logo: `${folder}/logo.png`,
    }
    const posterPath = `${folder}/poster.png`
    await Promise.all([
      uploadBuffer(cardPaths.cover, cover, "image/png"),
      uploadBuffer(posterPath, poster, "image/png"),
      uploadBuffer(cardPaths.lowerThird, lowerThird, "image/png"),
      uploadBuffer(cardPaths.logo, logoBug, "image/png"),
      uploadBuffer(cardPaths.endCard, endCard, "image/png"),
    ])
    assets.cards = cardPaths
    const [coverUrl, lowerUrl, logoUrl, endUrl] = await Promise.all(
      [cardPaths.cover, cardPaths.lowerThird, cardPaths.logo, cardPaths.endCard].map((p) => signedUrl(p, RENDER_URL_TTL))
    )

    // 3. Main footage: a photo slideshow (template) or the agent's clips (upload).
    const footage: Clip[] = []
    const audio: Clip[] = []
    let duration: number

    if (job.mode === "template") {
      const voEnd = vo ? VO_LEAD_IN + vo.duration + VO_TAIL : tpl?.targetSeconds || 20
      duration = Math.max(voEnd, COVER_SECONDS + 1)
      const photos = (job.inputs.photos || []).slice(0, 15)
      if (photos.length) {
        const each = duration / photos.length
        const urls = await Promise.all(photos.map((p) => signedUrl(p, RENDER_URL_TTL)))
        urls.forEach((src, i) =>
          footage.push({
            asset: { type: "image", src },
            start: round(i * each),
            length: round(each + (i < urls.length - 1 ? 0.5 : 0)),
            fit: "crop",
            effect: i % 2 === 0 ? "zoomInSlow" : "zoomOutSlow",
            transition: i === 0 ? undefined : { in: "fade" },
          })
        )
      }
      if (vo) audio.push({ asset: { type: "audio", src: vo.url, volume: 1 }, start: VO_LEAD_IN, length: round(vo.duration + 0.2) })
    } else {
      const clips = job.inputs.clips || []
      const lengths = job.inputs.clipDurations || []
      if (!clips.length) throw new VideoStudioError("Upload at least one video clip", 400, "invalid")
      const total = clips.reduce((sum, _c, i) => sum + Math.max(0.5, Number(lengths[i]) || 5), 0)
      const target = opts.targetSeconds && opts.targetSeconds > 0 ? opts.targetSeconds : total
      const ratio = Math.min(1, target / total)
      const ownAudio = !vo && !job.inputs.audio
      const urls = await Promise.all(clips.map((p) => signedUrl(p, RENDER_URL_TTL)))
      let t = 0
      urls.forEach((src, i) => {
        const len = round(Math.max(0.5, (Number(lengths[i]) || 5) * ratio))
        footage.push({
          asset: { type: "video", src, trim: 0, volume: ownAudio ? 1 : 0 },
          start: round(t),
          length: len,
          fit: "crop",
          transition: i === 0 ? undefined : { in: "fade" },
        })
        t += len
      })
      duration = Math.max(t, COVER_SECONDS + 1)
      if (vo) {
        duration = Math.max(duration, VO_LEAD_IN + vo.duration + VO_TAIL)
        audio.push({ asset: { type: "audio", src: vo.url, volume: 1 }, start: VO_LEAD_IN, length: round(vo.duration + 0.2) })
      } else if (job.inputs.audio) {
        const src = await signedUrl(job.inputs.audio, RENDER_URL_TTL)
        audio.push({ asset: { type: "audio", src, volume: 1, effect: "fadeOut" }, start: 0, length: round(duration) })
      }
    }
    duration = round(duration)

    // 4. Subtitles as image overlays, timed from the voiceover.
    const captionClips: Clip[] = []
    if (captions.length) {
      const pngs = await inBatches(captions, 8, (c) => renderCaption(c.text, width))
      const paths = pngs.map((_p, i) => `${folder}/captions/${String(i).padStart(3, "0")}.png`)
      await inBatches(pngs, 8, (p, i) => uploadBuffer(paths[i], p, "image/png"))
      const urls = await inBatches(paths, 10, (p) => signedUrl(p, RENDER_URL_TTL))
      captions.forEach((c, i) => {
        const start = round(VO_LEAD_IN + c.start)
        const next = captions[i + 1]
        const end = next ? Math.min(VO_LEAD_IN + next.start, VO_LEAD_IN + c.end + 0.6) : VO_LEAD_IN + c.end + 0.6
        if (start < COVER_SECONDS - 0.2) return // the cover already carries the headline
        captionClips.push({ asset: { type: "image", src: urls[i] }, start, length: round(Math.max(0.3, end - start)), fit: "none", position: "bottom", offset: { y: 0.3 } })
      })
    }

    const portrait = height > width
    const lowerOffset = portrait ? 0.08 : 0.04
    const edit: Edit = {
      timeline: {
        background: NAVY,
        tracks: [
          { clips: [{ asset: { type: "image", src: endUrl }, start: duration, length: END_CARD_SECONDS, fit: "none", transition: { in: "fade" } }] },
          ...(captionClips.length ? [{ clips: captionClips }] : []),
          {
            clips: [
              { asset: { type: "image", src: coverUrl }, start: 0, length: COVER_SECONDS, fit: "none", transition: { out: "fade" } },
            ],
          },
          {
            clips: [
              {
                asset: { type: "image", src: lowerUrl },
                start: COVER_SECONDS + 0.5,
                length: round(Math.max(1, duration - COVER_SECONDS - 0.5)),
                fit: "none",
                position: "bottom",
                offset: { y: lowerOffset },
                transition: { in: "fade", out: "fade" },
              },
            ],
          },
          {
            clips: [
              {
                asset: { type: "image", src: logoUrl },
                start: COVER_SECONDS,
                length: round(Math.max(1, duration - COVER_SECONDS)),
                fit: "none",
                position: "topRight",
                offset: { x: -0.04, y: -0.03 },
                transition: { in: "fade" },
              },
            ],
          },
          ...(footage.length ? [{ clips: footage }] : []),
          ...(audio.length ? [{ clips: audio }] : []),
        ],
      },
      output: { format: "mp4", size: { width, height }, fps: 30 },
    }

    const renderId = await submitRender(cfg, edit)
    await update(job.id, {
      status: "rendering",
      renderer: cfg.sandbox ? "shotstack-sandbox" : "shotstack",
      render_id: renderId,
      poster_path: posterPath,
      assets,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Render failed"
    await update(job.id, { status: "failed", error: message.slice(0, 500) }).catch(() => undefined)
    throw err
  }
}

/** Checks a rendering job; when done, keeps a copy of the MP4 in storage (renderer links expire). */
export async function refreshJob(job: VideoStudioJob): Promise<VideoStudioJob> {
  if (job.status !== "rendering" || !job.render_id) return job
  const cfg = await shotstackConfig(job.workspace_id)
  const r = await getRender(cfg, job.render_id)
  if (r.status === "failed") {
    const patch = { status: "failed" as const, error: (r.error || "The renderer could not make this video").slice(0, 500) }
    await update(job.id, patch)
    return { ...job, ...patch }
  }
  if (r.status !== "done" || !r.url) return job

  const outputPath = `${jobFolder(job)}/video.mp4`
  try {
    const res = await fetch(r.url, { cache: "no-store" })
    if (!res.ok) throw new Error(`download ${res.status}`)
    await uploadBuffer(outputPath, Buffer.from(await res.arrayBuffer()), "video/mp4")
    const patch = { status: "done" as const, output_path: outputPath, error: null }
    await update(job.id, patch)
    return { ...job, ...patch }
  } catch (err) {
    // Keep the renderer's own link so the agent can still download it for now.
    const msg = err instanceof Error ? err.message : "copy failed"
    const assets: JobAssets = { ...job.assets, renderUrl: r.url }
    const patch = { status: "done" as const, assets, error: `Saved only on the renderer for now (${msg})` }
    await update(job.id, patch)
    return { ...job, ...patch }
  }
}
