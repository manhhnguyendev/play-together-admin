import { formatMoney, formatNumber } from '@/lib/format'
import {
  ADMIN_TIER_LABELS,
  CONFIG_KEY_LABELS,
  USER_ROLE_LABELS,
  formatBasisPoints,
  labelOf,
  statusLabel,
} from '@/lib/labels'

/**
 * The audit trail stores a raw change object. Operators read a sentence, so the
 * feed turns it into plain words: identifiers never reach the screen, enums go
 * through the shared label maps, and an edit that changed no value still names
 * the fields it saved.
 */
export interface AuditSummaryInput {
  detail: Record<string, unknown> | null
  reason: string | null
}

const FIELD_LABELS: Record<string, string> = {
  isActive: 'Trạng thái hoạt động',
  isPlayer: 'Vai trò người chơi',
  role: 'Loại tài khoản',
  adminRole: 'Quyền quản trị',
  status: 'Trạng thái',
  organizationName: 'Tên tổ chức',
  information: 'Thông tin giới thiệu',
  address: 'Địa chỉ',
  contactEmail: 'Email liên hệ',
  phone: 'Số điện thoại',
  avatarUrl: 'Ảnh đại diện',
  name: 'Tên',
  displayName: 'Tên hiển thị',
  otherNames: 'Tên gọi khác',
  shortName: 'Tên viết tắt',
  description: 'Mô tả',
  no: 'Thứ tự hạng',
  gameTypeIds: 'Thể loại game',
  enabled: 'Chế độ bảo trì',
  decision: 'Kết quả xử lý',
  amount: 'Số tiền',
  refundAmount: 'Tiền hoàn',
  points: 'Điểm hành vi',
  satisfaction: 'Điểm hài lòng',
  recipients: 'Số người nhận',
  title: 'Tiêu đề thông báo',
  value: 'Giá trị',
  charity: 'Tổ chức từ thiện',
  email: 'Email',
  accountLocked: 'Khoá tài khoản',
}

const STRUCTURE_KEYS = new Set(['before', 'after', 'fields', 'key'])
const ID_KEYS = new Set(['id', 'entityId', 'userId', 'authorId', 'orderId', 'targetId', 'rateeId', 'gameId'])
const ZERO_IS_NO_CHANGE = new Set(['points', 'satisfaction', 'refundAmount'])
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ENUM_PATTERN = /^[A-Z][A-Z_]+$/
const MAX_PARTS = 4
const MAX_FIELD_NAMES = 4
const MAX_TEXT = 70

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const fieldNames = (values: readonly unknown[]): string => {
  const names = values
    .filter((value): value is string => typeof value === 'string')
    .map((value) => labelOf(FIELD_LABELS, value))
  const shown = names.slice(0, MAX_FIELD_NAMES).join(', ')
  return names.length > MAX_FIELD_NAMES ? `${shown}…` : shown
}

const configValue = (key: string, value: number): string => {
  if (key === 'order.platform_fee_bps') return formatBasisPoints(value)
  if (key === 'system.maintenance_mode') return value === 1 ? 'Bật' : 'Tắt'
  if (key.endsWith('_hours')) return `${formatNumber(value)} giờ`
  if (key.endsWith('_minutes')) return `${formatNumber(value)} phút`
  return formatNumber(value)
}

const signed = (value: number): string => `${value > 0 ? '+' : ''}${formatNumber(value)}`

const enumText = (key: string, value: string): string => {
  if (key === 'role') return labelOf(USER_ROLE_LABELS, value)
  if (key === 'adminRole') return ADMIN_TIER_LABELS[value as keyof typeof ADMIN_TIER_LABELS] ?? value
  return statusLabel(value)
}

/** Null means "nothing worth showing", which is how identifiers drop out. */
const valueText = (key: string, value: unknown, configKey?: string): string | null => {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'boolean') {
    if (key === 'isActive') return value ? 'Đang hoạt động' : 'Đã khoá'
    if (key === 'accountLocked') return value ? 'Có' : 'Không'
    return value ? 'Bật' : 'Tắt'
  }
  if (typeof value === 'number') {
    if (key === 'amount' || key === 'refundAmount') return formatMoney(value)
    if (key === 'points' || key === 'satisfaction') return signed(value)
    if (key === 'recipients') return `${formatNumber(value)} người nhận`
    if (configKey) return configValue(configKey, value)
    return formatNumber(value)
  }
  if (Array.isArray(value)) {
    if (key === 'fields') return fieldNames(value)
    if (key === 'gameTypeIds') return formatNumber(value.length)
    return `${formatNumber(value.length)} mục`
  }
  if (typeof value !== 'string') return null
  if (UUID_PATTERN.test(value)) return null
  if (key === 'avatarUrl') return 'Đã đổi ảnh'
  if (key === 'key') return labelOf(CONFIG_KEY_LABELS, value)
  if (ENUM_PATTERN.test(value)) return enumText(key, value)
  return value.length > MAX_TEXT ? `${value.slice(0, MAX_TEXT)}…` : value
}

const changeParts = (detail: Record<string, unknown>, configKey?: string): string[] => {
  const before = detail.before
  const after = detail.after
  if (isRecord(before) || isRecord(after)) {
    const from = isRecord(before) ? before : {}
    const to = isRecord(after) ? after : {}
    return [...new Set([...Object.keys(from), ...Object.keys(to)])]
      .filter((key) => !ID_KEYS.has(key))
      .map((key) => ({
        label: labelOf(FIELD_LABELS, key),
        from: valueText(key, from[key], configKey),
        to: valueText(key, to[key], configKey),
      }))
      .filter((part) => part.from !== part.to && (part.from !== null || part.to !== null))
      .map((part) => `${part.label}: ${part.from ?? '—'} → ${part.to ?? '—'}`)
  }
  if (before === undefined && after === undefined) return []
  const subject = configKey ? labelOf(CONFIG_KEY_LABELS, configKey) : 'Trạng thái'
  const from = valueText('value', before, configKey) ?? '—'
  const to = valueText('value', after, configKey) ?? '—'
  return from === to ? [] : [`${subject}: ${from} → ${to}`]
}

const factParts = (detail: Record<string, unknown>, configKey?: string): string[] =>
  Object.entries(detail)
    .filter(([key]) => !STRUCTURE_KEYS.has(key) && !ID_KEYS.has(key))
    .filter(([key, value]) => !(value === 0 && ZERO_IS_NO_CHANGE.has(key)))
    .map(([key, value]) => {
      const text = valueText(key, value, configKey)
      if (text === null) return null
      if (key === 'recipients') return text
      const label = key === 'value' && configKey ? labelOf(CONFIG_KEY_LABELS, configKey) : labelOf(FIELD_LABELS, key)
      return `${label}: ${text}`
    })
    .filter((part): part is string => part !== null)

export function auditDetailSummary({ detail, reason }: AuditSummaryInput): string {
  const configKey = isRecord(detail) && typeof detail.key === 'string' ? detail.key : undefined
  const changes = detail ? changeParts(detail, configKey) : []
  const facts = detail ? factParts(detail, configKey) : []
  const savedFields =
    changes.length === 0 && detail && Array.isArray(detail.fields) && detail.fields.length > 0
      ? [`Đã lưu: ${fieldNames(detail.fields)}`]
      : []
  const parts = [...changes, ...facts, ...savedFields].slice(0, MAX_PARTS)
  if (parts.length > 0) return parts.join(' · ')
  if (reason) return reason.length > MAX_TEXT * 2 ? `${reason.slice(0, MAX_TEXT * 2)}…` : reason
  return 'Không có chi tiết kèm theo'
}