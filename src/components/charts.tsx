import { theme } from 'antd'
import { useCallback, useEffect, useId, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import { niceCeiling, type SeriesPoint } from '@/lib/dashboardSeries'
import { formatMoney, formatNumber } from '@/lib/format'
import { TableEmpty } from '@/components/TableEmpty'

const CREATED_HUE = '#6E64F0'
const CREATED_HUE_TOP = '#8F86FF'
const SETTLED_HUE = '#F4B740'

type Point = [number, number]

const smoothPath = (points: Point[]): string =>
  points
    .map((point, index) => {
      if (index === 0) return `M${point[0]},${point[1]}`
      const previous = points[index - 1]
      const mid = (previous[0] + point[0]) / 2
      return `C${mid},${previous[1]} ${mid},${point[1]} ${point[0]},${point[1]}`
    })
    .join(' ')

export function Sparkline({
  values,
  color,
  width = 132,
  height = 40,
}: {
  values: number[]
  color: string
  width?: number
  height?: number
}) {
  const gradientId = useId().replace(/:/g, '')
  const max = Math.max(1, ...values)
  const step = values.length > 1 ? width / (values.length - 1) : width
  const points: Point[] = values.map((value, index) => [
    index * step,
    height - 4 - (height - 10) * (value / max),
  ])
  const line = points.map(([x, y]) => `${x},${y}`).join(' ')
  const area = `M0,${height} L${line.replace(/ /g, ' L')} L${width},${height} Z`
  const last = points[points.length - 1] ?? [0, height - 4]
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.26" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradientId})`} />
      <polyline
        points={line}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last[0]} cy={last[1]} r="2.6" fill={color} />
    </svg>
  )
}

export function TrendChart({
  points,
  height = 208,
  emptyAction,
}: {
  points: SeriesPoint[]
  height?: number
  /** Offered when the period is genuinely empty so the card proposes a next step instead of dead space. */
  emptyAction?: ReactNode
}) {
  const { token } = theme.useToken()
  const gradientId = useId().replace(/:/g, '')
  // Three defs, one id base: the area wash, the violet line, and the pill the line is drawn through.
  const lineId = `${gradientId}l`
  const glowId = `${gradientId}g`
  const [hover, setHover] = useState<number | null>(null)
  const [measured, setMeasured] = useState({ width: 760, height })
  const observer = useRef<ResizeObserver | null>(null)

  // Fixed pixel height with a measured width: a viewBox-only SVG would grow taller on wide monitors
  // and stretch the neighbouring card into empty space. A callback ref, not a mount-only effect,
  // because the empty state below swaps the element out — an observer left pointing at the detached
  // node stops tracking the container, and the next chart then paints with a stale viewBox: strokes
  // and axis text stretched by whatever the width changed to in between.
  const attach = useCallback((node: HTMLDivElement | null) => {
    observer.current?.disconnect()
    observer.current = null
    if (!node || typeof ResizeObserver === 'undefined') return
    const update = () => setMeasured({
      width: Math.max(220, node.clientWidth),
      height: Math.max(height, node.clientHeight),
    })
    update()
    const next = new ResizeObserver(update)
    next.observe(node)
    observer.current = next
  }, [height])

  useEffect(() => () => observer.current?.disconnect(), [])

  const W = measured.width
  const H = measured.height
  const L = 46
  const R = 20
  const T = 26
  const B = 34
  const plotW = W - L - R
  const plotH = H - T - B
  const max = niceCeiling(Math.max(1, ...points.map((p) => Math.max(p.created, p.settled))))
  const stepX = points.length > 1 ? plotW / (points.length - 1) : plotW
  const x = (index: number) => L + index * stepX
  const y = (value: number) => T + plotH * (1 - value / max)

  const createdPoints: Point[] = points.map((p, i) => [x(i), y(p.created)])
  const settledPoints: Point[] = points.map((p, i) => [x(i), y(p.settled)])
  const createdLine = smoothPath(createdPoints)
  const area = `${createdLine} L${x(points.length - 1)},${T + plotH} L${x(0)},${T + plotH} Z`
  const labelEvery = Math.max(1, Math.ceil(points.length / 8))
  const empty = points.every((p) => p.created === 0 && p.settled === 0)
  const active = hover === null ? null : points[hover]
  const lastPoint = createdPoints[createdPoints.length - 1]

  const onMove = (event: ReactMouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    if (!rect || rect.width === 0) return
    const px = ((event.clientX - rect.left) / rect.width) * W
    const index = Math.round((px - L) / stepX)
    setHover(Math.max(0, Math.min(points.length - 1, index)))
  }

  if (empty) {
    // A period with no orders still has a scale, so the plot would draw a 0-4 axis and eight date
    // ticks under a sentence that says there is nothing to read. The house empty state replaces the
    // plot at the same height, so switching period does not move the grid.
    return (
      <div
        ref={attach}
        className="pt-trend-empty"
        style={{ minHeight: height, display: 'grid', placeItems: 'center', alignContent: 'center', gap: 12 }}
      >
        <TableEmpty description="Chưa có đơn thuê nào trong kỳ này" />
        {emptyAction}
      </div>
    )
  }

  return (
    <div
      ref={attach}
      className="pt-trend-plot"
      onMouseMove={onMove}
      onMouseLeave={() => setHover(null)}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        data-export="trend"
        style={{ width: '100%', height: '100%', display: 'block' }}
        role="img"
        aria-label={`Diễn biến đơn thuê: ${formatNumber(points.reduce((sum, p) => sum + p.created, 0))} đơn tạo mới trong kỳ`}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={CREATED_HUE} stopOpacity="0.30" />
            <stop offset="0.55" stopColor={CREATED_HUE} stopOpacity="0.09" />
            <stop offset="1" stopColor={CREATED_HUE} stopOpacity="0" />
          </linearGradient>
          <linearGradient id={lineId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={CREATED_HUE_TOP} />
            <stop offset="1" stopColor={CREATED_HUE} />
          </linearGradient>
          <filter id={glowId} x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="3" stdDeviation="5" floodColor={CREATED_HUE} floodOpacity="0.32" />
          </filter>
        </defs>
        {[0, 1, 2, 3, 4].map((tick) => {
          const value = (max * tick) / 4
          const ty = y(value)
          return (
            <g key={tick}>
              {/* Only the baseline is a real axis; the rest stay whispers so the data leads. */}
              <line
                x1={L}
                x2={W - R}
                y1={ty}
                y2={ty}
                stroke={tick === 0 ? token.colorBorder : token.colorBorderSecondary}
                strokeWidth="1"
                strokeDasharray={tick === 0 ? undefined : '2 6'}
                opacity={tick === 0 ? 0.9 : 0.85}
              />
              <text
                x={L - 12}
                y={ty + 4}
                textAnchor="end"
                fontSize="11"
                letterSpacing="0.02em"
                fill={token.colorTextTertiary}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {formatNumber(value)}
              </text>
            </g>
          )
        })}
        {points.map((point, index) =>
          // Counting the stride back from the last day keeps every tick `labelEvery` apart; forcing
          // the final label in on top of a modulo grid used to print two labels one step apart.
          (points.length - 1 - index) % labelEvery === 0 ? (
            <text
              key={point.key}
              x={x(index)}
              y={H - 8}
              textAnchor="middle"
              fontSize="11"
              letterSpacing="0.02em"
              fill={token.colorTextTertiary}
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {point.label}
            </text>
          ) : null,
        )}
        <g className="pt-chart-draw">
          <path d={area} fill={`url(#${gradientId})`} />
          <path
            d={smoothPath(settledPoints)}
            fill="none"
            stroke={SETTLED_HUE}
            strokeWidth="2"
            strokeDasharray="5 5"
            strokeLinecap="round"
            opacity="0.92"
          />
          <path
            d={createdLine}
            fill="none"
            stroke={`url(#${lineId})`}
            strokeWidth="2.75"
            strokeLinecap="round"
            filter={`url(#${glowId})`}
          />
          {lastPoint ? (
            // A halo behind the live point: the newest day is the one the operator is asked to read.
            <g>
              <circle cx={lastPoint[0]} cy={lastPoint[1]} r="9" fill={CREATED_HUE} opacity="0.14" />
              <circle
                cx={lastPoint[0]}
                cy={lastPoint[1]}
                r="4.5"
                fill={CREATED_HUE_TOP}
                stroke={token.colorBgContainer}
                strokeWidth="2.5"
              />
            </g>
          ) : null}
        </g>
        {hover !== null && active ? (
          <g>
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={T - 8}
              y2={T + plotH}
              stroke={CREATED_HUE}
              strokeWidth="1"
              strokeDasharray="3 3"
              opacity="0.55"
            />
            <circle cx={x(hover)} cy={y(active.settled)} r="4" fill={SETTLED_HUE} stroke={token.colorBgContainer} strokeWidth="2" />
            <circle cx={x(hover)} cy={y(active.created)} r="5" fill={CREATED_HUE_TOP} stroke={token.colorBgContainer} strokeWidth="2.5" />
          </g>
        ) : null}
      </svg>
      {active ? (
        <div
          className="pt-chart-tip"
          style={{
            left: `${(x(hover ?? 0) / W) * 100}%`,
            transform:
              (hover ?? 0) < 3 ? 'translateX(0)' : (hover ?? 0) > points.length - 4 ? 'translateX(-100%)' : 'translateX(-50%)',
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: 4 }}>{active.fullLabel}</div>
          <div><i style={{ background: CREATED_HUE }} /> Tạo mới: {formatNumber(active.created)}</div>
          <div><i style={{ background: SETTLED_HUE }} /> Hoàn thành: {formatNumber(active.settled)}</div>
          <div style={{ color: token.colorTextSecondary }}>Doanh thu: {formatMoney(active.revenue)}</div>
        </div>
      ) : null}
    </div>
  )
}

export interface DonutSegment {
  key: string
  label: string
  value: number
  color: string
}

export function Donut({
  segments,
  size = 196,
  thickness = 26,
  onSegmentClick,
}: {
  segments: DonutSegment[]
  size?: number
  thickness?: number
  /** When set, each arc becomes a real control: the legend rows already navigate, and the ring should not be the one thing you cannot press. */
  onSegmentClick?: (key: string) => void
}) {
  const { token } = theme.useToken()
  const [active, setActive] = useState<string | null>(null)
  const total = segments.reduce((sum, segment) => sum + segment.value, 0)
  const radius = (size - thickness) / 2 - 3
  const circumference = 2 * Math.PI * radius
  const shown = segments.find((segment) => segment.key === active)
  const offsetOf = (index: number): number =>
    (segments.slice(0, index).reduce((sum, segment) => sum + segment.value, 0) / (total || 1)) * circumference

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Cơ cấu ${formatNumber(total)} đơn theo trạng thái`}>
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={token.colorBorderSecondary}
        strokeWidth={thickness}
        opacity={total === 0 ? 1 : 0.35}
      />
      <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
        {segments.map((segment, index) => {
          if (segment.value === 0 || total === 0) return null
          const length = (segment.value / total) * circumference
          const dash = Math.max(0.5, length - 3)
          return (
            <circle
              key={segment.key}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={segment.color}
              strokeWidth={active === segment.key ? thickness + 4 : thickness}
              // Rounded ends turn each slice into a pill; a sliver shorter than the cap radius would
              // blob into a dot, so tiny segments keep square ends.
              strokeLinecap={dash > 10 ? 'round' : 'butt'}
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-offsetOf(index)}
              onMouseEnter={() => setActive(segment.key)}
              onMouseLeave={() => setActive(null)}
              onClick={onSegmentClick ? () => onSegmentClick(segment.key) : undefined}
              onKeyDown={
                onSegmentClick
                  ? (event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        onSegmentClick(segment.key)
                      }
                    }
                  : undefined
              }
              tabIndex={onSegmentClick ? 0 : undefined}
              role={onSegmentClick ? 'button' : undefined}
              aria-label={onSegmentClick ? `${segment.label}: ${formatNumber(segment.value)} đơn` : undefined}
              style={{
                transition: 'stroke-width .18s ease',
                cursor: onSegmentClick ? 'pointer' : undefined,
                outline: 'none',
              }}
            />
          )
        })}
      </g>
      <text x={size / 2} y={size / 2 - 2} textAnchor="middle" fontSize="28" fontWeight="700" fill={token.colorText}>
        {formatNumber(shown ? shown.value : total)}
      </text>
      <text x={size / 2} y={size / 2 + 20} textAnchor="middle" fontSize="12" fill={token.colorTextSecondary}>
        {shown ? shown.label : 'Tổng đơn'}
      </text>
    </svg>
  )
}