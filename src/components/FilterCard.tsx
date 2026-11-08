import type { ReactNode } from 'react'

/** The filter row of every list page: one hairline toolbar, wrapping controls, one gap rhythm. */
export function FilterCard({ children }: { children: ReactNode }) {
  return <div className="pt-toolbar pt-rise">{children}</div>
}