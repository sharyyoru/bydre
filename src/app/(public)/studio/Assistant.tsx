"use client"

import { useEffect, useRef, useState } from "react"
import styles from "./studio.module.css"

type Msg = { role: "user" | "assistant"; content: string; file?: string }

const MAX_PDF = 3 * 1024 * 1024

const STARTERS = [
  "What can I make in this studio?",
  "Write a WhatsApp follow-up after a viewing",
  "Turn this brochure into a 30-second reel script",
  "Help me answer \"the price is too high\"",
  "Write a Property Finder listing description",
  "Make an Arabic Instagram caption for a new launch",
]

function readPdf(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(new Error("Couldn't read that file."))
    r.readAsDataURL(file)
  })
}

export default function Assistant({
  context,
  remaining,
  dailyLimit,
  onRemaining,
}: {
  context: string
  remaining: number | null
  dailyLimit: number
  onRemaining: (n: number) => void
}) {
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [input, setInput] = useState("")
  const [pdf, setPdf] = useState<{ name: string; data: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [copiedAt, setCopiedAt] = useState<number | null>(null)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" })
  }, [msgs, busy])

  async function attach(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    setError("")
    if (file.type !== "application/pdf") return setError("Attach a PDF, like a brochure or price list.")
    if (file.size > MAX_PDF) return setError("That PDF is over 3 MB. Try a compressed version.")
    setPdf({ name: file.name, data: await readPdf(file) })
  }

  async function send(text?: string) {
    const content = (text ?? input).trim()
    if (!content || busy) return
    const next: Msg[] = [...msgs, { role: "user", content, file: pdf?.name }]
    setMsgs(next)
    setInput("")
    setError("")
    setBusy(true)
    const sending = pdf
    setPdf(null)
    try {
      const res = await fetch("/api/studio/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: next.map(({ role, content }) => ({ role, content })),
          pdf: sending?.data,
          pdfName: sending?.name,
          context,
        }),
      })
      const r = res.headers.get("x-studio-remaining")
      if (r !== null) onRemaining(Number(r))
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || "Something went wrong.")
      setMsgs((m) => [...m, { role: "assistant", content: json.reply }])
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.")
      setMsgs((m) => m.slice(0, -1))
      setInput(content)
      setPdf(sending)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.chat}>
      <div className={styles.chatLog}>
        {msgs.length === 0 && (
          <div className={styles.chatIntro}>
            <h3>Ask me for any content or sales tool</h3>
            <p>
              Captions, reel scripts, WhatsApp messages, listing descriptions, objection handling and more. Attach a brochure PDF and I&apos;ll
              pull the facts from it. I use what&apos;s in your Design tab too.
            </p>
            <div className={styles.chips}>
              {STARTERS.map((s) => (
                <button key={s} className={styles.chip} onClick={() => send(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={m.role === "user" ? styles.bubbleMe : styles.bubbleAi}>
            {m.file && <div className={styles.fileTag}>📄 {m.file}</div>}
            <div className={styles.bubbleText} dir="auto">
              {m.content}
            </div>
            {m.role === "assistant" && (
              <button
                className={styles.copyBtn}
                onClick={async () => {
                  await navigator.clipboard.writeText(m.content)
                  setCopiedAt(i)
                }}
              >
                {copiedAt === i ? "Copied" : "Copy"}
              </button>
            )}
          </div>
        ))}
        {busy && <div className={styles.bubbleAi}>Thinking…</div>}
        <div ref={endRef} />
      </div>

      <div className={styles.chatBar}>
        {error && <div className={styles.error}>{error}</div>}
        {pdf && (
          <div className={styles.fileTag}>
            📄 {pdf.name}{" "}
            <button className={styles.link} onClick={() => setPdf(null)}>
              Remove
            </button>
          </div>
        )}
        <textarea
          className={styles.textarea}
          rows={3}
          value={input}
          dir="auto"
          placeholder="e.g. Write 3 hooks for a reel about Palm Central, or paste a client's message and ask how to reply"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault()
              send()
            }
          }}
        />
        <div className={styles.chatActions}>
          <label className={styles.secondary}>
            Attach PDF
            <input type="file" accept="application/pdf" hidden onChange={attach} />
          </label>
          {msgs.length > 0 && (
            <button className={styles.ghost} onClick={() => setMsgs([])} disabled={busy}>
              New chat
            </button>
          )}
          <button className={styles.primary} disabled={busy || !input.trim()} onClick={() => send()}>
            {busy ? "Writing…" : "Send"}
          </button>
        </div>
        <p className={styles.hint}>AI requests left today: {remaining ?? dailyLimit}. Check prices and dates before you share anything.</p>
      </div>
    </div>
  )
}
