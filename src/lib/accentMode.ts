import { create } from 'zustand'
import { ACCENTS, DEFAULT_ACCENT, type AccentKey } from '@/accent'
import type { ResolvedTheme } from '@/theme'

/**
 * Which brand hue the console is dressed in, remembered per browser.
 *
 * Independent of the light/dark choice: the ramp has a set of values for each, so the two selectors can
 * be moved in any order. The stored key is separate from `pt_admin_theme` for the same reason — a person
 * who picks amber while on the light canvas should still get amber when the canvas goes dark.
 */
const STORAGE_KEY = 'pt_admin_accent'

/** The custom properties `index.css` reads. Written on the document element on every change. */
export const ACCENT_VARS = [
  '--pt-accent',
  '--pt-accent-fill',
  '--pt-accent-ink',
  '--pt-accent-rgb',
  '--pt-accent-tint',
  '--pt-accent-tint-soft',
  '--pt-accent-tab',
  '--pt-accent-deep',
  '--pt-avatar-to',
  '--pt-grad-1',
  '--pt-grad-2',
  '--pt-grad-3',
  '--pt-grad-4',
] as const

function readStoredAccent(): AccentKey {
  if (typeof localStorage === 'undefined') return DEFAULT_ACCENT
  const raw = localStorage.getItem(STORAGE_KEY)
  return raw !== null && raw in ACCENTS ? (raw as AccentKey) : DEFAULT_ACCENT
}

interface AccentState {
  accent: AccentKey
  setAccent: (accent: AccentKey) => void
}

export const useAccent = create<AccentState>((set) => ({
  accent: readStoredAccent(),
  setAccent: (accent) => {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, accent)
    set({ accent })
  },
}))

/**
 * One row per entry of `ACCENT_VARS`, in that order.
 *
 * `--pt-accent` keeps the meaning the stylesheet already gives it — the accent *as ink*, which is the
 * seed on a light card and the lighter ramp step on a dark one — while `--pt-accent-fill` is the seed in
 * both, for the surfaces that carry a white label. `--pt-accent-deep` is the light-mode ink even when the
 * canvas is dark, because the avatar disc is filled rather than written with it, and a pale ink would put
 * white initials under 4.5:1.
 */
export function accentValues(mode: ResolvedTheme, accent: AccentKey): string[] {
  const ramp = ACCENTS[accent][mode]
  const light = ACCENTS[accent].light
  const dark = ACCENTS[accent].dark
  const tab = mode === 'light' ? light.seed : dark.tabInk
  return [
    mode === 'light' ? light.seed : dark.ink,
    ramp.seed,
    mode === 'light' ? light.ink : dark.ink,
    ramp.rgb,
    ramp.tint,
    ramp.tintSoft,
    tab,
    light.ink,
    light.seed,
    ramp.grad[0],
    ramp.grad[1],
    ramp.grad[2],
    ramp.grad[3],
  ]
}

/**
 * Puts the ramp on the document so the stylesheet picks it up. Called from `applyDocumentTheme` before
 * React mounts, which is what keeps a reload from flashing brand violet.
 */
export function applyAccentValues(mode: ResolvedTheme, accent: AccentKey): void {
  if (typeof document === 'undefined') return
  const values = accentValues(mode, accent)
  ACCENT_VARS.forEach((name, index) => {
    document.documentElement.style.setProperty(name, values[index])
  })
}
