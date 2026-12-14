import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  CircleCheck,
  ClipboardList,
  Coins,
  Download,
  ImageDown,
  Inbox,
  Minus,
  RefreshCw,
  Star,
  Users,
} from 'lucide-react'
import { Button, Card, Col, Row, Segmented, Tooltip, Typography, theme } from 'antd'
import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { adminService, opsService } from '@/api/admin'
import { adminKeys, opsKeys } from '@/api/keys'
import type {
  AdminAuditLogPage,
  AdminKpisDto,
  AdminOrderPage,
  AdminOrderRowDto,
  PlatformOverview,
} from '@/api/types'
import { ORDER_STATUSES } from '@/api/types'
import { canOpenSection, tierOf } from '@/auth/permissions'
import { useAdminStore } from '@/auth/store'
import { AnimatedNumber } from '@/components/AnimatedNumber'
import { Donut, Sparkline, TrendChart } from '@/components/charts'
import { Icon } from '@/components/Icon'
import { QueryError } from '@/components/QueryError'
import { StatusTag } from '@/components/StatusTag'
import { TableEmpty } from '@/components/TableEmpty'
import { auditDetailSummary } from '@/lib/auditSummary'
import { statusHue } from '@/lib/chartHues'
import { buildOrderSeries } from '@/lib/dashboardSeries'
import { downloadText, exportChartImage, seriesToCsv } from '@/lib/exportSeries'
import { formatDateTime, formatMoney, formatNumber, formatRelative } from '@/lib/format'
import { AUDIT_ACTION_LABELS, formatBasisPoints, labelOf, statusLabel } from '@/lib/labels'

const PERIODS = [
  { value: 'today', label: 'Hôm nay', days: 0 },
  { value: 'week', label: '7 ngày qua', days: 6 },
  { value: 'month', label: '30 ngày qua', days: 29 },
] as const

type Period = (typeof PERIODS)[number]['value']

/** The moderation KPI aggregates three queues; link to the first one this tier may open. */
const MODERATION_LINKS = [
  { section: '/reports', to: '/reports?status=PENDING' },
  { section: '/ratings', to: '/ratings?status=FLAGGED' },
  { section: '/feedback', to: '/feedback?status=PENDING' },
] as const

/**
 * Inclusive lower bound, snapped to local midnight so a day is never cut in half, plus the
 * equally-long window that ends one millisecond before it. The comparison period is real data from
 * the same endpoint, never a made-up baseline.
 */
const periodBounds = (days: number) => {
  const now = new Date()
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days)
  const span = Math.max(1, now.getTime() - from.getTime())
  const prevTo = new Date(from.getTime() - 1)
  return {
    from: from.toISOString(),
    to: now.toISOString(),
    prevFrom: new Date(prevTo.getTime() - span).toISOString(),
    prevTo: prevTo.toISOString(),
  }
}

const SERIES_PAGE_CAP = 10

/** Ratings are the one figure here with decimals, and Vietnamese prose writes them with a comma. */
const formatRating = (value: number): string =>
  value.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export default function DashboardPage() {
  const [period, setPeriod] = useState<Period>('week')
  const navigate = useNavigate()
  const tier = tierOf(useAdminStore((state) => state.user))
  const { token } = theme.useToken()
  const days = PERIODS.find((item) => item.value === period)?.days ?? 0
  const canOrders = canOpenSection(tier, '/orders')
  const canAudit = canOpenSection(tier, '/audit')
  const canMoney = canOpenSection(tier, '/money')
  const moderationTo = MODERATION_LINKS.find((item) => canOpenSection(tier, item.section))?.to
  // Recomputed only when the operator changes period: the bounds feed three queries, and a fresh
  // object on every render would make every one of them look like a new key.
  const bounds = useMemo(() => periodBounds(days), [days])

  const statsQuery = useQuery({
    queryKey: adminKeys.stats,
    queryFn: adminService.stats,
    refetchInterval: 60_000,
  })
  const kpisQuery = useQuery({
    queryKey: [...opsKeys.kpis, { period }],
    queryFn: () => opsService.kpis({ from: bounds.from, to: bounds.to }),
  })
  const prevKpisQuery = useQuery({
    queryKey: [...opsKeys.kpis, { period, comparison: 'previous' }],
    queryFn: () => opsService.kpis({ from: bounds.prevFrom, to: bounds.prevTo }),
  })
  const seriesQuery = useQuery({
    queryKey: [...opsKeys.orders, 'dashboard-series', period],
    enabled: canOrders,
    queryFn: async () => {
      const first = await opsService.orders({ from: bounds.from, to: bounds.to, sort: 'createdAt', page: 1, pageSize: 100 })
      const rows: AdminOrderRowDto[] = [...first.items]
      const pages = Math.min(first.meta.totalPages, SERIES_PAGE_CAP)
      for (let page = 2; page <= pages; page += 1) {
        const next = await opsService.orders({ from: bounds.from, to: bounds.to, sort: 'createdAt', page, pageSize: 100 })
        rows.push(...next.items)
      }
      return { rows, total: first.meta.total, capped: first.meta.totalPages > SERIES_PAGE_CAP }
    },
  })
  const recentQuery = useQuery({
    queryKey: [...opsKeys.orders, 'dashboard-recent'],
    enabled: canOrders,
    queryFn: () => opsService.orders({ page: 1, pageSize: 6, sort: 'createdAt' }),
  })
  const auditQuery = useQuery({
    queryKey: [...opsKeys.auditLogs, 'dashboard'],
    enabled: canAudit,
    queryFn: () => opsService.auditLogs({ page: 1, pageSize: 6 }),
  })
  const heldEscrowsQuery = useQuery({
    queryKey: [...opsKeys.escrows, 'dashboard-held'],
    enabled: canMoney,
    queryFn: () => opsService.escrows({ page: 1, pageSize: 1, status: 'HELD' }),
    refetchInterval: 60_000,
  })

  const stats = statsQuery.data
  const kpis = kpisQuery.data
  const prevKpis = prevKpisQuery.data
  const periodLabel = PERIODS.find((item) => item.value === period)?.label ?? ''
  // "Hôm nay" at 00:14 legitimately has no orders. Showing two zeroed stat tiles and a 208px plot
  // frame around a small icon turns that honest answer into a dead panel, so the quiet period renders
  // only the empty state plus the next wider period the operator can actually click.
  const periodQuiet = !kpis || (kpis.orders.created === 0 && kpis.orders.settled === 0)
  const widerPeriod = PERIODS.find((item) => item.days > days)?.value
  const points = buildOrderSeries(seriesQuery.data?.rows ?? [], days)
  // Every status the order filter offers, not just the ones the API returned: a state with no orders
  // must read as "0 đơn", otherwise the legend looks like it is hiding part of the lifecycle.
  const statusCounts = stats?.orders.byStatus ?? {}
  const orderRows = ORDER_STATUSES.map((status) => ({ status, count: statusCounts[status] ?? 0 })).sort(
    (a, b) => b.count - a.count,
  )
  const orderTotal = orderRows.reduce((sum, row) => sum + row.count, 0)
  const queueTotal =
    (stats?.moderation.pendingReports ?? 0) +
    (stats?.moderation.pendingFeedback ?? 0) +
    (stats?.moderation.flaggedRatings ?? 0)
  const busy = statsQuery.isFetching || kpisQuery.isFetching || prevKpisQuery.isFetching || seriesQuery.isFetching
  const updatedAt = statsQuery.dataUpdatedAt
    ? new Date(statsQuery.dataUpdatedAt).toLocaleTimeString('vi-VN')
    : '—'

  const refresh = () => {
    void statsQuery.refetch()
    void kpisQuery.refetch()
    void prevKpisQuery.refetch()
    if (canOrders) {
      void seriesQuery.refetch()
      void recentQuery.refetch()
    }
    if (canAudit) void auditQuery.refetch()
    if (canMoney) void heldEscrowsQuery.refetch()
  }

  // Both exports read the same buckets the chart draws, so the file and the picture cannot disagree with
  // the screen. They only appear once there is a series to export.
  const hasSeries = points.some((point) => point.created > 0 || point.settled > 0)
  const exportCsv = () => downloadText(`don-thue-${period}.csv`, seriesToCsv(points))
  const exportImage = async () => {
    const svg = document.querySelector<SVGSVGElement>('.pt-trend-plot > svg[data-export="trend"]')
    if (svg) await exportChartImage(svg, `don-thue-${period}`)
  }

  const queueItems = [
    {
      key: 'disputed',
      show: canOrders,
      to: '/orders?status=DISPUTED',
      hue: '#F4B740',
      label: 'Đơn chờ đối soát',
      count: stats?.orders.byStatus.DISPUTED ?? 0,
    },
    {
      key: 'reports',
      show: canOpenSection(tier, '/reports'),
      to: '/reports?status=PENDING',
      hue: '#FF7A45',
      label: 'Báo cáo chờ xử lý',
      count: stats?.moderation.pendingReports ?? 0,
    },
    {
      key: 'ratings',
      show: canOpenSection(tier, '/ratings'),
      to: '/ratings?status=FLAGGED',
      hue: '#FF85C0',
      label: 'Đánh giá bị gắn cờ',
      count: stats?.moderation.flaggedRatings ?? 0,
    },
    {
      key: 'feedback',
      show: canOpenSection(tier, '/feedback'),
      to: '/feedback?status=PENDING',
      hue: '#22B8CF',
      label: 'Phản hồi chờ duyệt',
      count: stats?.moderation.pendingFeedback ?? 0,
    },
    {
      key: 'withdraw-user',
      show: canOpenSection(tier, '/withdrawals'),
      to: '/withdrawals',
      hue: '#3FB97F',
      label: 'Rút tiền chờ duyệt',
      count: stats?.money.pendingUserWithdrawals ?? 0,
      sub: `Tổng ${formatMoney(kpis?.queue.pendingUserWithdrawalAmount ?? 0)}`,
    },
    {
      key: 'withdraw-charity',
      show: canOpenSection(tier, '/withdrawals'),
      to: '/withdrawals?tab=charity',
      hue: '#4096FF',
      label: 'Chi trả từ thiện chờ',
      count: stats?.money.pendingCharityWithdrawals ?? 0,
      sub: `Tổng ${formatMoney(kpis?.queue.pendingCharityWithdrawalAmount ?? 0)}`,
    },
    {
      key: 'escrow',
      show: canMoney,
      to: '/money?tab=escrows&status=HELD',
      hue: '#6E64F0',
      label: 'Tiền đang giữ hộ',
      count: heldEscrowsQuery.data?.meta.total ?? 0,
      sub: `Tổng ${formatMoney(stats?.money.escrowHeld ?? 0)}`,
    },
  ].filter((item) => item.show)

  return (
    <div className="pt-dash">
      <header className="pt-hero pt-rise">
        <div className="pt-hero-art" aria-hidden="true" />
        <div className="pt-hero-inner">
          <div>
            <div className="pt-overline">Bảng điều hành · Play Together</div>
            <h1 className="pt-hero-title">Tổng quan nền tảng</h1>
            <div className="pt-hero-live">
              <span className={busy ? 'pt-dot pt-dot-busy' : 'pt-dot'} />
              {busy ? 'Đang làm mới số liệu…' : `Cập nhật lúc ${updatedAt} · Tự làm mới mỗi phút`}
            </div>
          </div>
          <div className="pt-hero-actions">
            <Segmented
              className="pt-hero-seg"
              value={period}
              onChange={(value) => setPeriod(value as Period)}
              options={PERIODS.map(({ value, label }) => ({ value, label }))}
            />
            <Button
              className="pt-hero-refresh"
              icon={<Icon glyph={RefreshCw} spin={busy} />}
              onClick={refresh}
              aria-label="Làm mới số liệu"
            />
          </div>
        </div>
      </header>

      <QueryError error={statsQuery.error} />

      <Row gutter={[16, 16]} className="pt-rise" style={{ marginTop: 16, animationDelay: '70ms' }}>
        <Col xs={24} sm={12} xl={6}>
          <KpiSurface
            loading={statsQuery.isLoading}
            icon={<Icon glyph={Users} size={18} />}
            hue="#6E64F0"
            label="Người dùng"
            value={stats?.users.total ?? 0}
            format={formatNumber}
            to={canOpenSection(tier, '/users') ? '/users' : undefined}
          >
            <ShareBar
              segments={[
                { value: stats?.users.players ?? 0, color: '#6E64F0', title: `Người chơi: ${formatNumber(stats?.users.players ?? 0)}` },
                { value: stats?.users.charities ?? 0, color: '#F4B740', title: `Từ thiện: ${formatNumber(stats?.users.charities ?? 0)}` },
                { value: stats?.users.admins ?? 0, color: '#8C8C99', title: `Quản trị: ${formatNumber(stats?.users.admins ?? 0)}` },
              ]}
            />
            <span style={{ color: token.colorTextSecondary }}>
              {formatNumber(stats?.users.players ?? 0)} người chơi · {formatNumber(stats?.users.charities ?? 0)} từ thiện ·{' '}
              {formatNumber(stats?.users.admins ?? 0)} quản trị
            </span>
            <span style={{ color: token.colorTextTertiary }}>{formatNumber(stats?.users.active ?? 0)} đang hoạt động</span>
          </KpiSurface>
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <KpiSurface
            loading={statsQuery.isLoading || kpisQuery.isLoading}
            icon={<Icon glyph={ClipboardList} size={18} />}
            hue="#4096FF"
            label={`Đơn thuê · ${periodLabel}`}
            value={kpis?.orders.created ?? 0}
            format={formatNumber}
            to={canOrders ? '/orders' : undefined}
          >
            {canOrders ? <Sparkline values={points.map((point) => point.created)} color="#4096FF" /> : null}
            {/* The headline is a flow inside the selected period; these two are the live stock, so they
                carry their own scope words instead of borrowing the tile's. */}
            <span style={{ color: token.colorTextSecondary }}>
              {formatNumber(stats?.orders.total ?? 0)} tất cả · {formatNumber(stats?.orders.active ?? 0)} đang chạy
            </span>
          </KpiSurface>
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <KpiSurface
            loading={statsQuery.isLoading}
            icon={<Icon glyph={Coins} size={18} />}
            hue="#F4B740"
            label="Dòng tiền"
            value={(stats?.money.escrowHeld ?? 0) + (kpis?.queue.pendingCredits ?? 0)}
            format={formatMoney}
            to={canMoney ? '/money' : undefined}
          >
            <ShareBar
              segments={[
                {
                  value: stats?.money.escrowHeld ?? 0,
                  color: '#F4B740',
                  title: `Giữ hộ: ${formatMoney(stats?.money.escrowHeld ?? 0)}`,
                },
                {
                  value: kpis?.queue.pendingCredits ?? 0,
                  color: '#3FB97F',
                  title: `Chờ trả người chơi: ${formatMoney(kpis?.queue.pendingCredits ?? 0)}`,
                },
              ]}
            />
            <span style={{ color: token.colorTextSecondary }}>
              Giữ hộ {formatMoney(stats?.money.escrowHeld ?? 0)} · Chờ trả {formatMoney(kpis?.queue.pendingCredits ?? 0)}
            </span>
            <span style={{ color: token.colorTextTertiary }}>
              Phí {formatMoney(stats?.money.platformFees ?? 0)} · Quyên góp {formatMoney(stats?.money.donations ?? 0)}
            </span>
          </KpiSurface>
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <KpiSurface
            loading={statsQuery.isLoading}
            icon={<Icon glyph={Inbox} size={18} />}
            hue="#FF85C0"
            label="Hàng chờ kiểm duyệt"
            value={queueTotal}
            format={formatNumber}
            to={moderationTo}
          >
            {queueTotal === 0 && !statsQuery.isLoading ? (
              <span style={{ color: token.colorSuccess, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Icon glyph={CircleCheck} size={15} /> Không còn việc chờ xử lý
              </span>
            ) : (
              <span style={{ color: token.colorTextSecondary }}>
                {formatNumber(stats?.moderation.pendingReports ?? 0)} báo cáo ·{' '}
                {formatNumber(stats?.moderation.pendingFeedback ?? 0)} phản hồi ·{' '}
                {formatNumber(stats?.moderation.flaggedRatings ?? 0)} gắn cờ
              </span>
            )}
            <span style={{ color: token.colorTextTertiary }}>Ưu tiên xử lý trong ngày</span>
          </KpiSurface>
        </Col>
      </Row>

      <Row gutter={[16, 16]} className="pt-rise" style={{ marginTop: 16, animationDelay: '140ms' }}>
        {canOrders ? (
          <Col xs={24} xl={16}>
            <Card
              className="pt-card pt-trend-card"
              style={{ height: '100%' }}
              title="Diễn biến đơn thuê"
              extra={
                <span className="pt-card-tools">
                  <span className="pt-status" data-tone="default">{days === 0 ? 'Theo giờ' : 'Theo ngày'}</span>
                  {hasSeries ? (
                    <>
                      <Tooltip title="Tải bảng số liệu (CSV)">
                        <Button
                          type="text"
                          size="small"
                          icon={<Icon glyph={Download} size={15} />}
                          aria-label="Tải bảng số liệu CSV"
                          onClick={exportCsv}
                        />
                      </Tooltip>
                      <Tooltip title="Tải ảnh biểu đồ">
                        <Button
                          type="text"
                          size="small"
                          icon={<Icon glyph={ImageDown} size={15} />}
                          aria-label="Tải ảnh biểu đồ"
                          onClick={() => void exportImage()}
                        />
                      </Tooltip>
                    </>
                  ) : null}
                </span>
              }
              styles={{ body: { gap: 12 } }}
            >
              <QueryError error={seriesQuery.error} />
              {kpisQuery.isLoading || !periodQuiet ? (
                <div className="pt-trend-head">
                  <TrendStat
                    label="Đơn tạo mới"
                    hue="#6E64F0"
                    value={kpis?.orders.created}
                    previous={prevKpis?.orders.created}
                    loading={kpisQuery.isLoading || prevKpisQuery.isLoading}
                  />
                  <TrendStat
                    label="Hoàn thành"
                    hue="#F4B740"
                    value={kpis?.orders.settled}
                    previous={prevKpis?.orders.settled}
                    loading={kpisQuery.isLoading || prevKpisQuery.isLoading}
                  />
                </div>
              ) : null}
              {seriesQuery.isLoading ? (
                <div className="pt-skel" style={{ flex: 1, minHeight: 208, width: '100%' }} />
              ) : (
                <TrendChart
                  points={points}
                  emptyAction={
                    periodQuiet && widerPeriod ? (
                      <Button size="small" onClick={() => setPeriod(widerPeriod)}>
                        Diễn biến {PERIODS.find((item) => item.value === widerPeriod)?.label.toLowerCase()}
                      </Button>
                    ) : undefined
                  }
                />
              )}
              {seriesQuery.data?.capped ? (
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  Kỳ này có {formatNumber(seriesQuery.data.total)} đơn; biểu đồ vẽ trên{' '}
                  {formatNumber(SERIES_PAGE_CAP * 100)} đơn gần nhất.
                </Typography.Text>
              ) : null}
            </Card>
          </Col>
        ) : null}
        <Col xs={24} xl={canOrders ? 8 : 24}>
          <Card
            className="pt-card"
            title="Cơ cấu trạng thái đơn"
            // The overview endpoint has no period filter; saying so stops this card contradicting the
            // empty "no orders in this period" chart next to it when period = Hôm nay.
            extra={<span className="pt-status" data-tone="default">Toàn bộ thời gian</span>}
            style={{ height: '100%' }}
            styles={{ body: { display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 240 } }}
          >
            {statsQuery.isLoading ? (
              <div className="pt-skel" style={{ height: 200, width: '100%' }} />
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16, flexWrap: 'wrap', width: '100%' }}>
                <Donut
                  size={184}
                  onSegmentClick={canOrders ? (key) => navigate(`/orders?status=${key}`) : undefined}
                  segments={orderRows.map((row) => ({
                    key: row.status,
                    label: statusLabel(row.status),
                    value: row.count,
                    color: statusHue(row.status),
                  }))}
                />
                <div style={{ flex: 1, minWidth: 170 }}>
                  <div className="pt-legend-row pt-legend-head">
                    <i />
                    <span>Trạng thái</span>
                    <span className="pt-legend-count">Số đơn</span>
                    <span className="pt-legend-pct">Tỷ lệ</span>
                  </div>
                  {orderRows.map((row) => {
                    const inner = (
                      <>
                        <i className="pt-legend-dot" style={{ background: statusHue(row.status) }} />
                        <span>{statusLabel(row.status)}</span>
                        <span className="pt-legend-count">{formatNumber(row.count)}</span>
                        <span className="pt-legend-pct">
                          {orderTotal > 0 ? Math.round((row.count / orderTotal) * 100) : 0}%
                        </span>
                      </>
                    )
                    const cls = row.count === 0 ? 'pt-legend-row pt-legend-zero' : 'pt-legend-row'
                    return canOrders ? (
                      <Link key={row.status} to={`/orders?status=${row.status}`} className={cls}>
                        {inner}
                      </Link>
                    ) : (
                      <div key={row.status} className={cls}>{inner}</div>
                    )
                  })}
                  {orderTotal === 0 ? (
                    <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12, marginTop: 6 }}>
                      Chưa có đơn thuê nào ở bất kỳ trạng thái nào.
                    </Typography.Text>
                  ) : null}
                </div>
              </div>
            )}
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} className="pt-rise" style={{ marginTop: 16, animationDelay: '210ms' }}>
        <Col xs={24} xl={16}>
          <PeriodCard
            kpis={kpis}
            previous={prevKpis}
            periodLabel={periodLabel}
            loading={kpisQuery.isLoading || prevKpisQuery.isLoading}
            error={kpisQuery.error}
          />
          {canOrders ? (
            <div className="pt-stack">
              <RecentOrdersCard query={recentQuery} />
            </div>
          ) : null}
        </Col>
        <Col xs={24} xl={8}>
          <Card
            className="pt-card"
            title="Việc cần làm ngay"
            extra={
              queueTotal === 0 && !statsQuery.isLoading ? (
                <span className="pt-status pt-queue-clean" data-tone="green">
                  <Icon glyph={CircleCheck} size={13} /> Không còn việc chờ
                </span>
              ) : null
            }
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {queueItems.map((item) => (
                <Link
                  key={item.key}
                  to={item.to}
                  className="pt-queue-row"
                  data-hot={item.count > 0 ? 'true' : 'false'}
                >
                  <span className="pt-queue-dot" style={{ background: item.hue }} />
                  <span style={{ minWidth: 0, flex: 1 }}>
                    <span className="pt-queue-label">{item.label}</span>
                    {item.sub ? (
                      <span className="pt-queue-sub" style={{ color: token.colorTextTertiary }}>{item.sub}</span>
                    ) : null}
                  </span>
                  <span className="pt-queue-count">{formatNumber(item.count)}</span>
                  <Icon glyph={ChevronRight} size={14} strokeWidth={2} className="pt-queue-caret" />
                </Link>
              ))}
              {queueItems.length === 0 ? (
                <TableEmpty description="Quyền của bạn không có hàng chờ nào" />
              ) : null}
            </div>
          </Card>
          <div className="pt-stack">
            {canAudit ? <AuditFeedCard query={auditQuery} /> : <PendingPayoutsCard stats={stats} kpis={kpis} />}
          </div>
        </Col>
      </Row>
    </div>
  )
}

function PeriodCard({
  kpis,
  previous,
  periodLabel,
  loading,
  error,
}: {
  kpis: AdminKpisDto | undefined
  previous: AdminKpisDto | undefined
  periodLabel: string
  loading: boolean
  error: Error | null
}) {
  const { token } = theme.useToken()
  const feeBase = (kpis?.money.playerPayouts ?? 0) + (kpis?.money.platformFees ?? 0)
  const refundBase = (kpis?.money.playerPayouts ?? 0) + (kpis?.money.refunds ?? 0)
  const tileBorder = { borderColor: token.colorBorderSecondary }
  // Without this a tile holds its `?? 0` fallback for the length of the request and reads as a real
  // zero rather than as data that has not landed yet.
  const tileValue = (node: ReactNode) =>
    loading ? <span className="pt-skel" style={{ width: 78, height: 22 }} /> : node
  return (
    <Card
      className="pt-card pt-period-card"
      title="Trong kỳ"
      extra={<span className="pt-status" data-tone="purple">{periodLabel}</span>}
      styles={{ body: { display: 'flex', flexDirection: 'column', gap: 14 } }}
    >
      <QueryError error={error} />
      <Row gutter={[12, 12]}>
        <Col xs={24} sm={12} xxl={6}>
          <div className="pt-tile" style={tileBorder}>
            <span className="pt-tile-label" style={{ color: token.colorTextSecondary }}>Đơn tạo mới</span>
            <span className="pt-tile-value" style={{ color: token.colorText }}>
              {tileValue(<AnimatedNumber value={kpis?.orders.created ?? 0} format={formatNumber} />)}
            </span>
            <div className="pt-tile-delta">
              <DeltaChip
                current={kpis?.orders.created}
                previous={previous?.orders.created}
                loading={loading}
                bounds={previous}
              />
            </div>
            <div className="pt-tile-visual">
              <Meter value={kpis?.orders.endedEarlyRateBps ?? 0} max={10_000} color="#FF7A45" />
            </div>
            <span className="pt-tile-sub" style={{ color: token.colorTextTertiary }}>
              {formatNumber(kpis?.orders.settled ?? 0)} hoàn tất ·{' '}
              {formatBasisPoints(kpis?.orders.endedEarlyRateBps ?? 0)} kết thúc sớm
            </span>
          </div>
        </Col>
        <Col xs={24} sm={12} xxl={6}>
          <div className="pt-tile" style={tileBorder}>
            <span className="pt-tile-label" style={{ color: token.colorTextSecondary }}>Trả cho người chơi</span>
            <span className="pt-tile-value" style={{ color: token.colorText }}>
              {tileValue(<AnimatedNumber value={kpis?.money.playerPayouts ?? 0} format={formatMoney} />)}
            </span>
            <div className="pt-tile-delta">
              <DeltaChip
                current={kpis?.money.playerPayouts}
                previous={previous?.money.playerPayouts}
                money
                loading={loading}
                bounds={previous}
              />
            </div>
            <div className="pt-tile-visual">
              <Meter value={kpis?.money.platformFees ?? 0} max={feeBase} color="#6E64F0" />
            </div>
            <span className="pt-tile-sub" style={{ color: token.colorTextTertiary }}>
              Phí nền tảng {formatMoney(kpis?.money.platformFees ?? 0)}
            </span>
          </div>
        </Col>
        <Col xs={24} sm={12} xxl={6}>
          <div className="pt-tile" style={tileBorder}>
            <span className="pt-tile-label" style={{ color: token.colorTextSecondary }}>Hoàn cho người thuê</span>
            <span className="pt-tile-value" style={{ color: token.colorText }}>
              {tileValue(<AnimatedNumber value={kpis?.money.refunds ?? 0} format={formatMoney} />)}
            </span>
            <div className="pt-tile-delta">
              <DeltaChip
                current={kpis?.money.refunds}
                previous={previous?.money.refunds}
                money
                goodWhenUp={false}
                loading={loading}
                bounds={previous}
              />
            </div>
            <div className="pt-tile-visual">
              <Meter value={kpis?.money.refunds ?? 0} max={refundBase} color="#F4B740" />
            </div>
            <span className="pt-tile-sub" style={{ color: token.colorTextTertiary }}>
              Nạp thành công {formatMoney(kpis?.money.depositsSucceeded ?? 0)}
            </span>
          </div>
        </Col>
        <Col xs={24} sm={12} xxl={6}>
          <div className="pt-tile" style={tileBorder}>
            <span className="pt-tile-label" style={{ color: token.colorTextSecondary }}>Đánh giá trung bình</span>
            <span className="pt-tile-value" style={{ color: token.colorText }}>
              {tileValue(
                kpis?.people.averageRating == null ? '—' : formatRating(kpis.people.averageRating),
              )}
            </span>
            <div className="pt-tile-delta">
              <DeltaChip
                current={kpis?.people.averageRating}
                previous={previous?.people.averageRating}
                rating
                loading={loading}
                bounds={previous}
              />
            </div>
            <span className="pt-tile-visual pt-tile-stars" style={{ color: 'var(--pt-star)' }}>
              {[0, 1, 2, 3, 4].map((index) => (
                <Icon
                  key={index}
                  glyph={Star}
                  size={13}
                  strokeWidth={1.5}
                  style={{
                    fill: 'currentColor',
                    opacity:
                      kpis?.people.averageRating == null
                        ? 0.18
                        : index < Math.floor(kpis.people.averageRating)
                          ? 1
                          : index < kpis.people.averageRating
                            ? 0.55
                            : 0.18,
                  }}
                />
              ))}
            </span>
            <span className="pt-tile-sub" style={{ color: token.colorTextTertiary }}>
              {formatNumber(kpis?.people.ratingsCreated ?? 0)} đánh giá mới ·{' '}
              {formatNumber(kpis?.people.activePlayers ?? 0)} người chơi hoạt động
            </span>
          </div>
        </Col>
      </Row>
      {kpis ? (
        <Typography.Text className="pt-period-note" type="secondary">
          Tính từ {new Date(kpis.from).toLocaleString('vi-VN')} đến {new Date(kpis.to).toLocaleString('vi-VN')}.
          {previous ? (
            <> Kỳ trước so sánh: từ {new Date(previous.from).toLocaleString('vi-VN')} đến{' '}
            {new Date(previous.to).toLocaleString('vi-VN')}.</>
          ) : null}
        </Typography.Text>
      ) : null}
    </Card>
  )
}

/**
 * The two numbers the trend line actually plots, so the card is readable before the cursor moves.
 * The percentage verdict lives on the "Trong kỳ" tiles; repeating it here would only duplicate them,
 * so this shows the raw previous-window baseline that the tiles never print.
 */
function TrendStat({
  label,
  hue,
  value,
  previous,
  loading,
}: {
  label: string
  hue: string
  value: number | undefined
  previous: number | undefined
  loading: boolean
}) {
  return (
    <div className="pt-trend-stat">
      <span className="pt-trend-stat-label">
        <i className="pt-legend-dot" style={{ background: hue }} />
        {label}
      </span>
      <span className="pt-trend-stat-value">
        {loading ? <span className="pt-skel" style={{ width: 64, height: 26 }} /> : <AnimatedNumber value={value ?? 0} format={formatNumber} />}
      </span>
      <span className="pt-trend-stat-base">
        {previous == null
          ? 'Kỳ trước chưa có dữ liệu'
          : `Kỳ trước: ${formatNumber(previous)}`}
      </span>
    </div>
  )
}

/**
 * Change against the equally-long window that ended just before this one. Both numbers come from the
 * same KPI endpoint, so a period with no history says so instead of inventing a baseline.
 */
function DeltaChip({
  current,
  previous,
  money = false,
  rating = false,
  goodWhenUp = true,
  loading,
  bounds,
}: {
  current: number | null | undefined
  previous: number | null | undefined
  money?: boolean
  rating?: boolean
  goodWhenUp?: boolean
  loading: boolean
  bounds: AdminKpisDto | undefined
}) {
  if (loading) return <span className="pt-skel pt-skel-chip" />
  // `averageRating` is null when nobody rated in the window. That is an answer, not a missing one, so it
  // must not keep the chip shimmering as if the request were still running.
  if (current == null) {
    return (
      <span className="pt-delta" data-tone="flat">
        <Icon glyph={Minus} size={12} strokeWidth={2} /> Chưa có đánh giá trong kỳ
      </span>
    )
  }
  const shown = money ? formatMoney(current) : rating ? formatRating(current) : formatNumber(current)
  if (previous == null) {
    return (
      <span className="pt-delta" data-tone="flat">
        <Icon glyph={Minus} size={12} strokeWidth={2} /> Kỳ trước chưa có dữ liệu
      </span>
    )
  }
  const diff = current - previous
  if (rating) {
    const step = Number(diff.toFixed(2))
    if (step === 0) {
      return (
        <span className="pt-delta" data-tone="flat">
          <Icon glyph={Minus} size={12} strokeWidth={2} /> Giữ nguyên {shown} điểm
        </span>
      )
    }
    const favorable = step > 0
    return (
      <Tooltip title={comparisonHint(bounds)}>
        <span className="pt-delta" data-tone={favorable === goodWhenUp ? 'good' : 'bad'}>
          <Icon glyph={favorable ? ArrowUpRight : ArrowDownRight} size={12} strokeWidth={2} />
          {favorable ? '+' : '−'}
          {formatRating(Math.abs(step))} điểm
        </span>
      </Tooltip>
    )
  }
  if (previous === 0) {
    if (current === 0) {
      return (
        <span className="pt-delta" data-tone="flat">
          <Icon glyph={Minus} size={12} strokeWidth={2} /> Không phát sinh trong kỳ
        </span>
      )
    }
    return (
      <Tooltip title={comparisonHint(bounds)}>
        <span className="pt-delta" data-tone={goodWhenUp ? 'good' : 'bad'}>
          <Icon glyph={ArrowUpRight} size={12} strokeWidth={2} /> Kỳ trước chưa có ({shown})
        </span>
      </Tooltip>
    )
  }
  const percent = (diff / previous) * 100
  if (Math.abs(percent) < 0.5) {
    return (
      <span className="pt-delta" data-tone="flat">
        <Icon glyph={Minus} size={12} strokeWidth={2} /> Gần như không đổi
      </span>
    )
  }
  const up = percent > 0
  return (
    <Tooltip title={comparisonHint(bounds)}>
      <span className="pt-delta" data-tone={up === goodWhenUp ? 'good' : 'bad'}>
        <Icon glyph={up ? ArrowUpRight : ArrowDownRight} size={12} strokeWidth={2} />
        {up ? '+' : '−'}
        {formatNumber(Math.abs(Math.round(percent)))}% so với kỳ trước
      </span>
    </Tooltip>
  )
}

function comparisonHint(bounds: AdminKpisDto | undefined): string {
  if (!bounds) return 'So với kỳ liền trước, độ dài bằng đúng kỳ đang xem.'
  return `Kỳ trước: từ ${new Date(bounds.from).toLocaleString('vi-VN')} đến ${new Date(
    bounds.to,
  ).toLocaleString('vi-VN')}`
}

function RecentOrdersCard({ query }: { query: UseQueryResult<AdminOrderPage, Error> }) {
  const { token } = theme.useToken()
  return (
    <Card className="pt-card" title="Đơn mới nhất" extra={<Link to="/orders">Xem tất cả</Link>}>
      <QueryError error={query.error} />
      {query.isLoading ? (
        <div className="pt-skel" style={{ height: 240, width: '100%' }} />
      ) : (query.data?.items.length ?? 0) === 0 ? (
        <TableEmpty description="Chưa có đơn thuê nào" />
      ) : (
        <div className="pt-feed" style={{ display: 'flex', flexDirection: 'column' }}>
          {query.data?.items.map((order) => (
            <Link key={order.id} to={`/orders/${order.id}`} className="pt-order-row">
              <span className="pt-avatar-initial">{order.hirer.name.slice(0, 1)}</span>
              <span style={{ minWidth: 0, flex: 1 }}>
                <span style={{ display: 'block', fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {order.hirer.name} → {order.player.name}
                </span>
                <span style={{ display: 'block', fontSize: 11.5, color: token.colorTextTertiary, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {order.games.map((game) => game.name).join(', ') || 'Chưa chọn game'} · {formatRelative(order.createdAt)}
                </span>
              </span>
              <StatusTag status={order.status} />
              <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', fontSize: 13 }}>
                {formatMoney(order.totalPrice)}
              </span>
            </Link>
          ))}
        </div>
      )}
    </Card>
  )
}

function AuditFeedCard({ query }: { query: UseQueryResult<AdminAuditLogPage, Error> }) {
  const { token } = theme.useToken()
  return (
    <Card className="pt-card" title="Hoạt động quản trị" extra={<Link to="/audit">Xem nhật ký</Link>}>
      <QueryError error={query.error} />
      {query.isLoading ? (
        <div className="pt-skel" style={{ height: 240, width: '100%' }} />
      ) : (query.data?.items.length ?? 0) === 0 ? (
        <TableEmpty description="Chưa có thao tác quản trị nào" />
      ) : (
        <div className="pt-feed" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {query.data?.items.map((entry) => {
            const actor = entry.admin?.name ?? 'Tài khoản đã xoá'
            const action = labelOf(AUDIT_ACTION_LABELS, entry.action)
            const summary = auditDetailSummary(entry)
            return (
              <Link
                key={entry.id}
                to={`/audit?action=${encodeURIComponent(entry.action)}`}
                className="pt-audit-row"
              >
                <i className="pt-legend-dot" style={{ background: '#6E64F0', marginTop: 7 }} />
                <div style={{ minWidth: 0 }}>
                  <Typography.Paragraph
                    ellipsis={{ rows: 2, tooltip: `${actor} · ${action}` }}
                    style={{ fontSize: 13, color: token.colorText, marginBottom: 0 }}
                  >
                    <span style={{ fontWeight: 600 }}>{actor}</span>
                    <span style={{ color: token.colorTextTertiary }}> · </span>
                    {action}
                  </Typography.Paragraph>
                  <Typography.Paragraph
                    ellipsis={{ rows: 2, tooltip: summary }}
                    style={{ fontSize: 11.5, color: token.colorTextSecondary, marginBottom: 0 }}
                  >
                    {summary}
                  </Typography.Paragraph>
                </div>
                <Tooltip title={formatDateTime(entry.createdAt)}>
                  <span className="pt-audit-time" style={{ color: token.colorTextTertiary }}>
                    {formatRelative(entry.createdAt)}
                  </span>
                </Tooltip>
              </Link>
            )
          })}
        </div>
      )}
    </Card>
  )
}

function PendingPayoutsCard({
  stats,
  kpis,
}: {
  stats: PlatformOverview | undefined
  kpis: AdminKpisDto | undefined
}) {
  const { token } = theme.useToken()
  return (
    <Card className="pt-card" title="Chi trả đang chờ">
      <Row gutter={[12, 12]}>
        <Col span={12}>
          <div className="pt-tile" style={{ borderColor: token.colorBorderSecondary }}>
            <span className="pt-tile-label" style={{ color: token.colorTextSecondary }}>Người dùng</span>
            <span className="pt-tile-value" style={{ color: token.colorText }}>
              <AnimatedNumber value={stats?.money.pendingUserWithdrawals ?? 0} format={formatNumber} />
            </span>
            <span className="pt-tile-sub" style={{ color: token.colorTextTertiary }}>
              {formatMoney(kpis?.queue.pendingUserWithdrawalAmount ?? 0)}
            </span>
          </div>
        </Col>
        <Col span={12}>
          <div className="pt-tile" style={{ borderColor: token.colorBorderSecondary }}>
            <span className="pt-tile-label" style={{ color: token.colorTextSecondary }}>Tổ chức từ thiện</span>
            <span className="pt-tile-value" style={{ color: token.colorText }}>
              <AnimatedNumber value={stats?.money.pendingCharityWithdrawals ?? 0} format={formatNumber} />
            </span>
            <span className="pt-tile-sub" style={{ color: token.colorTextTertiary }}>
              {formatMoney(kpis?.queue.pendingCharityWithdrawalAmount ?? 0)}
            </span>
          </div>
        </Col>
      </Row>
    </Card>
  )
}

function KpiSurface({
  icon,
  hue,
  label,
  value,
  format,
  loading,
  to,
  children,
}: {
  icon: ReactNode
  hue: string
  label: string
  value: number
  format: (value: number) => string
  loading: boolean
  to?: string
  children: ReactNode
}) {
  const { token } = theme.useToken()
  const style = { background: token.colorBgContainer, borderColor: token.colorBorderSecondary }
  const body = (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <div className="pt-kpi-label" style={{ color: token.colorTextSecondary }}>{label}</div>
          <div className="pt-kpi-value" style={{ color: token.colorText }}>
            {loading ? <span className="pt-skel" style={{ width: 96, height: 30 }} /> : <AnimatedNumber value={value} format={format} />}
          </div>
        </div>
        <div
          className="pt-kpi-icon"
          style={{ background: `linear-gradient(150deg, ${hue}33, ${hue}0D)`, color: hue, boxShadow: `inset 0 0 0 1px ${hue}2E` }}
        >
          {icon}
        </div>
      </div>
      <div className="pt-kpi-foot">{children}</div>
    </>
  )
  if (to) {
    return (
      <Link to={to} className="pt-kpi pt-kpi-link" style={style} aria-label={`Mở trang ${label}`}>
        {body}
      </Link>
    )
  }
  return (
    <div className="pt-kpi" style={style}>
      {body}
    </div>
  )
}

function Meter({ value, max, color }: { value: number; max: number; color: string }) {
  const percent = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <div className="pt-meter">
      <i style={{ transform: `scaleX(${percent / 100})`, background: color }} />
    </div>
  )
}

function ShareBar({ segments }: { segments: { value: number; color: string; title?: string }[] }) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0)
  return (
    <div className="pt-share">
      {segments.map((segment, index) => (
        <i
          key={index}
          title={segment.title}
          style={{
            background: segment.color,
            width: total > 0 ? `${(segment.value / total) * 100}%` : '33.3%',
            opacity: segment.value === 0 ? 0.25 : 1,
          }}
        />
      ))}
    </div>
  )
}