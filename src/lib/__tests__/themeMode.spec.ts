import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolveTheme, useThemeMode } from '@/lib/themeMode'

afterEach(() => {
  vi.unstubAllGlobals()
  useThemeMode.setState({ mode: 'system', systemDark: false })
})

describe('resolveTheme', () => {
  it('theo hệ thống thì bám preference của hệ điều hành', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
  })

  it('lựa chọn tường minh luôn thắng hệ thống', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })
})

describe('useThemeMode', () => {
  it('mặc định theo hệ thống khi chưa có lựa chọn lưu', () => {
    expect(useThemeMode.getState().mode).toBe('system')
  })

  it('setMode đổi chế độ và lưu vào localStorage', () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    })

    useThemeMode.getState().setMode('dark')

    expect(useThemeMode.getState().mode).toBe('dark')
    expect(store.get('pt_admin_theme')).toBe('dark')
  })
})