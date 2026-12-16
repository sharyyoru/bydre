"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import styles from "./studio.module.css"

export default function StudioGate({ configured }: { configured: boolean }) {
  const router = useRouter()
  const [code, setCode] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError("")
    const res = await fetch("/api/studio/access", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    })
    const json = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) {
      setError(json.error || "That didn't work. Please try again.")
      return
    }
    router.refresh()
  }

  return (
    <main className={styles.gate}>
      <form className={styles.gateCard} onSubmit={submit}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/studio/dre-logo-taupe.png" alt="DRE Real Estate" className={styles.gateLogo} />
        <h1>Creative Studio</h1>
        <p>Make on-brand posts, stories and flyers in a minute.</p>
        {configured ? (
          <>
            <input
              className={styles.input}
              type="password"
              inputMode="text"
              autoComplete="current-password"
              placeholder="Studio access code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoFocus
            />
            {error && <div className={styles.error}>{error}</div>}
            <button className={styles.primary} disabled={busy || !code.trim()}>
              {busy ? "Checking…" : "Enter studio"}
            </button>
            <small>Ask the marketing team if you don&apos;t have the code.</small>
          </>
        ) : (
          <div className={styles.error}>The studio isn&apos;t switched on yet. Please check back soon.</div>
        )}
      </form>
    </main>
  )
}
