import { theme as antdTheme, type ThemeConfig } from 'antd'
import { ACCENTS, type AccentKey } from './accent'

export type ResolvedTheme = 'light' | 'dark'

/** Mirrors the app's neutral canvas so both products share one dark ground. */
export const canvasColor: Record<ResolvedTheme, string> = {
  light: '#F6F7FB',
  dark: '#101219',
}

const fontFamily = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"

// AntD's default overshoot curves (1.46 / -0.46 control points) make popups and drawers bounce.
const motionEaseOutBack = 'cubic-bezier(0.22, 1, 0.36, 1)'
const motionEaseInBack = 'cubic-bezier(0.64, 0, 0.78, 0)'

const shared = {
  borderRadius: 10,
  controlHeight: 36,
  fontFamily,
  motionEaseOutBack,
  motionEaseInBack,
}

/**
 * Brand contract: DESIGN.md §5. Dark lifts the action colour so white button labels stay legible;
 * grounds and tints mirror the app's dark palette.
 *
 * Everything with the brand hue in it comes from the accent ramp rather than a literal, because the
 * same hue has to reach the stylesheet too — `index.css` reads the `--pt-accent-*` custom properties that
 * `applyDocumentTheme` writes from the very same table.
 */
export function buildTheme(mode: ResolvedTheme, accent: AccentKey): ThemeConfig {
  const ramp = ACCENTS[accent][mode]

  if (mode === 'light') {
    return {
      algorithm: antdTheme.defaultAlgorithm,
      token: {
        ...shared,
        colorPrimary: ramp.seed,
        colorInfo: ramp.seed,
        // Semantic hues read here are used as *text* (amount signs, empty-state lines, status pills) on
        // white cards, where the brand greens/golds measure 3.9-4.4:1. Darkened to clear 4.5:1.
        colorSuccess: '#157B4B',
        colorWarning: '#95600C',
        colorError: '#C0333A',
        colorBgLayout: canvasColor.light,
        colorBorderSecondary: '#E4E6EF',
        // AntD's default secondary/tertiary/placeholder inks land between 1.8:1 and 4.1:1 on our
        // surfaces; 20 call sites read them, so the floor is raised here rather than per screen.
        colorTextSecondary: '#5A5F73',
        colorTextTertiary: '#666C7E',
        colorTextDescription: '#666C7E',
        colorTextPlaceholder: '#666C7E',
      },
      components: {
        Layout: {
          bodyBg: canvasColor.light,
          headerBg: '#FFFFFF',
          siderBg: canvasColor.light,
          lightSiderBg: canvasColor.light,
          triggerBg: ramp.tint,
          triggerColor: ramp.ink,
        },
        Menu: {
          itemBg: 'transparent',
          itemBorderRadius: 10,
          itemSelectedBg: ramp.tint,
          itemSelectedColor: ramp.ink,
          itemHoverBg: ramp.tintSoft,
        },
        Card: { headerBg: 'transparent' },
        Table: {
          headerBg: '#F0F1F6',
          rowHoverBg: ramp.tintSoft,
          borderColor: '#E4E6EF',
        },
        Button: { defaultShadow: 'none', primaryShadow: 'none', dangerShadow: 'none' },
        Switch: {
          // The off track is 25% ink and the label is solid white, which reads 1.8:1 on a white card.
          // Track inks darken to the neutral family so both states keep a legible white label.
          colorTextQuaternary: '#6F7484',
          colorTextTertiary: '#5A5F73',
        },
      },
    }
  }

  const darkRamp = ACCENTS[accent].dark
  return {
    algorithm: antdTheme.darkAlgorithm,
    token: {
      ...shared,
      colorPrimary: darkRamp.seed,
      colorInfo: darkRamp.seed,
      // AntD's dark algorithm re-shades every colour seed ~13% darker, so the brand hues arrive at
      // 3.1-4.0:1. Each seed below is the measured 4.6:1 value divided back out; the probe in
      // docs/product-audit.md §58 checks the rendered pixel, not this input.
      colorSuccess: '#24B972',
      colorWarning: '#DF9012',
      colorError: '#F67C82',
      colorLink: darkRamp.link,
      colorTextBase: '#F1F2F8',
      colorBgLayout: canvasColor.dark,
      colorBgContainer: '#181B24',
      colorBgElevated: '#20242F',
      colorBorder: '#454C60',
      colorBorderSecondary: '#2A2E3B',
      colorTextSecondary: '#B4B9CB',
      colorTextTertiary: '#8A90A6',
      colorTextDescription: '#8A90A6',
      colorTextPlaceholder: '#8A90A6',
    },
    components: {
      Layout: {
        bodyBg: canvasColor.dark,
        headerBg: '#181B24',
        siderBg: canvasColor.dark,
        lightSiderBg: canvasColor.dark,
        triggerBg: darkRamp.tint,
        triggerColor: darkRamp.ink,
      },
      Menu: {
        itemBg: 'transparent',
        itemBorderRadius: 10,
        itemSelectedBg: darkRamp.tint,
        itemSelectedColor: darkRamp.ink,
        itemHoverBg: darkRamp.tintSoft,
      },
      Card: { headerBg: 'transparent' },
      Table: {
        headerBg: '#20242F',
        rowHoverBg: darkRamp.tintSoft,
        borderColor: '#2A2E3B',
      },
      Button: {
        defaultShadow: 'none',
        primaryShadow: 'none',
        dangerShadow: 'none',
        // A solid danger button fills with colorError, which is now a light red; the white label AntD
        // would put on it reads 3.4:1, so destructive confirmations carry ink instead.
        dangerColor: '#171632',
      },
      // Selected tabs and the current page number take colorPrimary as their ink. That hue is chosen to
      // sit *under* a white label (4.8:1), which makes it only 3.1:1 *on* our container, so both read
      // the accent ink instead.
      Tabs: { itemSelectedColor: darkRamp.tabInk, itemHoverColor: darkRamp.tabHover },
      Pagination: { itemActiveColor: darkRamp.tabInk, itemActiveColorHover: darkRamp.tabHover },
    },
  }
}

export const brandThemes: Record<ResolvedTheme, ThemeConfig> = {
  light: buildTheme('light', 'violet'),
  dark: buildTheme('dark', 'violet'),
}
