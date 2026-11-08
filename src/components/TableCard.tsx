import { Card } from 'antd'
import type { ReactNode } from 'react'

/**
 * The table card frames its grid with a real inset. A table glued to the border reads unfinished,
 * and the tinted header band touching the card edge makes the frame look like it was never styled;
 * 16px also brings the first column back onto the same rhythm as the filter toolbar above it.
 * The padding lives in CSS, not in an inline style, so the phone breakpoint can take it back.
 */
export function TableCard({ children }: { children: ReactNode }) {
  return (
    <Card className="pt-table-card pt-rise">
      {children}
    </Card>
  )
}