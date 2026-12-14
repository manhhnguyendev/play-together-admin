import { describe, expect, it } from 'vitest'

import { buildOrderSeries, type SeriesPoint } from '../dashboardSeries'
import { seriesToCsv } from '../exportSeries'

const NOW = new Date(2026, 11, 13, 10, 0, 0)

const rows = [
  { createdAt: new Date(2026, 11, 12, 20).toISOString(), totalPrice: 460_000, status: 'SETTLED', endedAt: new Date(2026, 11, 12, 22).toISOString() },
  { createdAt: new Date(2026, 11, 12, 21).toISOString(), totalPrice: 120_000, status: 'LIVE', endedAt: null },
  { createdAt: new Date(2026, 11, 11, 9).toISOString(), totalPrice: 90_000, status: 'SETTLED', endedAt: new Date(2026, 11, 11, 11).toISOString() },
]

const points = buildOrderSeries(rows as never, 2, NOW)

describe('seriesToCsv', () => {
  it('opens as vi-VN Excel: BOM, semicolons and CRLF', () => {
    const csv = seriesToCsv(points)
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    const lines = csv.slice(1).split('\r\n')
    expect(lines[0]).toBe('Ngày;Tạo mới;Hoàn thành;Doanh thu (VND)')
    // The header must split on semicolons only; a body label may still hold a comma ("Thứ Hai, 5/12").
    expect(lines[0]).not.toContain(',')
    expect(csv.endsWith('\r\n')).toBe(true)
  })

  it('writes one row per bucket, including the empty ones', () => {
    const lines = seriesToCsv(points).split('\r\n').filter((line) => line.length > 0)
    expect(lines).toHaveLength(points.length + 1)
    expect(points).toHaveLength(3)
  })

  it('keeps money and counts unseparated so the column stays numeric', () => {
    const withMoney = seriesToCsv([
      { key: 'k', label: '12/12', fullLabel: '12/12', created: 12, settled: 3, revenue: 1_460_000 },
    ])
    expect(withMoney).toContain('12/12;12;3;1460000')
  })

  it('quotes a label that would otherwise split the row', () => {
    const tricky: SeriesPoint[] = [
      { key: 'k', label: '1/1', fullLabel: 'Thứ Hai; "ngày 1"', created: 1, settled: 0, revenue: 100 },
    ]
    expect(seriesToCsv(tricky)).toContain('"Thứ Hai; ""ngày 1""";1;0;100')
  })
})
