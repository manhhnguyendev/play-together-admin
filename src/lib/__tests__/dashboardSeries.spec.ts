import { describe, expect, it } from 'vitest'
import type { AdminOrderRowDto } from '@/api/types'
import { buildOrderSeries, niceCeiling } from '@/lib/dashboardSeries'

const NOW = new Date(2026, 10, 7, 15, 30)

const row = (overrides: Partial<AdminOrderRowDto>): AdminOrderRowDto =>
  ({
    id: 'order',
    status: 'SETTLED',
    closeReason: null,
    endedEarlyBy: null,
    hirer: { id: 'h', name: 'Hirer' },
    player: { id: 'p', name: 'Player' },
    hours: 1,
    hourlyRate: 100_000,
    totalPrice: 100_000,
    feeBps: 1000,
    playerPayout: 90_000,
    games: [],
    startsAt: null,
    scheduledEndAt: null,
    endedAt: null,
    disputedAt: null,
    createdAt: new Date(2026, 10, 7, 9, 10).toISOString(),
    ...overrides,
  }) as AdminOrderRowDto

describe('buildOrderSeries', () => {
  it('kỳ hôm nay chia 24 bucket giờ và cộng doanh thu theo giờ tạo', () => {
    const points = buildOrderSeries(
      [
        row({ totalPrice: 100_000 }),
        row({ totalPrice: 250_000, createdAt: new Date(2026, 10, 7, 9, 40).toISOString() }),
        row({ createdAt: new Date(2026, 10, 6, 9, 0).toISOString() }),
      ],
      0,
      NOW,
    )
    expect(points).toHaveLength(24)
    expect(points[9].created).toBe(2)
    expect(points[9].revenue).toBe(350_000)
    expect(points.reduce((sum, point) => sum + point.created, 0)).toBe(2)
  })

  it('kỳ tuần chia đúng 7 ngày và đơn hoàn thành bám endedAt', () => {
    const points = buildOrderSeries(
      [
        row({ createdAt: new Date(2026, 10, 4, 8, 0).toISOString(), endedAt: new Date(2026, 10, 6, 20, 0).toISOString() }),
        row({ status: 'ENDED_EARLY', createdAt: new Date(2026, 10, 5, 8, 0).toISOString(), endedAt: new Date(2026, 10, 5, 9, 0).toISOString() }),
      ],
      6,
      NOW,
    )
    expect(points).toHaveLength(7)
    expect(points[0].label).toBe('1/11')
    expect(points[6].label).toBe('7/11')
    expect(points[3].created).toBe(1)
    expect(points[5].settled).toBe(1)
    expect(points[4].settled).toBe(0)
  })

  it('kỳ 30 ngày đủ 30 bucket và bỏ đơn ngoài khoảng', () => {
    const points = buildOrderSeries(
      [row({ createdAt: new Date(2026, 8, 1).toISOString() })],
      29,
      NOW,
    )
    expect(points).toHaveLength(30)
    expect(points.every((point) => point.created === 0)).toBe(true)
  })

  it('không có đơn thì mọi bucket bằng 0', () => {
    expect(buildOrderSeries([], 0, NOW).every((point) => point.created === 0 && point.settled === 0)).toBe(true)
  })
})

describe('niceCeiling', () => {
  it('giữ trần nhỏ dễ đọc và nâng trần lớn theo bậc bốn', () => {
    expect(niceCeiling(1)).toBe(4)
    expect(niceCeiling(4)).toBe(4)
    expect(niceCeiling(5)).toBe(8)
    expect(niceCeiling(23)).toBe(24)
    expect(niceCeiling(120)).toBe(120)
  })
})