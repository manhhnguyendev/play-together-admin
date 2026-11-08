import type { ReactNode } from 'react'
import { statusMeta, type StatusDomain } from '@/lib/labels'

/**
 * Status reads as a tinted pill with a leading dot: the hue carries the meaning
 * even before the word is read, and the same pill works in tables and headers.
 * Colours live in index.css per theme so both modes stay legible.
 */
export function StatusTag({ status, domain }: { status: string; domain?: StatusDomain }) {
  const meta = statusMeta(status, domain)
  return (
    <span className="pt-status" data-tone={meta.color}>
      <i aria-hidden="true" />
      {meta.label}
    </span>
  )
}

export type TagTone = 'success' | 'error' | 'warning' | 'info'

const TONE_HUE: Record<TagTone, string> = {
  success: 'green',
  error: 'red',
  warning: 'gold',
  info: 'blue',
}

/** For boolean states with no statusMeta entry ("Đã khoá", "Hoạt động"…). */
export function ToneTag({ tone, children }: { tone: TagTone; children: ReactNode }) {
  return (
    <span className="pt-status" data-tone={TONE_HUE[tone]}>
      <i aria-hidden="true" />
      {children}
    </span>
  )
}