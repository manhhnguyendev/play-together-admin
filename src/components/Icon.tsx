import type { LucideIcon } from 'lucide-react'
import type { CSSProperties } from 'react'

/**
 * Every glyph in the console is drawn at one optical weight. Lucide's shapes are 24-unit strokes, so
 * a raw 24px glyph reads visibly heavier than the 12.5px text next to it; pinning size and stroke here
 * keeps the sider, buttons and tiles consistent instead of re-tuning it at each call site.
 */
export function Icon({
  glyph: Glyph,
  size = 16,
  strokeWidth = 1.75,
  className,
  style,
  spin = false,
}: {
  glyph: LucideIcon
  size?: number
  /** Lucide ships 1.5 and 2 as the visual weights; 1.75 is the midpoint that matches 12.5px labels. */
  strokeWidth?: 1.5 | 1.75 | 2
  className?: string
  style?: CSSProperties
  /** For a glyph standing in for AntD's `icon={<ReloadOutlined spin />}`, which cannot be passed through. */
  spin?: boolean
}) {
  return (
    <Glyph
      size={size}
      strokeWidth={strokeWidth}
      className={spin ? `pt-icon-spin ${className ?? ''}`.trim() : className}
      // Lucide emits a raw <svg>, which sits on the text baseline; AntD's own glyphs were font glyphs and
      // sat mid-line. Without this a glyph inside a button label rides a couple of pixels above the words.
      style={{ verticalAlign: '-0.18em', ...style }}
      aria-hidden="true"
    />
  )
}
