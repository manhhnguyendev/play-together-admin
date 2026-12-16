import type { ResolvedTheme } from './theme'

/**
 * Every hue the console can be dressed in.
 *
 * The brand violet carries the values the console has always shipped with, verbatim, so switching this
 * feature on changes nothing until somebody picks a different row. The others are derived from one seed
 * per mode and then verified, not guessed: `designContract.spec.ts` re-computes each pair against the
 * same floors the violet was chosen on — a white button label on the seed, the seed as text on a card,
 * and the accent ink on its own selected-background tint.
 */
export interface AccentRamp {
  /** Fills: primary buttons, the selected tab, the focus ring, the sidebar trigger. */
  seed: string
  /** The accent when it is the ink itself: selected menu label, sidebar trigger glyph. */
  ink: string
  /** Selected row, active menu item, the sidebar trigger ground. */
  tint: string
  /** One step lighter than `tint`: hover. */
  tintSoft: string
  /** `seed` split into channel triplets, for the washes that need an alpha. */
  rgb: string
  /** The four stops of the login and header wash, darkest first; the last is the seed in light mode. */
  grad: readonly [string, string, string, string]
}

export interface DarkAccentRamp extends AccentRamp {
  /** Links, which need the floor on the card ground rather than under a white label. */
  link: string
  /** Selected tab and current page number, which sit on the dark card rather than in a tint. */
  tabInk: string
  /** Hovering one of those, one step brighter still. */
  tabHover: string
}

export interface Accent {
  label: string
  light: AccentRamp
  dark: DarkAccentRamp
}

export type AccentKey = keyof typeof ACCENTS

export const ACCENTS = {
  violet: {
    label: 'Tím',
    light: { seed: '#5B51D8', ink: '#473EB0', tint: '#EFECFF', tintSoft: '#F4F3FF', rgb: '91, 81, 216', grad: ['#2F2A72', '#40389C', '#4E46C4', '#5B51D8'] },
    dark: {
      seed: '#6E64F0',
      ink: '#BCB3FF',
      tint: '#2C2E52',
      tintSoft: '#20223A',
      rgb: '110, 100, 240',
      grad: ['#171632', '#232047', '#2C2E52', '#34346B'],
      link: '#9C95FC',
      tabInk: '#A9A2F7',
      tabHover: '#C4BDFB',
    },
  },
  blue: {
    label: 'Xanh dương',
    light: { seed: '#2B5CC9', ink: '#254FAD', tint: '#ECF0FA', tintSoft: '#F4F7FC', rgb: '43, 92, 201', grad: ['#1F3371', '#234190', '#274FAE', '#2B5CC9'] },
    dark: {
      seed: '#4281F5',
      ink: '#A1C0FA',
      tint: '#202F4E',
      tintSoft: '#1D273D',
      rgb: '66, 129, 245',
      grad: ['#1E2751', '#213061', '#263D78', '#2D4E97'],
      link: '#8EB3F9',
      tabInk: '#8EB3F9',
      tabHover: '#B7CFFB',
    },
  },
  teal: {
    label: 'Xanh cổ vịt',
    light: { seed: '#0E7490', ink: '#0C647C', tint: '#E9F2F5', tintSoft: '#F3F8F9', rgb: '14, 116, 144', grad: ['#133D59', '#11506C', '#10637F', '#0E7490'] },
    dark: {
      seed: '#0991B3',
      ink: '#84C8D9',
      tint: '#153341',
      tintSoft: '#162935',
      rgb: '9, 145, 179',
      grad: ['#152A47', '#143451', '#124260', '#105675'],
      link: '#6BBDD1',
      tabInk: '#6BBDD1',
      tabHover: '#A2D5E2',
    },
  },
  green: {
    label: 'Xanh lá',
    light: { seed: '#15794E', ink: '#126843', tint: '#EAF3EF', tintSoft: '#F3F8F6', rgb: '21, 121, 78', grad: ['#16403E', '#165343', '#156749', '#15794E'] },
    dark: {
      seed: '#089662',
      ink: '#84CBB1',
      tint: '#153430',
      tintSoft: '#162A2B',
      rgb: '8, 150, 98',
      grad: ['#152A3A', '#13353E', '#124443', '#0F594B'],
      link: '#6BC0A1',
      tabInk: '#6BC0A1',
      tabHover: '#A1D7C3',
    },
  },
  amber: {
    label: 'Hổ phách',
    light: { seed: '#9A6208', ink: '#845407', tint: '#F6F1E9', tintSoft: '#FAF7F3', rgb: '154, 98, 8', grad: ['#4E3620', '#684518', '#825410', '#9A6208'] },
    dark: {
      seed: '#BD780A',
      ink: '#DEBC85',
      tint: '#392E1F',
      tintSoft: '#2C2621',
      rgb: '189, 120, 10',
      grad: ['#32262C', '#3F2E28', '#533924', '#6D491D'],
      link: '#D7AE6C',
      tabInk: '#D7AE6C',
      tabHover: '#E6CCA2',
    },
  },
  rose: {
    label: 'Hồng đỏ',
    light: { seed: '#C0333A', ink: '#A52C32', tint: '#F9EDED', tintSoft: '#FCF5F5', rgb: '192, 51, 58', grad: ['#5E2235', '#802837', '#A22E39', '#C0333A'] },
    dark: {
      seed: '#F54254',
      ink: '#FAA1AA',
      tint: '#44232E',
      tintSoft: '#33202A',
      rgb: '245, 66, 84',
      grad: ['#3B1D37', '#4C213A', '#67263E', '#8A2D44'],
      link: '#F98E98',
      tabInk: '#F98E98',
      tabHover: '#FBB7BE',
    },
  },
} as const satisfies Record<string, Accent>

export const DEFAULT_ACCENT: AccentKey = 'violet'

export const accentRamp = (mode: ResolvedTheme, accent: AccentKey): AccentRamp & Partial<DarkAccentRamp> =>
  ACCENTS[accent][mode] as AccentRamp & Partial<DarkAccentRamp>
