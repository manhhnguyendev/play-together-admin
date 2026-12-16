import { describe, expect, it } from 'vitest'

import { ACCENTS, DEFAULT_ACCENT, type AccentKey } from '@/accent'
import { brandThemes, buildTheme, type ResolvedTheme } from '@/theme'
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

describe('list imagery', () => {
  const sources = import.meta.glob<string>('../**/*.tsx', {
    query: '?raw',
    import: 'default',
    eager: true,
  })

  /**
   * The API stores a 320px WebP beside every picture it hosts, and a table of forty of them is the
   * page that most needs it. Reaching for `avatarUrl` directly still renders, which is why this is a
   * gate rather than a code-review note.
   */
  it('draws every row avatar from the grid copy', () => {
    const offenders = Object.keys(sources)
      // The charity editor previews the exact string being typed, so it has no copy to prefer.
      .filter((n) => !n.endsWith('/CharitiesPage.tsx'))
      .filter((n) => /<Avatar[^>]*resolveAssetUrl\([^)]*[aA]vatarUrl/.test(sources[n] ?? ''))
    expect(offenders).toEqual([])
  })

  it('prefers the copy at both row cells the console lists', () => {
    expect(sources['../pages/UsersPage.tsx']).toContain('gridImageSource(user.avatarThumbUrl, user.avatarUrl)')
    expect(sources['../pages/CharitiesPage.tsx']).toContain('gridImageSource(row.avatarThumbUrl, row.avatarUrl)')
  })
})

describe('accent ramps', () => {
  const keys = Object.keys(ACCENTS) as AccentKey[]
  const tokenOfAccent = (accent: AccentKey, mode: ResolvedTheme) =>
    (buildTheme(mode, accent).token ?? {}) as Record<string, string>
  const compOfAccent = (accent: AccentKey, mode: ResolvedTheme, component: string, name: string) =>
    String(((buildTheme(mode, accent).components ?? {}) as Record<string, Record<string, string>>)[component]?.[name])

  it('offers more than the brand hue and starts with it', () => {
    expect(keys.length).toBeGreaterThanOrEqual(4)
    expect(keys[0]).toBe(DEFAULT_ACCENT)
    expect(ACCENTS[DEFAULT_ACCENT].label).toBe('Tím')
  })

  it.each(keys)('%s fills a button with a legible white label in both canvases', (key) => {
    const l = tokenOfAccent(key, 'light')
    const d = tokenOfAccent(key, 'dark')
    // AntD's dark algorithm re-shades the seed before it reaches the fill (docs §58 measured 0.87).
    expect(ratio(toRgb('#FFFFFF'), toRgb(d.colorPrimary).map((v) => v * DARK_RESHADE)), `${key} dark fill`)
      .toBeGreaterThanOrEqual(FLOOR)
    expect(ratio(toRgb('#FFFFFF'), toRgb(l.colorPrimary)), `${key} light fill`).toBeGreaterThanOrEqual(FLOOR)
  })

  it.each(keys)('%s writes its accent ink legibly on the grounds it is used on', (key) => {
    const light = ACCENTS[key].light
    const dark = ACCENTS[key].dark
    expect(ratio(toRgb(light.ink), toRgb(LIGHT_CARD)), `${key} light ink on card`).toBeGreaterThanOrEqual(FLOOR)
    expect(ratio(toRgb(light.ink), toRgb(light.tint)), `${key} light ink on tint`).toBeGreaterThanOrEqual(FLOOR)
    expect(ratio(toRgb(dark.ink), toRgb(DARK_CARD)), `${key} dark ink on card`).toBeGreaterThanOrEqual(FLOOR)
    expect(ratio(toRgb(dark.ink), toRgb(dark.tint)), `${key} dark ink on tint`).toBeGreaterThanOrEqual(FLOOR)
    expect(ratio(toRgb(dark.tabInk), toRgb(DARK_CARD)), `${key} dark tab ink on card`).toBeGreaterThanOrEqual(FLOOR)
  })

  it.each(keys)('%s reaches the stylesheet through the same ramp the theme uses', (key) => {
    // A hue the AntD tokens know but the CSS does not would leave half the console violet on selection.
    const declared = [
      ACCENTS[key].light.seed,
      ACCENTS[key].dark.seed,
      ACCENTS[key].light.ink,
      ACCENTS[key].dark.ink,
    ]
    for (const hex of declared) {
      expect(hex).toMatch(/^#[0-9a-fA-F]{6}$/)
    }
    expect(compOfAccent(key, 'light', 'Menu', 'itemSelectedColor')).toBe(ACCENTS[key].light.ink)
    expect(compOfAccent(key, 'dark', 'Menu', 'itemSelectedBg')).toBe(ACCENTS[key].dark.tint)
    expect(compOfAccent(key, 'dark', 'Tabs', 'itemSelectedColor')).toBe(ACCENTS[key].dark.tabInk)
  })

  it('keeps the shipped brand values for the default accent', () => {
    // The palette picker must not move the console nobody chose to re-dress.
    expect(buildTheme('light', DEFAULT_ACCENT)).toEqual(brandThemes.light)
    expect(buildTheme('dark', DEFAULT_ACCENT)).toEqual(brandThemes.dark)
    expect(ACCENTS[DEFAULT_ACCENT].dark.link).toBe(tokenOf('dark', 'colorLink'))
  })

  it('paints the brand hue only through custom properties', () => {
    // Any rule that hardcodes a hue keeps it after somebody picks another accent. A literal is only
    // allowed where a custom property declares its fallback — the values that dress the page before the
    // store runs — and for the `purple` status tone, which is a data category rather than chrome.
    const offenders = css
      .split('\n')
      .map((line, index) => ({ line, number: index + 1 }))
      .filter(({ line }) => /#6E64F0|#6e64f0|#473EB0|#473eb0|#BCB3FF|#bcb3ff|#A9A2F7|#a9a2f7|#C4BDFB|#c4bdfb|#5B51D8|#5b51d8|rgba\(110, 100, 240/i.test(line))
      .filter(({ line }) => !/^\s*--pt-[a-z0-9-]+:\s*\S/.test(line))
      .filter(({ line }) => !/\.pt-status\[data-tone='purple'\]/.test(line))
    expect(offenders).toEqual([])
    expect(css).toContain('var(--pt-accent-rgb)')
    expect(css).toContain('var(--pt-grad-1)')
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
