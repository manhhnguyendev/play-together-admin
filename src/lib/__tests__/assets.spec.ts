import { describe, expect, it, vi } from 'vitest'

// `@/api/client` reads localStorage while the module loads, which node-environment specs cannot do.
// The only thing this file needs from it is the configured API base, so stand in a known value and
// assert the exact joined URL.
vi.mock('@/api/client', () => ({ API_URL: 'https://api.test/api/v2' }))

const { assetOrigin, isStorableImageUrl, resolveAssetUrl } = await import('@/lib/assets')

describe('asset URLs', () => {
  it('strips the version prefix from the API origin', () => {
    expect(assetOrigin()).toBe('https://api.test')
  })

  it('joins a root-relative upload onto the API origin', () => {
    expect(resolveAssetUrl('/uploads/2026-11/x.jpg')).toBe('https://api.test/uploads/2026-11/x.jpg')
  })

  it('passes absolute third-party URLs through untouched', () => {
    const google = 'https://lh3.googleusercontent.com/a/ACg8ocQ'
    expect(resolveAssetUrl(google)).toBe(google)
  })

  it('returns undefined for missing values so AntD renders initials', () => {
    expect(resolveAssetUrl(null)).toBeUndefined()
    expect(resolveAssetUrl(undefined)).toBeUndefined()
    expect(resolveAssetUrl('')).toBeUndefined()
  })
})

describe('isStorableImageUrl', () => {
  it('accepts both shapes the backend stores', () => {
    expect(isStorableImageUrl('/uploads/seed/avatar-01.jpg')).toBe(true)
    expect(isStorableImageUrl('/uploads/2026-11/9f0c-7b_2.png')).toBe(true)
    expect(isStorableImageUrl('https://cdn.example.com/a/b.jpg')).toBe(true)
    expect(isStorableImageUrl('http://localhost:3000/uploads/x.jpg')).toBe(true)
  })

  it('rejects anything the API would answer with validation_failed', () => {
    expect(isStorableImageUrl('')).toBe(false)
    expect(isStorableImageUrl('avatar-01.jpg')).toBe(false)
    expect(isStorableImageUrl('/')).toBe(false)
    expect(isStorableImageUrl('data:image/jpeg;base64,/9j/4AAQ')).toBe(false)
    expect(isStorableImageUrl('ftp://example.com/a.jpg')).toBe(false)
    expect(isStorableImageUrl('https://example.com/a b.jpg')).toBe(false)
  })
})
