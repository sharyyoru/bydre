// Canvas renderer for DRE brand-locked creatives. Runs in the browser only.

export type FormatKey = "post" | "square" | "story" | "a4"
export type StyleKey = "signature" | "night" | "minimal"
export type LayoutKey = "listing" | "frame"

export const FORMATS: Record<FormatKey, { label: string; hint: string; w: number; h: number }> = {
  post: { label: "Instagram post", hint: "4:5", w: 1080, h: 1350 },
  square: { label: "Square post", hint: "1:1", w: 1080, h: 1080 },
  story: { label: "Story / Reel cover", hint: "9:16", w: 1080, h: 1920 },
  a4: { label: "A4 flyer", hint: "print", w: 1654, h: 2339 },
}

type Palette = {
  bg: string
  band: string
  ink: string
  muted: string
  accent: string
  accentInk: string
  rule: string
}

export const STYLES: Record<StyleKey, { label: string; palette: Palette }> = {
  signature: {
    label: "Signature",
    palette: {
      bg: "#FFFFFF",
      band: "#F4EFEA",
      ink: "#152C3A",
      muted: "#6E655C",
      accent: "#A89585",
      accentInk: "#FFFFFF",
      rule: "#E4DBD2",
    },
  },
  night: {
    label: "Night",
    palette: {
      bg: "#152C3A",
      band: "#0F2230",
      ink: "#FFFFFF",
      muted: "#B9C3CA",
      accent: "#C7B4A3",
      accentInk: "#152C3A",
      rule: "#2B4352",
    },
  },
  minimal: {
    label: "Noir",
    palette: {
      bg: "#14110E",
      band: "#1E1A16",
      ink: "#F4EFEA",
      muted: "#A89C90",
      accent: "#CDBBA7",
      accentInk: "#14110E",
      rule: "#332C25",
    },
  },
}

export type Fact = { label: string; value: string }

export type DesignData = {
  format: FormatKey
  style: StyleKey
  layout: LayoutKey
  tag: string
  headline: string
  location: string
  priceLabel: string
  price: string
  facts: Fact[]
  focusY: number
  agentName: string
  agentTitle: string
  agentPhone: string
  agentEmail: string
  permit: string
}

export type DesignAssets = {
  photo: HTMLImageElement | null
  agentPhoto: HTMLImageElement | null
  dldQr: HTMLImageElement | null
  logoWhite: HTMLImageElement | null
}

const SANS = "Montserrat, 'IBM Plex Sans Arabic', system-ui, sans-serif"
const SERIF = "'Cormorant Garamond', 'IBM Plex Sans Arabic', Georgia, serif"

export function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  focusY = 0.5
) {
  const s = Math.max(w / img.width, h / img.height)
  const sw = w / s
  const sh = h / s
  const sx = (img.width - sw) / 2
  const sy = (img.height - sh) * Math.min(1, Math.max(0, focusY))
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h)
}

function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number, align: "left" | "right" = "left") {
  // Letter-spaced uppercase labels. Arabic text is drawn normally so letters stay joined.
  if (/[؀-ۿ]/.test(text) || spacing === 0) {
    ctx.textAlign = align
    ctx.fillText(text, x, y)
    ctx.textAlign = "left"
    return
  }
  const chars = Array.from(text)
  const total = chars.reduce((sum, c) => sum + ctx.measureText(c).width, 0) + spacing * (chars.length - 1)
  let cx = align === "right" ? x - total : x
  ctx.textAlign = "left"
  for (const c of chars) {
    ctx.fillText(c, cx, y)
    cx += ctx.measureText(c).width + spacing
  }
}

function spacedWidth(ctx: CanvasRenderingContext2D, text: string, spacing: number) {
  if (/[؀-ۿ]/.test(text)) return ctx.measureText(text).width
  const chars = Array.from(text)
  return chars.reduce((sum, c) => sum + ctx.measureText(c).width, 0) + spacing * Math.max(0, chars.length - 1)
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number) {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ""
  for (const word of words) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width <= maxW || !line) {
      line = test
    } else {
      lines.push(line)
      line = word
    }
  }
  if (line) lines.push(line)
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines)
    let last = kept[maxLines - 1]
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1)
    kept[maxLines - 1] = `${last.trimEnd()}…`
    return kept
  }
  return lines
}

function fitFont(ctx: CanvasRenderingContext2D, text: string, family: string, weight: number, start: number, min: number, maxW: number) {
  let size = start
  ctx.font = `${weight} ${size}px ${family}`
  while (size > min && ctx.measureText(text).width > maxW) {
    size -= 2
    ctx.font = `${weight} ${size}px ${family}`
  }
  return size
}

function placeholder(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, p: Palette, u: number) {
  const g = ctx.createLinearGradient(x, y, x + w, y + h)
  g.addColorStop(0, "#D9CEC3")
  g.addColorStop(1, "#8F7E6F")
  ctx.fillStyle = g
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = "rgba(255,255,255,0.85)"
  ctx.font = `500 ${Math.round(u * 1.6)}px ${SANS}`
  ctx.textAlign = "center"
  ctx.fillText("Add a property photo", x + w / 2, y + h / 2)
  ctx.textAlign = "left"
  void p
}

export function drawDesign(ctx: CanvasRenderingContext2D, d: DesignData, a: DesignAssets) {
  const { w: W, h: H } = FORMATS[d.format]
  const p = STYLES[d.style].palette
  const u = W / 54 // base unit: 20px on a 1080 canvas
  const pad = Math.round(u * 3.2)
  const tall = H / W > 1.5

  ctx.save()
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = p.bg
  ctx.fillRect(0, 0, W, H)
  ctx.textBaseline = "alphabetic"

  // ---- Agent band (bottom) ----
  const hasAgent = Boolean(d.agentName || d.agentPhone)
  const hasDld = Boolean(d.permit || a.dldQr)
  const bandH = hasAgent || hasDld ? Math.round(u * (tall ? 9 : 8)) : 0
  const bandY = H - bandH

  // ---- Photo ----
  const frame = d.layout === "frame"
  const maxW = W - pad * 2
  const hs = Math.round(u * (d.format === "square" ? 3.6 : 4.2))
  const facts = d.facts.filter((f) => f.label.trim() || f.value.trim()).slice(0, 3)
  const hasPrice = Boolean(d.price.trim())
  const factsH = facts.length ? u * 4 : 0
  const priceBlockH = hasPrice ? u * 5 : 0
  ctx.font = `600 ${hs}px ${SERIF}`
  const headLines = d.headline ? wrap(ctx, d.headline, maxW, 2) : []
  // Height the text block needs, so the photo takes the rest and nothing overlaps.
  const needed =
    pad * 1.15 +
    (d.location ? u * 1.2 : 0) +
    headLines.length * hs * 1.02 +
    u * 2.2 +
    factsH +
    (facts.length && hasPrice ? u * 1.4 : 0) +
    priceBlockH +
    pad * 0.9
  const maxRatio = d.format === "story" ? 0.62 : d.format === "square" ? 0.5 : 0.58
  const photoH = frame
    ? bandY
    : Math.round(Math.min(H * maxRatio, Math.max(H * 0.3, bandY - needed)))
  if (a.photo) drawCover(ctx, a.photo, 0, 0, W, photoH, d.focusY)
  else placeholder(ctx, 0, 0, W, photoH, p, u)

  // top shade for logo and tag legibility
  const shade = ctx.createLinearGradient(0, 0, 0, photoH * 0.35)
  shade.addColorStop(0, "rgba(10,14,18,0.55)")
  shade.addColorStop(1, "rgba(10,14,18,0)")
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, W, photoH * 0.35)

  // logo
  if (a.logoWhite) {
    const lw = Math.round(W * (d.format === "a4" ? 0.17 : 0.2))
    const lh = (lw * a.logoWhite.height) / a.logoWhite.width
    ctx.drawImage(a.logoWhite, W - pad - lw, pad * 0.85, lw, lh)
  }

  // tag pill
  const tag = d.tag.trim()
  if (tag) {
    const fs = Math.round(u * 1.2)
    ctx.font = `600 ${fs}px ${SANS}`
    const label = /[؀-ۿ]/.test(tag) ? tag : tag.toUpperCase()
    const tw = spacedWidth(ctx, label, fs * 0.18)
    const ph = Math.round(fs * 2.5)
    const pw = Math.round(tw + fs * 2.4)
    rr(ctx, pad, pad, pw, ph, ph / 2)
    ctx.fillStyle = p.accent
    ctx.fill()
    ctx.fillStyle = p.accentInk
    spaced(ctx, label, pad + fs * 1.2, pad + ph / 2 + fs * 0.36, fs * 0.18)
  }

  if (frame) {
    // Optional headline over the bottom of the photo.
    if (d.headline || d.location) {
      const g = ctx.createLinearGradient(0, photoH * 0.55, 0, photoH)
      g.addColorStop(0, "rgba(10,14,18,0)")
      g.addColorStop(1, "rgba(10,14,18,0.7)")
      ctx.fillStyle = g
      ctx.fillRect(0, photoH * 0.55, W, photoH * 0.45)
      let y = photoH - pad
      if (d.location) {
        ctx.fillStyle = "rgba(255,255,255,0.85)"
        ctx.font = `600 ${Math.round(u * 1.05)}px ${SANS}`
        spaced(ctx, d.location.toUpperCase(), pad, y, u * 0.2)
        y -= u * 2.2
      }
      if (d.headline) {
        const size = fitFont(ctx, d.headline, SERIF, 600, Math.round(u * 4), Math.round(u * 2.4), W - pad * 2)
        ctx.font = `600 ${size}px ${SERIF}`
        ctx.fillStyle = "#FFFFFF"
        ctx.fillText(d.headline, pad, y)
      }
    }
  } else {
    // accent rule under photo
    ctx.fillStyle = p.accent
    ctx.fillRect(0, photoH, W, Math.max(4, Math.round(u * 0.3)))

    let y = photoH + pad * 1.15
    if (d.location) {
      ctx.fillStyle = p.accent
      ctx.font = `600 ${Math.round(u * 1.1)}px ${SANS}`
      spaced(ctx, /[؀-ۿ]/.test(d.location) ? d.location : d.location.toUpperCase(), pad, y, u * 0.22)
      y += u * 1.2
    }
    if (headLines.length) {
      ctx.font = `600 ${hs}px ${SERIF}`
      ctx.fillStyle = p.ink
      for (const line of headLines) {
        y += hs * 1.02
        ctx.fillText(line, pad, y)
      }
    }

    // Facts row + price share the space above the band.
    const bottomLimit = bandY - pad * 0.9
    let fy = Math.max(y + u * 2.2, bottomLimit - priceBlockH - factsH - (hasPrice && facts.length ? u * 1.4 : 0))

    if (facts.length) {
      ctx.fillStyle = p.rule
      ctx.fillRect(pad, fy, maxW, 2)
      const colW = maxW / facts.length
      facts.forEach((f, i) => {
        const cx = pad + colW * i + (i === 0 ? 0 : u * 1.4)
        if (i > 0) {
          ctx.fillStyle = p.rule
          ctx.fillRect(pad + colW * i, fy + u * 1.2, 2, u * 2.6)
        }
        ctx.fillStyle = p.muted
        ctx.font = `500 ${Math.round(u * 0.85)}px ${SANS}`
        spaced(ctx, f.label.toUpperCase(), cx, fy + u * 1.9, u * 0.14)
        ctx.fillStyle = p.ink
        const vs = fitFont(ctx, f.value, SANS, 600, Math.round(u * 1.45), Math.round(u * 0.95), colW - u * 1.6)
        ctx.font = `600 ${vs}px ${SANS}`
        ctx.fillText(f.value, cx, fy + u * 3.6)
      })
      fy += factsH + u * 1.4
    }

    if (hasPrice) {
      const label = (d.priceLabel || "Starting from").toUpperCase()
      ctx.fillStyle = p.muted
      ctx.font = `500 ${Math.round(u * 0.95)}px ${SANS}`
      spaced(ctx, label, pad, fy + u * 1.2, u * 0.18)
      const ps = fitFont(ctx, d.price, SERIF, 700, Math.round(u * 3.4), Math.round(u * 2), maxW)
      ctx.font = `700 ${ps}px ${SERIF}`
      ctx.fillStyle = p.ink
      ctx.fillText(d.price, pad, fy + u * 1.2 + ps * 0.98)
    }
  }

  // ---- Band contents ----
  if (bandH) {
    ctx.fillStyle = p.band
    ctx.fillRect(0, bandY, W, bandH)
    ctx.fillStyle = p.accent
    ctx.fillRect(0, bandY, W, Math.max(3, Math.round(u * 0.18)))

    const cy = bandY + bandH / 2
    let x = pad

    // DLD block on the right
    let rightEdge = W - pad
    if (hasDld) {
      const qs = Math.round(bandH * 0.7)
      if (a.dldQr) {
        const qx = rightEdge - qs
        const qy = cy - qs / 2
        ctx.fillStyle = "#FFFFFF"
        rr(ctx, qx - 6, qy - 6, qs + 12, qs + 12, 8)
        ctx.fill()
        ctx.drawImage(a.dldQr, qx, qy, qs, qs)
        rightEdge = qx - u * 1.2
      }
      if (d.permit) {
        ctx.fillStyle = p.muted
        ctx.font = `500 ${Math.round(u * 0.75)}px ${SANS}`
        spaced(ctx, "DLD PERMIT NO.", rightEdge, cy - u * 0.3, u * 0.1, "right")
        ctx.fillStyle = p.ink
        ctx.font = `600 ${Math.round(u * 1.1)}px ${SANS}`
        ctx.textAlign = "right"
        ctx.fillText(d.permit, rightEdge, cy + u * 1.2)
        ctx.textAlign = "left"
        ctx.font = `500 ${Math.round(u * 0.75)}px ${SANS}`
        rightEdge -= Math.max(spacedWidth(ctx, "DLD PERMIT NO.", u * 0.1), (() => {
          ctx.font = `600 ${Math.round(u * 1.1)}px ${SANS}`
          return ctx.measureText(d.permit).width
        })()) + u * 1.2
      }
    }

    if (hasAgent) {
      const as = Math.round(bandH * 0.68)
      if (a.agentPhoto) {
        ctx.save()
        ctx.beginPath()
        ctx.arc(x + as / 2, cy, as / 2, 0, Math.PI * 2)
        ctx.closePath()
        ctx.clip()
        drawCover(ctx, a.agentPhoto, x, cy - as / 2, as, as, 0.3)
        ctx.restore()
        ctx.strokeStyle = p.accent
        ctx.lineWidth = Math.max(3, u * 0.18)
        ctx.beginPath()
        ctx.arc(x + as / 2, cy, as / 2, 0, Math.PI * 2)
        ctx.stroke()
        x += as + u * 1.2
      }
      const textMax = Math.max(u * 8, rightEdge - x)
      ctx.fillStyle = p.ink
      const ns = fitFont(ctx, d.agentName || "", SANS, 700, Math.round(u * 1.6), Math.round(u * 1.0), textMax)
      ctx.font = `700 ${ns}px ${SANS}`
      const lines: { text: string; font: string; color: string }[] = []
      if (d.agentName) lines.push({ text: d.agentName, font: `700 ${ns}px ${SANS}`, color: p.ink })
      if (d.agentTitle) lines.push({ text: d.agentTitle, font: `600 ${Math.round(u * 1.0)}px ${SANS}`, color: p.accent })
      const contact = [d.agentPhone, d.agentEmail].filter(Boolean).join("   ·   ")
      if (contact) lines.push({ text: contact, font: `500 ${Math.round(u * 1.05)}px ${SANS}`, color: p.muted })
      const lh = u * 1.85
      let ty = cy - ((lines.length - 1) * lh) / 2 + u * 0.4
      for (const l of lines) {
        ctx.font = l.font
        ctx.fillStyle = l.color
        let t = l.text
        while (t.length > 3 && ctx.measureText(t).width > textMax) t = t.slice(0, -2)
        ctx.fillText(t === l.text ? t : `${t}…`, x, ty)
        ty += lh
      }
    }
  }

  ctx.restore()
}

// ---- helpers shared with the UI ----

const fontCss = [
  "https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700&display=swap",
  "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&display=swap",
  "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap",
]

let fontsPromise: Promise<void> | null = null

export function ensureFonts() {
  if (!fontsPromise) {
    fontsPromise = (async () => {
      for (const cssUrl of fontCss) {
        try {
          const css = await (await fetch(cssUrl)).text()
          const re = /@font-face\s*{([^}]*)}/g
          let m: RegExpExecArray | null
          const loads: Promise<void>[] = []
          while ((m = re.exec(css)) !== null) {
            const block = m[1]
            const fam = block.match(/font-family:\s*'([^']+)'/)?.[1]
            const weight = block.match(/font-weight:\s*(\d+)/)?.[1] || "400"
            const url = block.match(/url\((https:[^)]+)\)/)?.[1]
            const range = block.match(/unicode-range:\s*([^;]+);/)?.[1]
            if (!fam || !url) continue
            const face = new FontFace(fam, `url(${url})`, { weight, ...(range ? { unicodeRange: range } : {}) })
            loads.push(
              face.load().then(
                (f) => {
                  document.fonts.add(f)
                },
                () => undefined
              )
            )
          }
          await Promise.all(loads)
        } catch {
          // fall back to system fonts
        }
      }
    })()
  }
  return fontsPromise
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

// Shrinks a photo in the browser before it is used or sent to the AI, to keep uploads light.
export async function fileToDataUrl(file: File, maxDim = 1800, quality = 0.9): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = reject
    r.readAsDataURL(file)
  })
  const img = await loadImage(raw)
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
  if (scale === 1 && file.size < 2_500_000 && /jpe?g|png/.test(file.type)) return raw
  const c = document.createElement("canvas")
  c.width = Math.round(img.width * scale)
  c.height = Math.round(img.height * scale)
  const cx = c.getContext("2d")!
  cx.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL(file.type === "image/png" ? "image/png" : "image/jpeg", quality)
}

export async function shrinkDataUrl(dataUrl: string, maxDim = 1400, quality = 0.88): Promise<string> {
  const img = await loadImage(dataUrl)
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
  const c = document.createElement("canvas")
  c.width = Math.round(img.width * scale)
  c.height = Math.round(img.height * scale)
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL("image/jpeg", quality)
}
