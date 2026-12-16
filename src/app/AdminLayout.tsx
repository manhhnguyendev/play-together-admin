import {
  Banknote,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Flag,
  HeartHandshake,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Megaphone,
  MessageSquareText,
  Monitor,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Sun,
  Users,
  Wrench,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Dropdown, Layout, Menu, Result, Segmented, Tooltip, theme } from 'antd'
import type { MenuProps } from 'antd'
import { useState, type ReactNode } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { healthControllerCheck } from '@/api/generated/endpoints/health/health'
import { ACCENTS, type AccentKey } from '@/accent'
import { useAdminStore } from '@/auth/store'
import { canOpenPath, canOpenSection, sectionOf, tierOf, visibleSections } from '@/auth/permissions'
import { BrandMark } from '@/components/BrandMark'
import { Icon } from '@/components/Icon'
import { useAccent } from '@/lib/accentMode'
import { ADMIN_TIER_LABELS } from '@/lib/labels'
import { NAV_GROUPS, SECTION_META } from '@/lib/sections'
import { useResolvedTheme, useThemeMode, type ThemeMode } from '@/lib/themeMode'

const ICONS: Record<string, ReactNode> = {
  '/': <Icon glyph={LayoutDashboard} size={17} />,
  '/orders': <Icon glyph={ClipboardList} size={17} />,
  '/users': <Icon glyph={Users} size={17} />,
  '/withdrawals': <Icon glyph={Banknote} size={17} />,
  '/money': <Icon glyph={ScrollText} size={17} />,
  '/charities': <Icon glyph={HeartHandshake} size={17} />,
  '/reports': <Icon glyph={Flag} size={17} />,
  '/ratings': <Icon glyph={Star} size={17} />,
  '/feedback': <Icon glyph={MessageSquareText} size={17} />,
  '/broadcast': <Icon glyph={Megaphone} size={17} />,
  '/catalog': <Icon glyph={LayoutGrid} size={17} />,
  '/configs': <Icon glyph={SlidersHorizontal} size={17} />,
  '/maintenance': <Icon glyph={Wrench} size={17} />,
  '/audit': <Icon glyph={ShieldCheck} size={17} />,
}

const THEME_OPTIONS = [
  { value: 'light', label: <Tooltip title="Sáng"><Icon glyph={Sun} size={15} /></Tooltip> },
  { value: 'dark', label: <Tooltip title="Tối"><Icon glyph={Moon} size={15} /></Tooltip> },
  { value: 'system', label: <Tooltip title="Theo hệ thống"><Icon glyph={Monitor} size={15} /></Tooltip> },
]

export function AdminLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAdminStore((state) => state.user)
  const signOut = useAdminStore((state) => state.signOut)
  const { token } = theme.useToken()
  const [collapsed, setCollapsed] = useState(false)
  const mode = useThemeMode((state) => state.mode)
  const setMode = useThemeMode((state) => state.setMode)
  const accent = useAccent((state) => state.accent)
  const setAccent = useAccent((state) => state.setAccent)
  const resolved = useResolvedTheme()

  const accentItems: MenuProps['items'] = Object.entries(ACCENTS).map(([key, ramp]) => ({
    key,
    label: (
      <span className="pt-accent-item">
        <span className="pt-accent-dot" style={{ background: ramp.light.seed }} aria-hidden="true" />
        <span>{ramp.label}</span>
      </span>
    ),
  }))

  const health = useQuery({
    queryKey: ['ops', 'health'],
    queryFn: () => healthControllerCheck(),
    refetchInterval: 60_000,
    retry: 1,
  })
  const healthLabel = health.isPending
    ? 'Đang nối API…'
    : health.isSuccess
      ? 'API đang hoạt động'
      : 'Mất kết nối API'

  const tier = tierOf(user)
  const allowed = visibleSections(tier)
  const section = sectionOf(location.pathname)
  const meta = SECTION_META[section] ?? SECTION_META['/']
  // Dossier routes carry their own RBAC key but sit under the account list in the sider; a tier that
  // may read the dossier without a menu entry of its own gets no highlight rather than a wrong one.
  const navKey = section === '/users/:id' ? '/users' : section
  const selectedKeys =
    canOpenPath(tier, location.pathname) && allowed.includes(navKey) ? [navKey] : []

  const menuItems: MenuProps['items'] = NAV_GROUPS.flatMap((group) => {
    const keys = group.keys.filter((key) => allowed.includes(key))
    if (keys.length === 0) return []
    return [
      ...(group.title
        ? [{ key: `group:${group.title}`, label: group.title, type: 'group' as const }]
        : []),
      ...keys.map((key) => ({
        key,
        icon: <span className="pt-nav-icon">{ICONS[key]}</span>,
        label: SECTION_META[key].label,
      })),
    ]
  })

  const accountMenu: MenuProps['items'] = [
    ...(canOpenSection(tier, '/audit')
      ? [{ key: 'audit', icon: <Icon glyph={ShieldCheck} size={15} />, label: 'Nhật ký thao tác' }]
      : []),
    { type: 'divider' as const },
    { key: 'logout', icon: <Icon glyph={LogOut} size={15} />, label: 'Đăng xuất', danger: true },
  ]

  const denied = !canOpenPath(tier, location.pathname)
  const initial = user?.name?.slice(0, 1) ?? 'A'
  const tierLabel = tier ? ADMIN_TIER_LABELS[tier] : 'Chưa phân quyền'

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Sider
        className="pt-sider"
        width={232}
        breakpoint="lg"
        collapsedWidth={68}
        collapsed={collapsed}
        onCollapse={setCollapsed}
        trigger={null}
        theme="light"
        style={{ background: 'var(--pt-sider-bg)', borderInlineEnd: `1px solid ${token.colorBorderSecondary}` }}
      >
        <div className="pt-brand" style={{ justifyContent: collapsed ? 'center' : 'flex-start', paddingInline: collapsed ? 0 : 20 }}>
          <BrandMark size={30} />
          {collapsed ? null : (
            <span style={{ minWidth: 0 }}>
              <span style={{ display: 'block', fontWeight: 700, color: token.colorText, lineHeight: 1.3 }}>
                Play Together
              </span>
              <span style={{ display: 'block', fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase', color: token.colorTextTertiary, lineHeight: 1.3 }}>
                Bảng điều hành
              </span>
            </span>
          )}
        </div>
        <Menu
          className="pt-nav"
          theme="light"
          mode="inline"
          items={menuItems}
          selectedKeys={selectedKeys}
          onClick={({ key }) => navigate(key)}
        />
      </Layout.Sider>

      <Layout>
        <Layout.Header className="pt-header">
          <div className="pt-header-left">
            <Button
              type="text"
              className="pt-collapse-btn"
              icon={collapsed ? <Icon glyph={PanelLeftOpen} size={17} /> : <Icon glyph={PanelLeftClose} size={17} />}
              onClick={() => setCollapsed(!collapsed)}
              aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            />
            <div className="pt-crumb">
              <span className="pt-crumb-group">{meta.group}</span>
              <Icon glyph={ChevronRight} size={12} strokeWidth={2} className="pt-crumb-sep" />
              <span className="pt-crumb-label" style={{ color: token.colorText }}>{meta.label}</span>
            </div>
          </div>
          <div className="pt-header-actions">
            <Segmented
              className="pt-theme-seg"
              value={mode}
              onChange={(value) => setMode(value as ThemeMode)}
              options={THEME_OPTIONS}
              aria-label="Chế độ giao diện"
            />
            <Dropdown
              trigger={['click']}
              placement="bottomRight"
              menu={{
                items: accentItems,
                selectable: true,
                selectedKeys: [accent],
                onClick: ({ key }) => setAccent(key as AccentKey),
              }}
            >
              <Tooltip title="Màu nhấn">
                <Button
                  type="text"
                  className="pt-accent-btn"
                  aria-label="Chọn màu nhấn"
                  icon={<Icon glyph={Palette} size={15} />}
                />
              </Tooltip>
            </Dropdown>
            <span className="pt-header-divider" aria-hidden="true" />
            <Dropdown
              trigger={['click']}
              placement="bottomRight"
              menu={{
                items: accountMenu,
                onClick: ({ key }) => {
                  if (key === 'logout') void signOut()
                  if (key === 'audit') navigate('/audit')
                },
              }}
              popupRender={(node) => (
                <div className="pt-profile-pop">
                  <div className="pt-profile-card">
                    <span className="pt-profile-avatar pt-profile-avatar-lg">{initial}</span>
                    <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <strong style={{ fontSize: 13, color: token.colorText }}>{user?.name ?? 'Quản trị viên'}</strong>
                      <span style={{ fontSize: 11.5, color: token.colorTextTertiary, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {user?.email ?? 'Chưa có email'}
                      </span>
                      <span style={{ fontSize: 11, color: resolved === 'dark' ? '#BCB3FF' : '#473EB0', fontWeight: 600 }}>
                        {tierLabel}
                      </span>
                    </span>
                  </div>
                  {node}
                </div>
              )}
            >
              <button type="button" className="pt-profile" aria-label="Mở menu tài khoản">
                <span className="pt-profile-avatar">{initial}</span>
                <span className="pt-profile-text">
                  <strong style={{ color: token.colorText }}>{user?.name ?? 'Quản trị viên'}</strong>
                  <small style={{ color: token.colorTextTertiary }}>{tierLabel}</small>
                </span>
                <Icon glyph={ChevronDown} size={13} className="pt-profile-caret" />
              </button>
            </Dropdown>
          </div>
        </Layout.Header>

        <Layout.Content className="pt-content">
          {denied ? (
            <>
              {tier === null ? (
                <Alert
                  type="warning"
                  showIcon
                  title="Tài khoản của bạn chưa được gán quyền vận hành"
                  description="Một quản trị viên cao nhất có thể gán quyền Kiểm duyệt hoặc Tài chính cho tài khoản này. Đăng xuất rồi đăng nhập lại sau khi được gán."
                  style={{ marginBottom: 16 }}
                />
              ) : null}
              <Result
                status="403"
                title="Trang này nằm ngoài quyền của bạn"
                subTitle="Mỗi nhóm vận hành chỉ thấy phần việc của mình. Quay lại bảng tổng quan để xem những gì bạn được phép làm."
                extra={
                  <Button type="primary" onClick={() => navigate('/')}>Về bảng tổng quan</Button>
                }
              />
            </>
          ) : (
            <Outlet />
          )}
        </Layout.Content>

        <Layout.Footer className="pt-footer">
          <span className="pt-footer-brand">
            <BrandMark size={14} />
            Play Together · Bảng điều hành
          </span>
          <span className="pt-footer-meta">
            <span className={health.isSuccess ? 'pt-dot' : health.isPending ? 'pt-dot pt-dot-busy' : 'pt-dot pt-dot-down'} />
            {healthLabel}
            <span className="pt-footer-sep" aria-hidden="true" />
            © 2026 Play Together
          </span>
        </Layout.Footer>
      </Layout>
    </Layout>
  )
}