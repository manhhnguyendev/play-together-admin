import { afterEach, describe, expect, it, vi } from 'vitest'
import { ACCENTS, DEFAULT_ACCENT } from '@/accent'
import { ACCENT_VARS, accentValues, useAccent } from '@/lib/accentMode'

afterEach(() => {
  vi.unstubAllGlobals()
  useAccent.setState({ accent: DEFAULT_ACCENT })
})

describe('accentValues', () => {
  it('answers one value per declared custom property', () => {
    // The two lists are hand-ordered in step; a new property added to one and not the other would
    // silently shift every colour after it.
    for (const key of Object.keys(ACCENTS) as (keyof typeof ACCENTS)[]) {
      for (const mode of ['light', 'dark'] as const) {
        expect(accentValues(mode, key), `${key}/${mode}`).toHaveLength(ACCENT_VARS.length)
      }
    }
  })

  it('writes six-digit colours and a channel triplet, which is all the stylesheet can consume', () => {
    for (const mode of ['light', 'dark'] as const) {
      const [accent, fill, ink, rgb, tint, tintSoft, tab, deep, avatarTo, g1, g2, g3, g4] =
        accentValues(mode, DEFAULT_ACCENT)
      for (const hex of [accent, fill, ink, tint, tintSoft, tab, deep, avatarTo, g1, g2, g3, g4]) {
        expect(hex).toMatch(/^#[0-9a-fA-F]{6}$/)
      }
      expect(rgb).toMatch(/^\d{1,3}, \d{1,3}, \d{1,3}$/)
    }
  })

  it('keeps the brand hue on the values the console shipped with', () => {
    expect(accentValues('light', 'violet').slice(0, 3)).toEqual(['#5B51D8', '#5B51D8', '#473EB0'])
    expect(accentValues('dark', 'violet').slice(0, 3)).toEqual(['#BCB3FF', '#6E64F0', '#BCB3FF'])
  })
})

describe('useAccent', () => {
  it('starts on the brand hue when nothing is stored', () => {
    expect(useAccent.getState().accent).toBe(DEFAULT_ACCENT)
  })

  it('setAccent changes the hue and remembers it under its own key', () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    })

    useAccent.getState().setAccent('teal')

    expect(useAccent.getState().accent).toBe('teal')
    expect(store.get('pt_admin_accent')).toBe('teal')
    // Independent of the canvas choice, so picking a hue while on light survives going dark.
    expect(store.get('pt_admin_theme')).toBeUndefined()
  })
})
