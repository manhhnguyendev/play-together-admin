import { describe, expect, it, vi } from 'vitest'

// `@/api/client` reads localStorage while the module loads, which node-environment specs cannot do.
// The only thing this file needs from it is the configured API base, so stand in a known value and
// assert the exact joined URL.
vi.mock('@/api/client', () => ({ API_URL: 'https://api.test/api/v2' }))

const { assetOrigin, gridImageSource, isStorableImageUrl, resolveAssetUrl } = await import('@/lib/assets')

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

describe('gridImageSource', () => {
  it('prefers the copy the server made', () => {
    expect(
      gridImageSource('/uploads/2026-12/9f0c-7b2-thumb.webp', '/uploads/2026-12/9f0c-7b2.png'),
    ).toBe('https://api.test/uploads/2026-12/9f0c-7b2-thumb.webp')
  })

  it('falls back to the original when there is no copy', () => {
    expect(gridImageSource(null, '/uploads/2026-12/9f0c-7b2.png')).toBe(
      'https://api.test/uploads/2026-12/9f0c-7b2.png',
    )
    expect(gridImageSource(undefined, '/uploads/2026-12/9f0c-7b2.png')).toBe(
      'https://api.test/uploads/2026-12/9f0c-7b2.png',
    )
  })

  it('passes a Google photo through and stays undefined when there is no picture at all', () => {
    expect(gridImageSource(null, 'https://lh3.googleusercontent.com/a/ACg8ocQ')).toBe(
      'https://lh3.googleusercontent.com/a/ACg8ocQ',
    )
    expect(gridImageSource(null, null)).toBeUndefined()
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
