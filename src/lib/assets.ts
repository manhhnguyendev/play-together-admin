import { API_URL } from '@/api/client'

/**
 * Origin of the API without the version prefix: local uploads are published at `/uploads/...`,
 * outside `api/v2`, so this is what a stored root-relative path is joined onto.
 */
export function assetOrigin(): string {
  return API_URL.replace(/\/api\/v\d+\/?$/, '')
}

/**
 * Absolute URLs (a Google photo, a future CDN object) are already loadable; root-relative paths
 * stored by the local upload driver need the API origin in front of them.
 */
export function resolveAssetUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined
  return url.startsWith('/') ? `${assetOrigin()}${url}` : url
}

/**
 * A list cell draws a face or a logo at 40–64px. When the server made a 320px copy of the picture, use
 * it; an external photo (a Google avatar) has no copy, and a picture that never needed one has none
 * either, so the original is the fallback rather than an empty frame.
 */
export function gridImageSource(
  thumbnail: string | null | undefined,
  full: string | null | undefined,
): string | undefined {
  return resolveAssetUrl(thumbnail ?? full)
}

/**
 * What the `avatarUrl` field accepts: an absolute http(s) URL, or a root-relative path such as
 * `/uploads/2026-11/x.jpg` — the shape the upload button writes. AntD's built-in `type: 'url'` rule
 * rejects the second shape, which is why the console had to keep pasting absolute links.
 */
export function isStorableImageUrl(value: string): boolean {
  return /^https?:\/\/\S+$/.test(value) || /^\/[A-Za-z0-9._~%/-]+$/.test(value)
}
