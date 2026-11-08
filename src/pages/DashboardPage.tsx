import {
  AccountBookOutlined,
  CheckCircleFilled,
  InboxOutlined,
  ProfileOutlined,
  ReloadOutlined,
  RightOutlined,
  StarFilled,
  TeamOutlined,
} from '@ant-design/icons'
import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { Button, Card, Col, Row, Segmented, Tooltip, Typography, theme } from 'antd'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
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
import { QueryError } from '@/components/QueryError'
import { StatusTag } from '@/components/StatusTag'
import { TableEmpty } from '@/components/TableEmpty'
import { auditDetailSummary } from '@/lib/auditSummary'
import { statusHue } from '@/lib/chartHues'
import { buildOrderSeries } from '@/lib/dashboardSeries'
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

/** Inclusive lower bound, snapped to local midnight so a day is never cut in half. */
const periodFrom = (days: number): string => {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - days).toISOString()
}

const SERIES_PAGE_CAP = 10

export default function DashboardPage() {
  const [period, setPeriod] = useState<Period>('week')
  const tier = tierOf(useAdminStore((state) => state.user))
  const { token } = theme.useToken()
  const days = PERIODS.find((item) => item.value === period)?.days ?? 0
  const canOrders = canOpenSection(tier, '/orders')
  const canAudit = canOpenSection(tier, '/audit')
  const canMoney = canOpenSection(tier, '/money')
  const moderationTo = MODERATION_LINKS.find((item) => canOpenSection(tier, item.section))?.to

  const statsQuery = useQuery({
    queryKey: adminKeys.stats,
    queryFn: adminService.stats,
    refetchInterval: 60_000,
  })
  const kpisQuery = useQuery({
    queryKey: [...opsKeys.kpis, { period }],
    queryFn: () => opsService.kpis({ from: periodFrom(days) }),
  })
  const seriesQuery = useQuery({
    queryKey: [...opsKeys.orders, 'dashboard-series', period],
    enabled: canOrders,
    queryFn: async () => {
      const first = await opsService.orders({ from: periodFrom(days), sort: 'createdAt', page: 1, pageSize: 100 })
      const rows: AdminOrderRowDto[] = [...first.items]
      const pages = Math.min(first.meta.totalPages, SERIES_PAGE_CAP)
      for (let page = 2; page <= pages; page += 1) {
        const next = await opsService.orders({ from: periodFrom(days), sort: 'createdAt', page, pageSize: 100 })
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
  const busy = statsQuery.isFetching || kpisQuery.isFetching || seriesQuery.isFetching
  const updatedAt = statsQuery.dataUpdatedAt
    ? new Date(statsQuery.dataUpdatedAt).toLocaleTimeString('vi-VN')
    : '—'

  const refresh = () => {
    void statsQuery.refetch()
    void kpisQuery.refetch()
    if (canOrders) {
      void seriesQuery.refetch()
      void recentQuery.refetch()
    }
    if (canAudit) void auditQuery.refetch()
    if (canMoney) void heldEscrowsQuery.refetch()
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
              icon={<ReloadOutlined spin={busy} />}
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
            icon={<TeamOutlined />}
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
            loading={statsQuery.isLoading}
            icon={<ProfileOutlined />}
            hue="#4096FF"
            label="Đơn thuê"
            value={stats?.orders.total ?? 0}
            format={formatNumber}
            to={canOrders ? '/orders' : undefined}
          >
            {canOrders ? <Sparkline values={points.map((point) => point.created)} color="#4096FF" /> : null}
            <span style={{ color: token.colorTextSecondary }}>
              {formatNumber(stats?.orders.active ?? 0)} đang chạy · {formatNumber(stats?.orders.completed ?? 0)} hoàn thành
            </span>
          </KpiSurface>
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <KpiSurface
            loading={statsQuery.isLoading}
            icon={<AccountBookOutlined />}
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
            icon={<InboxOutlined />}
            hue="#FF85C0"
            label="Hàng chờ kiểm duyệt"
            value={queueTotal}
            format={formatNumber}
            to={moderationTo}
          >
            {queueTotal === 0 && !statsQuery.isLoading ? (
              <span style={{ color: token.colorSuccess, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CheckCircleFilled /> Hàng chờ trống, không việc tồn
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
              className="pt-card"
              style={{ height: '100%' }}
              title="Diễn biến đơn thuê"
              extra={
                // The legend names two lines; when the period has no orders neither is drawn, so the
                // key disappears with them instead of describing an empty box.
                points.some((point) => point.created > 0 || point.settled > 0) ? (
                  <span className="pt-trend-legend" style={{ color: token.colorTextSecondary }}>
                    <span><i className="pt-legend-dot" style={{ background: '#6E64F0', marginRight: 6 }} />Tạo mới</span>
                    <span><i className="pt-legend-dot" style={{ background: '#F4B740', marginRight: 6 }} />Hoàn thành</span>
                  </span>
                ) : null
              }
            >
              <QueryError error={seriesQuery.error} />
              {seriesQuery.isLoading ? (
                <div className="pt-skel" style={{ height: 240, width: '100%' }} />
              ) : (
                <TrendChart points={points} />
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
          <PeriodCard kpis={kpis} periodLabel={PERIODS.find((item) => item.value === period)?.label ?? ''} error={kpisQuery.error} />
          {canOrders ? (
            <div style={{ marginTop: 16 }}>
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
                  <CheckCircleFilled /> Hàng chờ trống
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
                  <i className="pt-legend-dot" style={{ background: item.hue }} />
                  <span style={{ minWidth: 0, flex: 1 }}>
                    <span className="pt-queue-label">{item.label}</span>
                    {item.sub ? (
                      <span className="pt-queue-sub" style={{ color: token.colorTextTertiary }}>{item.sub}</span>
                    ) : null}
                  </span>
                  <span className="pt-queue-count">{formatNumber(item.count)}</span>
                  <RightOutlined style={{ fontSize: 10, color: token.colorTextTertiary }} />
                </Link>
              ))}
              {queueItems.length === 0 ? (
                <TableEmpty description="Quyền của bạn không có hàng chờ nào" />
              ) : null}
            </div>
          </Card>
          <div style={{ marginTop: 16 }}>
            {canAudit ? <AuditFeedCard query={auditQuery} /> : <PendingPayoutsCard stats={stats} kpis={kpis} />}
          </div>
        </Col>
      </Row>
    </div>
  )
}

function PeriodCard({
  kpis,
  periodLabel,
  error,
}: {
  kpis: AdminKpisDto | undefined
  periodLabel: string
  error: Error | null
}) {
  const { token } = theme.useToken()
  const feeBase = (kpis?.money.playerPayouts ?? 0) + (kpis?.money.platformFees ?? 0)
  const refundBase = (kpis?.money.playerPayouts ?? 0) + (kpis?.money.refunds ?? 0)
  return (
    <Card className="pt-card" title="Trong kỳ" extra={<span className="pt-status" data-tone="purple">{periodLabel}</span>}>
      <QueryError error={error} />
      <Row gutter={[12, 12]}>
        <Col xs={12} md={6}>
          <div className="pt-tile" style={{ borderColor: token.colorBorderSecondary }}>
            <span className="pt-tile-label" style={{ color: token.colorTextSecondary }}>Đơn tạo mới</span>
            <span className="pt-tile-value" style={{ color: token.colorText }}>
              <AnimatedNumber value={kpis?.orders.created ?? 0} format={formatNumber} />
            </span>
            <Meter value={kpis?.orders.endedEarlyRateBps ?? 0} max={10_000} color="#FF7A45" />
            <span className="pt-tile-sub" style={{ color: token.colorTextTertiary }}>
              {formatNumber(kpis?.orders.settled ?? 0)} hoàn tất · {formatBasisPoints(kpis?.orders.endedEarlyRateBps ?? 0)} kết thúc sớm
            </span>
          </div>
        </Col>
        <Col xs={12} md={6}>
          <div className="pt-tile" style={{ borderColor: token.colorBorderSecondary }}>
            <span className="pt-tile-label" style={{ color: token.colorTextSecondary }}>Trả cho người chơi</span>
            <span className="pt-tile-value" style={{ color: token.colorText }}>
              <AnimatedNumber value={kpis?.money.playerPayouts ?? 0} format={formatMoney} />
            </span>
            <Meter value={kpis?.money.platformFees ?? 0} max={feeBase} color="#6E64F0" />
            <span className="pt-tile-sub" style={{ color: token.colorTextTertiary }}>
              Phí nền tảng {formatMoney(kpis?.money.platformFees ?? 0)}
            </span>
          </div>
        </Col>
        <Col xs={12} md={6}>
          <div className="pt-tile" style={{ borderColor: token.colorBorderSecondary }}>
            <span className="pt-tile-label" style={{ color: token.colorTextSecondary }}>Hoàn cho người thuê</span>
            <span className="pt-tile-value" style={{ color: token.colorText }}>
              <AnimatedNumber value={kpis?.money.refunds ?? 0} format={formatMoney} />
            </span>
            <Meter value={kpis?.money.refunds ?? 0} max={refundBase} color="#F4B740" />
            <span className="pt-tile-sub" style={{ color: token.colorTextTertiary }}>
              Nạp thành công {formatMoney(kpis?.money.depositsSucceeded ?? 0)}
            </span>
          </div>
        </Col>
        <Col xs={12} md={6}>
          <div className="pt-tile" style={{ borderColor: token.colorBorderSecondary }}>
            <span className="pt-tile-label" style={{ color: token.colorTextSecondary }}>Đánh giá trung bình</span>
            <span className="pt-tile-value" style={{ color: token.colorText }}>
              {kpis?.people.averageRating == null ? '—' : kpis.people.averageRating.toFixed(2)}
            </span>
            <span style={{ display: 'inline-flex', gap: 3, color: 'var(--pt-star)', fontSize: 14 }}>
              {[0, 1, 2, 3, 4].map((index) => (
                <StarFilled
                  key={index}
                  style={{
                    opacity:
                      kpis?.people.averageRating == null
                        ? 0.18
                        : index < Math.floor(kpis.people.averageRating)
                          ? 1
                          : index < kpis.people.averageRating
                            ? 0.5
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
        <Typography.Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 0, fontSize: 12 }}>
          Tính từ {new Date(kpis.from).toLocaleString('vi-VN')} đến {new Date(kpis.to).toLocaleString('vi-VN')}.
        </Typography.Paragraph>
      ) : null}
    </Card>
  )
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
        <div style={{ display: 'flex', flexDirection: 'column' }}>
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
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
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
        <div className="pt-kpi-icon" style={{ background: `${hue}1F`, color: hue }}>{icon}</div>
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