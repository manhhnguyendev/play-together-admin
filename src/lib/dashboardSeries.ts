import type { AdminOrderRowDto } from '@/api/types'

export interface SeriesPoint {
  key: string
  label: string
  fullLabel: string
  created: number
  settled: number
  revenue: number
}

const DAY_MS = 86_400_000

const startOfDay = (value: Date): Date =>
  new Date(value.getFullYear(), value.getMonth(), value.getDate())

const dayKey = (value: Date): string =>
  `${value.getFullYear()}-${value.getMonth()}-${value.getDate()}`

/**
 * Buckets real orders into the period the operator picked: hours for "today",
 * local days otherwise. `settled` follows endedAt, not createdAt, so a session
 * booked last week and finished today lands on today's line.
 */
export function buildOrderSeries(
  rows: AdminOrderRowDto[],
  days: number,
  now: Date = new Date(),
): SeriesPoint[] {
  const base = startOfDay(now)
  const points: SeriesPoint[] = []
  const byKey = new Map<string, SeriesPoint>()

  const push = (point: SeriesPoint) => {
    points.push(point)
    byKey.set(point.key, point)
  }

  if (days === 0) {
    for (let hour = 0; hour < 24; hour += 1) {
      push({
        key: `h${hour}`,
        label: `${hour}h`,
        fullLabel: `${String(hour).padStart(2, '0')}:00 hôm nay`,
        created: 0,
        settled: 0,
        revenue: 0,
      })
    }
  } else {
    for (let back = days; back >= 0; back -= 1) {
      const day = new Date(base.getTime() - back * DAY_MS)
      push({
        key: dayKey(day),
        label: `${day.getDate()}/${day.getMonth() + 1}`,
        fullLabel: day.toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric' }),
        created: 0,
        settled: 0,
        revenue: 0,
      })
    }
  }

  const lower = days === 0 ? base : new Date(base.getTime() - days * DAY_MS)
  const upper = days === 0 ? new Date(base.getTime() + DAY_MS) : new Date(base.getTime() + DAY_MS)

  const bucketOf = (iso: string): SeriesPoint | undefined => {
    const at = new Date(iso)
    if (Number.isNaN(at.getTime()) || at < lower || at >= upper) return undefined
    return byKey.get(days === 0 ? `h${at.getHours()}` : dayKey(startOfDay(at)))
  }

  for (const row of rows) {
    const created = bucketOf(row.createdAt)
    if (created) {
      created.created += 1
      created.revenue += row.totalPrice
    }
    if (row.status === 'SETTLED' && row.endedAt) {
      const settled = bucketOf(row.endedAt)
      if (settled) settled.settled += 1
    }
  }

  return points
}

/** Rounds a chart ceiling up to a multiple of four so the four gridline ticks stay whole orders. */
export function niceCeiling(value: number): number {
  return Math.max(4, Math.ceil(value / 4) * 4)
}