import type { Metadata } from "next"
import { notFound } from "next/navigation"
import Samples from "./Samples"

export const metadata: Metadata = { title: "DRE Creative Studio samples", robots: { index: false, follow: false } }

// Template check page for test links only. It uses no AI and is hidden on the live site.
export default function SamplesPage() {
  if (process.env.VERCEL_ENV === "production") notFound()
  return <Samples />
}
