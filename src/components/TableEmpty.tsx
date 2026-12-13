import {
  Inbox,
} from 'lucide-react'
import { Icon } from '@/components/Icon'

/** Shared locale.emptyText so no table falls back to the built-in English empty state. */
export function TableEmpty({ description = 'Chưa có dữ liệu nào' }: { description?: string }) {
  return (
    <div className="pt-empty">
      <span className="pt-empty-icon">
        <Icon glyph={Inbox} size={20} />
      </span>
      <span className="pt-empty-title">{description}</span>
    </div>
  )
}