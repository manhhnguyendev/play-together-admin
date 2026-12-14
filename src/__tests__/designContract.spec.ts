import { describe, expect, it } from 'vitest'

import { brandThemes, type ResolvedTheme } from '@/theme'
import css from '../index.css?raw'

/**
 * Contrast is a build-time property of this palette, so it is asserted here instead of left to a
 * browser audit nobody re-runs. Each pair below is one the console actually paints.
 */
const LIGHT_CARD = '#FFFFFF'
const DARK_CARD = '#181B24'
const FLOOR = 4.5

const toRgb = (hex: string) => {
  const s = hex.replace('#', '')
  return [0, 2, 4].map((i) => Number.parseInt(s.slice(i, i + 2), 16))
}
const channel = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
const luminance = (rgb: number[]) => 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2])
const ratio = (a: number[], b: number[]) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}
const over = (fg: number[], alpha: number, bg: string) => fg.map((v, i) => v * alpha + toRgb(bg)[i] * (1 - alpha))

// AntD's dark algorithm re-shades every colour seed before it reaches the screen; 0.87 is the factor
// measured off the rendered console (docs/product-audit.md §58).
const DARK_RESHADE = 0.87

function tokenOf(mode: ResolvedTheme, name: string): string {
  const value = (brandThemes[mode].token ?? {}) as Record<string, string>
  if (typeof value[name] !== 'string') throw new Error(`${mode}.${name} is missing from the brand theme`)
  return value[name]
}

const TONE_LINE =
  /^(.*?)\.pt-status\[data-tone='([a-z]+)'\] \{ --st: (#[0-9a-fA-F]{6}); --st-bg: rgba\((\d+), (\d+), (\d+), ([\d.]+)\);/gm

const tones = [...css.matchAll(TONE_LINE)].map((m) => {
  const dark = m[1].includes("data-theme='dark'")
  return {
    name: `${dark ? 'dark' : 'light'}/${m[2]}`,
    text: toRgb(m[3]),
    ground: over([Number(m[4]), Number(m[5]), Number(m[6])], Number(m[7]), dark ? DARK_CARD : LIGHT_CARD),
  }
})

// Period-over-period chips carry meaning by colour alone, so they inherit the same floor as the
// status pills.
const DELTA_LINE =
  /^(.*?)\.pt-delta\[data-tone='([a-z]+)'\] \{ --dl: (#[0-9a-fA-F]{6}); --dl-bg: rgba\((\d+), (\d+), (\d+), ([\d.]+)\);/gm

const deltas = [...css.matchAll(DELTA_LINE)].map((m) => {
  const dark = m[1].includes("data-theme='dark'")
  return {
    name: `${dark ? 'dark' : 'light'}/${m[2]}`,
    text: toRgb(m[3]),
    ground: over([Number(m[4]), Number(m[5]), Number(m[6])], Number(m[7]), dark ? DARK_CARD : LIGHT_CARD),
  }
})

describe('palette contrast floor', () => {
  it('reads every status tone from both themes', () => {
    expect(tones).toHaveLength(18)
    expect(new Set(tones.map((t) => t.name.split('/')[0]))).toEqual(new Set(['light', 'dark']))
  })

  it.each(tones.map((t) => [t.name, t] as const))('%s pill label clears the floor on its own tint', (_name, t) => {
    expect(ratio(t.text, t.ground)).toBeGreaterThanOrEqual(FLOOR)
  })

  // The dark algorithm pulls these seeds down; someone "tidying" them back to the brand hues
  // would silently undo the fix, so the *rendered* value is what is asserted.
  it.each(['colorError', 'colorSuccess', 'colorWarning', 'colorLink'] as const)('%s reads legibly once re-shaded', (name) => {
    const raw = tokenOf('dark', name)
    expect(raw, 'dark.colorLink must stay a plain hex').toMatch(/^#[0-9a-fA-F]{6}$/)
    expect(ratio(toRgb(raw).map((v) => v * DARK_RESHADE), toRgb(DARK_CARD))).toBeGreaterThanOrEqual(FLOOR)
  })

  it.each(['colorTextSecondary', 'colorTextTertiary', 'colorTextPlaceholder'] as const)(
    'light %s stays legible on a card',
    (name) => {
      expect(ratio(toRgb(tokenOf('light', name)), toRgb(LIGHT_CARD))).toBeGreaterThanOrEqual(FLOOR)
    },
  )
})

describe('period delta contrast floor', () => {
  it('reads every delta tone from both themes', () => {
    expect(deltas).toHaveLength(6)
    expect(new Set(deltas.map((t) => t.name))).toEqual(
      new Set(['light/good', 'light/bad', 'light/flat', 'dark/good', 'dark/bad', 'dark/flat']),
    )
  })

  it.each(deltas.map((t) => [t.name, t] as const))('%s chip label clears the floor on its own tint', (_name, t) => {
    expect(ratio(t.text, t.ground)).toBeGreaterThanOrEqual(FLOOR)
  })
})

describe('icon family', () => {
  // Read through Vite rather than node:fs so the app tsconfig keeps its browser-only `types` list.
  const sources = import.meta.glob<string>('../**/*.tsx', {
    query: '?raw',
    import: 'default',
    eager: true,
  })
  const names = Object.keys(sources)

  it('scans the whole component tree', () => {
    expect(names.length).toBeGreaterThan(20)
  })

  it('leaves no AntD icon glyphs behind', () => {
    const offenders = names.filter((n) => sources[n].includes('@ant-design/icons'))
    expect(offenders).toEqual([])
  })

  // A raw <Users /> at each call site would re-pick size and weight per screen, which is how the
  // console ended up with three optical weights before.
  it('draws Lucide glyphs through the shared shell only', () => {
    const offenders = names
      .filter((n) => n !== '../components/Icon.tsx')
      .filter((n) => sources[n].includes("from 'lucide-react'") && !sources[n].includes('@/components/Icon'))
    expect(offenders).toEqual([])
  })
})

describe('motion contract', () => {
  it('stops the refresh glyph under reduced motion', () => {
    const block = css.match(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n\}/)?.[0] ?? ''
    expect(block).toMatch(/\.pt-icon-spin\s*\{[^}]*animation:\s*none/)
  })

  /**
   * AntD animates the sider and the menu root with `transition: width`, so a collapse reflows the whole
   * console for 200ms. Measured on the running page, the only menu node that renders afterwards animates
   * `border-color, background-color` (paint, no reflow) and there is no submenu or popup node at all, so
   * the remaining `.ant-menu` rules that name layout properties never meet an element. This block is what
   * keeps that true; without it the rail goes back to reflowing.
   */
  it('snaps the sider instead of animating its width', () => {
    const block = css.match(/\.pt-sider\.ant-layout-sider,[\s\S]*?\n\}/)?.[0] ?? ''
    for (const selector of [
      '.pt-sider .ant-layout-sider-children',
      'ul.pt-nav.ant-menu',
      'ul.pt-nav.ant-menu .ant-menu-item-icon',
      'ul.pt-nav.ant-menu .ant-menu-title-content',
    ]) {
      expect(block, selector).toContain(selector)
    }
    expect(block).toMatch(/transition:\s*none/)
  })

  it.each(['light', 'dark'] as const)('%s ships no overshoot easing', (mode) => {
    for (const name of ['motionEaseOutBack', 'motionEaseInBack'] as const) {
      const points = tokenOf(mode, name).match(/-?[\d.]+/g)!.map(Number)
      expect(points.every((p) => p >= 0 && p <= 1), `${mode}.${name}`).toBe(true)
    }
  })
})
