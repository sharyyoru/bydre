/* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text */
import { ImageResponse } from "next/og"
import { DRE_LOGO_HEIGHT, DRE_LOGO_WHITE_PNG_BASE64, DRE_LOGO_WIDTH } from "./logo"

// DRE brand (tailwind.config.ts: brand.navy / brand.gold)
export const NAVY = "#0A1628"
export const GOLD = "#D4AF37"
const LOGO = `data:image/png;base64,${DRE_LOGO_WHITE_PNG_BASE64}`

async function png(node: React.ReactElement, width: number, height: number): Promise<Buffer> {
  const res = new ImageResponse(node, { width, height })
  return Buffer.from(await res.arrayBuffer())
}

function logo(width: number) {
  return <img src={LOGO} width={width} height={Math.round((width * DRE_LOGO_HEIGHT) / DRE_LOGO_WIDTH)} />
}

export interface CoverInput {
  width: number
  height: number
  kicker: string
  title: string
  subtitle?: string | null
  agentName: string
  /** Optional hero photo as a data URL. */
  photo?: string | null
  /** Transparent background, for laying the cover over the first shot of the video. */
  overlay?: boolean
}

/** Opening frame: an informative cover (headline + key info), never a blank frame. */
export function renderCover(c: CoverInput) {
  const s = c.width / 1080
  return png(
    <div
      style={{
        width: c.width,
        height: c.height,
        display: "flex",
        position: "relative",
        backgroundColor: c.overlay ? "transparent" : NAVY,
      }}
    >
      {c.photo ? (
        <img src={c.photo} width={c.width} height={c.height} style={{ position: "absolute", top: 0, left: 0, objectFit: "cover" }} />
      ) : null}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: c.width,
          height: c.height,
          display: "flex",
          backgroundImage: "linear-gradient(180deg, rgba(10,22,40,0.55) 0%, rgba(10,22,40,0.35) 40%, rgba(10,22,40,0.92) 100%)",
        }}
      />
      <div style={{ position: "absolute", top: 70 * s, left: 70 * s, display: "flex" }}>{logo(260 * s)}</div>
      <div
        style={{
          position: "absolute",
          left: 70 * s,
          right: 70 * s,
          bottom: 150 * s,
          display: "flex",
          flexDirection: "column",
          gap: 24 * s,
          color: "white",
        }}
      >
        <div style={{ display: "flex", fontSize: 34 * s, letterSpacing: 6 * s, color: GOLD, fontWeight: 700 }}>{c.kicker}</div>
        <div style={{ display: "flex", fontSize: 104 * s, lineHeight: 1.02, fontWeight: 700 }}>{c.title}</div>
        {c.subtitle ? <div style={{ display: "flex", fontSize: 42 * s, color: "#E6E9EF" }}>{c.subtitle}</div> : null}
        <div style={{ display: "flex", marginTop: 20 * s, fontSize: 32 * s, color: "#C9D1DD" }}>{`With ${c.agentName} · DRE`}</div>
      </div>
    </div>,
    c.width,
    c.height
  )
}

export interface LowerThirdInput {
  width: number
  agentName: string
  agentPhone?: string | null
}

export const LOWER_THIRD_HEIGHT_RATIO = 0.2 // of width

/** Agent name card shown along the bottom while the video plays. */
export function renderLowerThird(l: LowerThirdInput) {
  const w = Math.round(l.width * 0.86)
  const h = Math.round(l.width * LOWER_THIRD_HEIGHT_RATIO)
  const s = l.width / 1080
  return png(
    <div style={{ width: w, height: h, display: "flex", alignItems: "center" }}>
      <div
        style={{
          width: w,
          height: h * 0.8,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: `0 ${40 * s}px`,
          borderRadius: 24 * s,
          backgroundColor: "rgba(10,22,40,0.88)",
          borderLeft: `${10 * s}px solid ${GOLD}`,
          color: "white",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 6 * s }}>
          <div style={{ display: "flex", fontSize: 46 * s, fontWeight: 700 }}>{l.agentName}</div>
          <div style={{ display: "flex", fontSize: 30 * s, color: "#C9D1DD" }}>
            {l.agentPhone ? `DRE Property Consultant · ${l.agentPhone}` : "DRE Property Consultant"}
          </div>
        </div>
        {logo(150 * s)}
      </div>
    </div>,
    w,
    h
  )
}

export interface EndCardInput {
  width: number
  height: number
  agentName: string
  agentPhone?: string | null
  permitNumber: string
  /** The DLD permit QR image as a data URL. */
  qr: string
}

/** Closing frame with the DLD advertising permit QR and permit number. */
export function renderEndCard(e: EndCardInput) {
  const s = Math.min(e.width, e.height) / 1080
  const landscape = e.width > e.height
  const qrSize = Math.round((landscape ? 520 : 560) * s)
  return png(
    <div
      style={{
        width: e.width,
        height: e.height,
        display: "flex",
        flexDirection: landscape ? "row" : "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 70 * s,
        backgroundColor: NAVY,
        color: "white",
      }}
    >
      <div style={{ display: "flex", padding: 28 * s, backgroundColor: "white", borderRadius: 28 * s }}>
        <img src={e.qr} width={qrSize} height={qrSize} style={{ objectFit: "contain" }} />
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: landscape ? "flex-start" : "center",
          gap: 18 * s,
        }}
      >
        {logo(300 * s)}
        <div style={{ display: "flex", fontSize: 40 * s, marginTop: 20 * s, fontWeight: 700 }}>{e.agentName}</div>
        {e.agentPhone ? <div style={{ display: "flex", fontSize: 36 * s, color: "#E6E9EF" }}>{e.agentPhone}</div> : null}
        <div style={{ display: "flex", fontSize: 32 * s, color: GOLD }}>drehomes.com</div>
        <div style={{ display: "flex", fontSize: 28 * s, color: "#C9D1DD", marginTop: 16 * s }}>
          {`DLD advertising permit no. ${e.permitNumber}`}
        </div>
        <div style={{ display: "flex", fontSize: 24 * s, color: "#9AA6B8" }}>Scan the QR code to verify this ad</div>
      </div>
    </div>,
    e.width,
    e.height
  )
}

/** One subtitle line, burned in over the video. */
export function renderCaption(text: string, width: number) {
  const w = Math.round(width * 0.9)
  const s = width / 1080
  const h = Math.round(150 * s)
  return png(
    <div style={{ width: w, height: h, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div
        style={{
          display: "flex",
          padding: `${14 * s}px ${30 * s}px`,
          borderRadius: 18 * s,
          backgroundColor: "rgba(10,22,40,0.78)",
          color: "white",
          fontSize: 56 * s,
          fontWeight: 700,
          textAlign: "center",
        }}
      >
        {text}
      </div>
    </div>,
    w,
    h
  )
}

/** Small DRE logo shown in a corner while the video plays. */
export function renderLogoBug(width: number) {
  const w = Math.round(width * 0.22)
  const h = Math.round((w * DRE_LOGO_HEIGHT) / DRE_LOGO_WIDTH)
  return png(<div style={{ width: w, height: h, display: "flex" }}>{logo(w)}</div>, w, h)
}
