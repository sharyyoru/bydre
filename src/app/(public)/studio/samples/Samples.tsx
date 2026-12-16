"use client"

import { useEffect, useState } from "react"
import { FORMATS, drawDesign, ensureFonts, loadImage, type DesignData } from "../render"

const base: Omit<DesignData, "format" | "style" | "layout"> = {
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
  agentName: "Sara Ahmed",
  agentTitle: "Property Consultant",
  agentPhone: "+971 50 000 0000",
  agentEmail: "",
  permit: "7100000000",
}

const samples: { d: DesignData; photo: string; name: string }[] = [
  { d: { ...base, format: "post", style: "signature", layout: "listing" }, photo: "/images/sei/sei-exterior-1.jpeg", name: "Post · Signature" },
  {
    d: { ...base, format: "story", style: "night", layout: "listing", tag: "New launch", headline: "Sky Villas Collection", location: "Dubai Marina", price: "AED 4,200,000" },
    photo: "/images/sei/sei-interior-1.jpeg",
    name: "Story · Night",
  },
  {
    d: { ...base, format: "square", style: "minimal", layout: "frame", tag: "Open house", headline: "This Saturday, 11am to 4pm", location: "Town Square" },
    photo: "/images/sei/sei-exterior-2.jpeg",
    name: "Square · Frame · Noir",
  },
  { d: { ...base, format: "a4", style: "signature", layout: "listing", tag: "Off-plan" }, photo: "/images/sei/sei-interior-2.jpeg", name: "A4 flyer · Signature" },
  {
    d: { ...base, format: "post", style: "night", layout: "listing", tag: "للبيع", headline: "بارك هايتس ريزيدنسز", location: "دبي هيلز استيت" },
    photo: "/images/sei/sei-exterior-2.jpeg",
    name: "Post · Arabic text",
  },
]

export default function Samples() {
  const [urls, setUrls] = useState<string[]>([])
  useEffect(() => {
    ;(async () => {
      await ensureFonts()
      const logo = await loadImage("/studio/dre-logo-white.png")
      const out: string[] = []
      for (const s of samples) {
        const photo = await loadImage(s.photo)
        const { w, h } = FORMATS[s.d.format]
        const c = document.createElement("canvas")
        c.width = w
        c.height = h
        drawDesign(c.getContext("2d")!, s.d, { photo, agentPhoto: null, dldQr: null, logoWhite: logo })
        out.push(c.toDataURL("image/jpeg", 0.85))
      }
      setUrls(out)
    })()
  }, [])
  return (
    <main style={{ padding: 24, background: "#f4efea", minHeight: "100vh", display: "flex", flexWrap: "wrap", gap: 20, alignItems: "flex-start" }}>
      {urls.length === 0 && <p>Drawing samples…</p>}
      {urls.map((u, i) => (
        <figure key={i} style={{ margin: 0, width: 300 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={u} alt={samples[i].name} style={{ width: "100%", display: "block", borderRadius: 8 }} />
          <figcaption style={{ fontSize: 13, marginTop: 6 }}>{samples[i].name}</figcaption>
        </figure>
      ))}
    </main>
  )
}
