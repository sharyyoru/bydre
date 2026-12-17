"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import styles from "./studio.module.css"
import Assistant from "./Assistant"
import {
  FORMATS,
  STYLES,
  drawDesign,
  ensureFonts,
  fileToDataUrl,
  loadImage,
  shrinkDataUrl,
  type DesignData,
  type FormatKey,
  type LayoutKey,
  type StyleKey,
} from "./render"

const AGENT_KEY = "dre-studio-agent"

const TAGS = ["New launch", "Just listed", "For rent", "Off-plan", "Ready to move", "Open house", "Price update", "Sold", "Rented", "Exclusive"]

const IMAGE_PRESETS = {
  generate: [
    "Twilight exterior of a modern Dubai villa with warm interior lights and a pool",
    "Bright modern living room with floor-to-ceiling windows and a Dubai Marina view",
    "Luxury bedroom with neutral tones, soft morning light, sea view",
    "Aerial view of a green Dubai community with villas and a park at golden hour",
  ],
  edit: [
    "Brighten and balance the lighting, keep it natural",
    "Replace the grey sky with a clear blue sky",
    "Remove clutter and personal items, keep the furniture",
    "Virtually stage this empty room with modern neutral furniture",
  ],
}

type Tab = "design" | "ai" | "caption" | "assistant"
type AiMode = "generate" | "edit"

const defaultDesign: DesignData = {
  format: "post",
  style: "signature",
  layout: "listing",
  tag: "Just listed",
  headline: "Park Heights Residences",
  location: "Dubai Hills Estate",
  priceLabel: "Starting from",
  price: "AED 1,850,000",
  facts: [
    { label: "Bedrooms", value: "1 – 3" },
    { label: "Payment plan", value: "60 / 40" },
    { label: "Handover", value: "Q4 2027" },
  ],
  focusY: 0.5,
  agentName: "",
  agentTitle: "Property Consultant",
  agentPhone: "",
  agentEmail: "",
  permit: "",
}

export default function Studio({ dailyLimit }: { dailyLimit: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [tab, setTab] = useState<Tab>("design")
  const [d, setD] = useState<DesignData>(defaultDesign)
  const [photoSrc, setPhotoSrc] = useState<string>("")
  const [agentPhotoSrc, setAgentPhotoSrc] = useState<string>("")
  const [qrSrc, setQrSrc] = useState<string>("")
  const [imgs, setImgs] = useState<{
    photo: HTMLImageElement | null
    agentPhoto: HTMLImageElement | null
    dldQr: HTMLImageElement | null
    logoWhite: HTMLImageElement | null
  }>({ photo: null, agentPhoto: null, dldQr: null, logoWhite: null })
  const [fontsReady, setFontsReady] = useState(false)
  const [remaining, setRemaining] = useState<number | null>(null)

  // AI image
  const [aiMode, setAiMode] = useState<AiMode>("generate")
  const [aiPrompt, setAiPrompt] = useState("")
  const [aiSource, setAiSource] = useState<string>("")
  const [aiResult, setAiResult] = useState<string>("")
  const [aiBusy, setAiBusy] = useState(false)
  const [aiError, setAiError] = useState("")

  // Caption
  const [capPlatform, setCapPlatform] = useState("Instagram")
  const [capLang, setCapLang] = useState<"en" | "ar" | "both">("en")
  const [capExtra, setCapExtra] = useState("")
  const [caption, setCaption] = useState("")
  const [capBusy, setCapBusy] = useState(false)
  const [capError, setCapError] = useState("")
  const [copied, setCopied] = useState(false)

  const set = useCallback(<K extends keyof DesignData>(k: K, v: DesignData[K]) => setD((prev) => ({ ...prev, [k]: v })), [])

  // Load saved agent details
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(AGENT_KEY) || "null")
      if (saved) {
        setD((prev) => ({
          ...prev,
          agentName: saved.agentName || "",
          agentTitle: saved.agentTitle || prev.agentTitle,
          agentPhone: saved.agentPhone || "",
          agentEmail: saved.agentEmail || "",
        }))
        if (saved.agentPhoto) setAgentPhotoSrc(saved.agentPhoto)
      }
    } catch {}
    ensureFonts().then(() => setFontsReady(true))
    loadImage("/studio/dre-logo-white.png").then((logoWhite) => setImgs((p) => ({ ...p, logoWhite })), () => undefined)
  }, [])

  // Save agent details on this device
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        localStorage.setItem(
          AGENT_KEY,
          JSON.stringify({
            agentName: d.agentName,
            agentTitle: d.agentTitle,
            agentPhone: d.agentPhone,
            agentEmail: d.agentEmail,
            agentPhoto: agentPhotoSrc,
          })
        )
      } catch {}
    }, 400)
    return () => clearTimeout(t)
  }, [d.agentName, d.agentTitle, d.agentPhone, d.agentEmail, agentPhotoSrc])

  useEffect(() => {
    if (!photoSrc) return setImgs((p) => ({ ...p, photo: null }))
    loadImage(photoSrc).then((photo) => setImgs((p) => ({ ...p, photo })), () => undefined)
  }, [photoSrc])
  useEffect(() => {
    if (!agentPhotoSrc) return setImgs((p) => ({ ...p, agentPhoto: null }))
    loadImage(agentPhotoSrc).then((agentPhoto) => setImgs((p) => ({ ...p, agentPhoto })), () => undefined)
  }, [agentPhotoSrc])
  useEffect(() => {
    if (!qrSrc) return setImgs((p) => ({ ...p, dldQr: null }))
    loadImage(qrSrc).then((dldQr) => setImgs((p) => ({ ...p, dldQr })), () => undefined)
  }, [qrSrc])

  // Draw
  useEffect(() => {
    const c = canvasRef.current
    if (!c) return
    const { w, h } = FORMATS[d.format]
    if (c.width !== w) c.width = w
    if (c.height !== h) c.height = h
    const ctx = c.getContext("2d")
    if (!ctx) return
    drawDesign(ctx, d, imgs)
  }, [d, imgs, fontsReady])

  function download() {
    const c = canvasRef.current
    if (!c) return
    c.toBlob((blob) => {
      if (!blob) return
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      const name = (d.headline || "dre-creative").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")
      a.href = url
      a.download = `${name || "dre-creative"}-${d.format}.png`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
    }, "image/png")
  }

  async function pick(e: React.ChangeEvent<HTMLInputElement>, max: number, cb: (v: string) => void) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    cb(await fileToDataUrl(file, max))
  }

  function readRemaining(res: Response) {
    const r = res.headers.get("x-studio-remaining")
    if (r !== null) setRemaining(Number(r))
  }

  async function runImage() {
    setAiBusy(true)
    setAiError("")
    setAiResult("")
    try {
      const source = aiMode === "edit" ? aiSource || photoSrc : ""
      if (aiMode === "edit" && !source) throw new Error("Upload a photo to edit first.")
      const res = await fetch("/api/studio/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: aiMode,
          prompt: aiPrompt,
          aspect: d.format === "story" ? "story" : d.format === "square" ? "square" : "portrait",
          image: source ? await shrinkDataUrl(source) : undefined,
        }),
      })
      readRemaining(res)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || "Something went wrong.")
      setAiResult(json.image)
    } catch (e) {
      setAiError(e instanceof Error ? e.message : "Something went wrong.")
    } finally {
      setAiBusy(false)
    }
  }

  const factsText = useMemo(() => {
    const lines = [
      d.headline && `Project: ${d.headline}`,
      d.location && `Location: ${d.location}`,
      d.price && `${d.priceLabel || "Price"}: ${d.price}`,
      ...d.facts.filter((f) => f.label && f.value).map((f) => `${f.label}: ${f.value}`),
      d.permit && `DLD permit: ${d.permit}`,
    ].filter(Boolean)
    return lines.join("\n")
  }, [d])

  async function runCaption() {
    setCapBusy(true)
    setCapError("")
    setCopied(false)
    try {
      const res = await fetch("/api/studio/caption", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: d.tag || "listing post",
          platform: capPlatform,
          language: capLang,
          agent: [d.agentName, d.agentPhone].filter(Boolean).join(", "),
          facts: [factsText, capExtra].filter(Boolean).join("\n"),
        }),
      })
      readRemaining(res)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || "Something went wrong.")
      setCaption(json.caption)
    } catch (e) {
      setCapError(e instanceof Error ? e.message : "Something went wrong.")
    } finally {
      setCapBusy(false)
    }
  }

  async function signOut() {
    await fetch("/api/studio/access", { method: "DELETE" })
    location.reload()
  }

  const needsPermit = d.layout === "listing" && !d.permit.trim()
  const fmt = FORMATS[d.format]

  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <div className={styles.brand}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/studio/dre-logo-taupe.png" alt="DRE Real Estate" />
          <div>
            <h1>Creative Studio</h1>
            <p>On-brand posts, stories and flyers for DRE agents</p>
          </div>
        </div>
        <button className={styles.ghost} onClick={signOut}>
          Sign out
        </button>
      </header>

      <nav className={styles.tabs}>
        {(
          [
            ["design", "Design"],
            ["ai", "AI photo"],
            ["caption", "Caption"],
            ["assistant", "Assistant"],
          ] as [Tab, string][]
        ).map(([k, label]) => (
          <button key={k} className={tab === k ? styles.tabOn : styles.tab} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </nav>

      {tab === "assistant" && (
        <Assistant
          context={[factsText, d.agentName && `Agent: ${d.agentName}`, d.agentPhone && `Phone: ${d.agentPhone}`].filter(Boolean).join("\n")}
          remaining={remaining}
          dailyLimit={dailyLimit}
          onRemaining={setRemaining}
        />
      )}

      <div className={styles.wrap} style={tab === "assistant" ? { display: "none" } : undefined}>
        <section className={styles.controls}>
          {tab === "design" && (
            <>
              <div className={styles.group}>
                <h3>Format</h3>
                <div className={styles.chips}>
                  {(Object.keys(FORMATS) as FormatKey[]).map((k) => (
                    <button key={k} className={d.format === k ? styles.chipOn : styles.chip} onClick={() => set("format", k)}>
                      {FORMATS[k].label} <span>{FORMATS[k].hint}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.group}>
                <h3>Template</h3>
                <div className={styles.chips}>
                  {(
                    [
                      ["listing", "Property listing"],
                      ["frame", "Photo with DRE frame"],
                    ] as [LayoutKey, string][]
                  ).map(([k, label]) => (
                    <button key={k} className={d.layout === k ? styles.chipOn : styles.chip} onClick={() => set("layout", k)}>
                      {label}
                    </button>
                  ))}
                </div>
                <h3>Style</h3>
                <div className={styles.chips}>
                  {(Object.keys(STYLES) as StyleKey[]).map((k) => (
                    <button key={k} className={d.style === k ? styles.chipOn : styles.chip} onClick={() => set("style", k)}>
                      <i className={styles.swatch} style={{ background: STYLES[k].palette.bg, borderColor: STYLES[k].palette.accent }} />
                      {STYLES[k].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.group}>
                <h3>Property photo</h3>
                <label className={styles.upload}>
                  <input type="file" accept="image/*" onChange={(e) => pick(e, 2400, setPhotoSrc)} />
                  {photoSrc ? "Change photo" : "Upload photo"}
                </label>
                {photoSrc && (
                  <label className={styles.field}>
                    Photo position
                    <input type="range" min={0} max={1} step={0.01} value={d.focusY} onChange={(e) => set("focusY", Number(e.target.value))} />
                  </label>
                )}
              </div>

              <div className={styles.group}>
                <h3>Text</h3>
                <label className={styles.field}>
                  Label
                  <input list="studio-tags" className={styles.input} value={d.tag} onChange={(e) => set("tag", e.target.value)} placeholder="Just listed" />
                  <datalist id="studio-tags">
                    {TAGS.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </label>
                <label className={styles.field}>
                  Project or headline
                  <input className={styles.input} value={d.headline} onChange={(e) => set("headline", e.target.value)} />
                </label>
                <label className={styles.field}>
                  Location
                  <input className={styles.input} value={d.location} onChange={(e) => set("location", e.target.value)} />
                </label>
                {d.layout === "listing" && (
                  <>
                    <div className={styles.row2}>
                      <label className={styles.field}>
                        Price label
                        <input className={styles.input} value={d.priceLabel} onChange={(e) => set("priceLabel", e.target.value)} />
                      </label>
                      <label className={styles.field}>
                        Price
                        <input className={styles.input} value={d.price} onChange={(e) => set("price", e.target.value)} />
                      </label>
                    </div>
                    {d.facts.map((f, i) => (
                      <div className={styles.row2} key={i}>
                        <label className={styles.field}>
                          Fact {i + 1}
                          <input
                            className={styles.input}
                            value={f.label}
                            placeholder="Label"
                            onChange={(e) => set("facts", d.facts.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                          />
                        </label>
                        <label className={styles.field}>
                          &nbsp;
                          <input
                            className={styles.input}
                            value={f.value}
                            placeholder="Value"
                            onChange={(e) => set("facts", d.facts.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
                          />
                        </label>
                      </div>
                    ))}
                  </>
                )}
              </div>

              <div className={styles.group}>
                <h3>Your details</h3>
                <p className={styles.hint}>Saved on this device, so you only type them once.</p>
                <div className={styles.row2}>
                  <label className={styles.field}>
                    Name
                    <input className={styles.input} value={d.agentName} onChange={(e) => set("agentName", e.target.value)} />
                  </label>
                  <label className={styles.field}>
                    Title
                    <input className={styles.input} value={d.agentTitle} onChange={(e) => set("agentTitle", e.target.value)} />
                  </label>
                </div>
                <div className={styles.row2}>
                  <label className={styles.field}>
                    Phone
                    <input className={styles.input} value={d.agentPhone} onChange={(e) => set("agentPhone", e.target.value)} placeholder="+971 5x xxx xxxx" />
                  </label>
                  <label className={styles.field}>
                    Email
                    <input className={styles.input} value={d.agentEmail} onChange={(e) => set("agentEmail", e.target.value)} placeholder="name@drehomes.com" />
                  </label>
                </div>
                <label className={styles.upload}>
                  <input type="file" accept="image/*" onChange={(e) => pick(e, 600, setAgentPhotoSrc)} />
                  {agentPhotoSrc ? "Change headshot" : "Add headshot"}
                </label>
                {agentPhotoSrc && (
                  <button className={styles.link} onClick={() => setAgentPhotoSrc("")}>
                    Remove headshot
                  </button>
                )}
              </div>

              <div className={styles.group}>
                <h3>DLD permit</h3>
                <p className={styles.hint}>Property ads need the DLD (Trakheesi) permit number and its QR code.</p>
                <label className={styles.field}>
                  Permit number
                  <input className={styles.input} value={d.permit} onChange={(e) => set("permit", e.target.value)} />
                </label>
                <label className={styles.upload}>
                  <input type="file" accept="image/*" onChange={(e) => pick(e, 800, setQrSrc)} />
                  {qrSrc ? "Change permit QR" : "Upload permit QR"}
                </label>
              </div>
            </>
          )}

          {tab === "ai" && (
            <>
              <div className={styles.group}>
                <h3>What do you need?</h3>
                <div className={styles.chips}>
                  <button className={aiMode === "generate" ? styles.chipOn : styles.chip} onClick={() => setAiMode("generate")}>
                    Create a new image
                  </button>
                  <button className={aiMode === "edit" ? styles.chipOn : styles.chip} onClick={() => setAiMode("edit")}>
                    Edit my photo
                  </button>
                </div>
                {aiMode === "edit" && (
                  <>
                    <label className={styles.upload}>
                      <input type="file" accept="image/*" onChange={(e) => pick(e, 1600, setAiSource)} />
                      {aiSource ? "Change photo" : photoSrc ? "Use another photo" : "Upload photo"}
                    </label>
                    {(aiSource || photoSrc) && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className={styles.thumb} src={aiSource || photoSrc} alt="Photo to edit" />
                    )}
                    <p className={styles.hint}>
                      Edits keep the real layout and views. Don&apos;t use AI to show anything the property doesn&apos;t have.
                    </p>
                  </>
                )}
              </div>
              <div className={styles.group}>
                <h3>Describe it</h3>
                <div className={styles.presets}>
                  {IMAGE_PRESETS[aiMode].map((p) => (
                    <button key={p} className={styles.preset} onClick={() => setAiPrompt(p)}>
                      {p}
                    </button>
                  ))}
                </div>
                <textarea className={styles.textarea} rows={4} value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} placeholder="Describe the image or the change you want" />
                {aiError && <div className={styles.error}>{aiError}</div>}
                <button className={styles.primary} disabled={aiBusy || !aiPrompt.trim()} onClick={runImage}>
                  {aiBusy ? "Working on it… (about 20 seconds)" : aiMode === "edit" ? "Edit photo" : "Create image"}
                </button>
                <p className={styles.hint}>AI requests left today: {remaining ?? dailyLimit}</p>
              </div>
              {aiResult && (
                <div className={styles.group}>
                  <h3>Result</h3>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className={styles.result} src={aiResult} alt="AI result" />
                  <div className={styles.row2}>
                    <button
                      className={styles.primary}
                      onClick={() => {
                        setPhotoSrc(aiResult)
                        setTab("design")
                      }}
                    >
                      Use in my design
                    </button>
                    <a className={styles.secondary} href={aiResult} download="dre-ai-image.png">
                      Download
                    </a>
                  </div>
                </div>
              )}
            </>
          )}

          {tab === "caption" && (
            <>
              <div className={styles.group}>
                <h3>Caption for</h3>
                <div className={styles.chips}>
                  {["Instagram", "Facebook", "LinkedIn", "WhatsApp"].map((p) => (
                    <button key={p} className={capPlatform === p ? styles.chipOn : styles.chip} onClick={() => setCapPlatform(p)}>
                      {p}
                    </button>
                  ))}
                </div>
                <h3>Language</h3>
                <div className={styles.chips}>
                  {(
                    [
                      ["en", "English"],
                      ["ar", "Arabic"],
                      ["both", "Both"],
                    ] as ["en" | "ar" | "both", string][]
                  ).map(([k, label]) => (
                    <button key={k} className={capLang === k ? styles.chipOn : styles.chip} onClick={() => setCapLang(k)}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className={styles.group}>
                <h3>Details used</h3>
                <pre className={styles.facts}>{factsText || "Fill in the Design tab first."}</pre>
                <label className={styles.field}>
                  Anything else to mention
                  <textarea className={styles.textarea} rows={3} value={capExtra} onChange={(e) => setCapExtra(e.target.value)} placeholder="e.g. walking distance to the park, viewing this Saturday" />
                </label>
                {capError && <div className={styles.error}>{capError}</div>}
                <button className={styles.primary} disabled={capBusy} onClick={runCaption}>
                  {capBusy ? "Writing…" : caption ? "Write another" : "Write caption"}
                </button>
                <p className={styles.hint}>AI requests left today: {remaining ?? dailyLimit}</p>
              </div>
              {caption && (
                <div className={styles.group}>
                  <h3>Caption</h3>
                  <textarea className={styles.textarea} rows={10} value={caption} onChange={(e) => setCaption(e.target.value)} dir="auto" />
                  <button
                    className={styles.secondary}
                    onClick={async () => {
                      await navigator.clipboard.writeText(caption)
                      setCopied(true)
                    }}
                  >
                    {copied ? "Copied" : "Copy caption"}
                  </button>
                  <p className={styles.hint}>Check prices and dates before you post. The AI only uses the details above.</p>
                </div>
              )}
            </>
          )}
        </section>

        <section className={styles.preview}>
          <div className={styles.canvasWrap} style={{ aspectRatio: `${fmt.w} / ${fmt.h}`, maxWidth: `min(560px, calc((100vh - 170px) * ${(fmt.w / fmt.h).toFixed(3)}))` }}>
            <canvas ref={canvasRef} className={styles.canvas} />
          </div>
          {needsPermit && <div className={styles.warn}>Add the DLD permit number before you post a property ad.</div>}
          <button className={styles.primary} onClick={download}>
            Download {fmt.label} ({fmt.w}×{fmt.h})
          </button>
        </section>
      </div>
    </div>
  )
}
