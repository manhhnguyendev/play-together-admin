import type { ReactNode } from 'react'

/**
 * Title + description, with the page's actions on the right. The section a page belongs to is not
 * repeated here as a kicker: the header breadcrumb already reads "Vận hành › Đơn thuê", and an
 * uppercase eyebrow above every h1 is the single most recognisable generated-UI tell.
 */
export function PageHeader({
  title,
  description,
  extra,
}: {
  title: string
  description?: string
  extra?: ReactNode
}) {
  return (
    <div className="pt-page-head pt-rise">
      <div style={{ minWidth: 0 }}>
        <h1 className="pt-page-title">{title}</h1>
        {description ? <p className="pt-page-desc">{description}</p> : null}
      </div>
      {extra ? <div className="pt-page-actions">{extra}</div> : null}
    </div>
  )
}