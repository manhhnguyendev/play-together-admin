import { create } from 'zustand'
import { applyAccentValues, useAccent } from '@/lib/accentMode'
import { canvasColor, type ResolvedTheme } from '@/theme'

export type ThemeMode = 'light' | 'dark' | 'system'

const STORAGE_KEY = 'pt_admin_theme'

const schemeQuery =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : undefined

function readStoredMode(): ThemeMode {
  if (typeof localStorage === 'undefined') return 'system'
  const raw = localStorage.getItem(STORAGE_KEY)
  return raw === 'light' || raw === 'dark' ? raw : 'system'
}

interface ThemeModeState {
  mode: ThemeMode
  systemDark: boolean
  setMode: (mode: ThemeMode) => void
}

export const useThemeMode = create<ThemeModeState>((set) => ({
  mode: readStoredMode(),
  systemDark: schemeQuery?.matches ?? false,
  setMode: (mode) => {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, mode)
    set({ mode })
  },
}))

export function resolveTheme(mode: ThemeMode, systemDark: boolean): ResolvedTheme {
  return mode === 'system' ? (systemDark ? 'dark' : 'light') : mode
}

export function useResolvedTheme(): ResolvedTheme {
  const mode = useThemeMode((state) => state.mode)
  const systemDark = useThemeMode((state) => state.systemDark)
  return resolveTheme(mode, systemDark)
}

// Runs at module scope so a dark reload paints the right canvas before React mounts.
function applyDocumentTheme(): void {
  if (typeof document === 'undefined') return
  const { mode, systemDark } = useThemeMode.getState()
  const resolved = resolveTheme(mode, systemDark)
  document.documentElement.dataset.theme = resolved
  document.documentElement.style.setProperty('--pt-canvas', canvasColor[resolved])
  applyAccentValues(resolved, useAccent.getState().accent)
}

schemeQuery?.addEventListener('change', (event) => {
  useThemeMode.setState({ systemDark: event.matches })
})
useThemeMode.subscribe(applyDocumentTheme)
useAccent.subscribe(applyDocumentTheme)
applyDocumentTheme()