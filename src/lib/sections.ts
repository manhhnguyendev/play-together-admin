/** One source for where a route sits in the console: sider groups and page overlines. */
export interface SectionMeta {
  group: string
  label: string
}

export const SECTION_META: Record<string, SectionMeta> = {
  '/': { group: 'Bảng điều hành', label: 'Tổng quan' },
  '/orders': { group: 'Vận hành', label: 'Đơn thuê' },
  '/users': { group: 'Vận hành', label: 'Tài khoản' },
  // Route riêng theo RBAC (`/users/:id` mở cho cả FINANCE) nhưng vẫn thuộc nhóm Tài khoản.
  '/users/:id': { group: 'Vận hành', label: 'Hồ sơ tài khoản' },
  '/withdrawals': { group: 'Vận hành', label: 'Chi trả' },
  '/money': { group: 'Vận hành', label: 'Sổ tiền' },
  '/charities': { group: 'Vận hành', label: 'Từ thiện' },
  '/reports': { group: 'Kiểm duyệt', label: 'Báo cáo' },
  '/ratings': { group: 'Kiểm duyệt', label: 'Đánh giá gắn cờ' },
  '/feedback': { group: 'Kiểm duyệt', label: 'Phản hồi' },
  '/broadcast': { group: 'Kiểm duyệt', label: 'Thông báo' },
  '/catalog': { group: 'Quản trị', label: 'Danh mục game' },
  '/configs': { group: 'Quản trị', label: 'Cấu hình' },
  '/maintenance': { group: 'Quản trị', label: 'Bảo trì' },
  '/audit': { group: 'Quản trị', label: 'Nhật ký thao tác' },
}

export const NAV_GROUPS: { title: string; keys: string[] }[] = [
  { title: '', keys: ['/'] },
  { title: 'Vận hành', keys: ['/orders', '/users', '/withdrawals', '/money', '/charities'] },
  { title: 'Kiểm duyệt', keys: ['/reports', '/ratings', '/feedback', '/broadcast'] },
  { title: 'Quản trị', keys: ['/catalog', '/configs', '/maintenance', '/audit'] },
]