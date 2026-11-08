import { describe, expect, it } from 'vitest'
import { auditDetailSummary } from '@/lib/auditSummary'

const UUID = '5f2b8c1e-9a4d-4b7f-8c2a-1e9d7f3b5a10'

const summary = (detail: Record<string, unknown> | null, reason: string | null = null): string =>
  auditDetailSummary({ detail, reason })

describe('auditDetailSummary', () => {
  it('đổi trạng thái tài khoản đọc thành câu before → after, không lộ UUID', () => {
    const text = summary({
      before: { isActive: true, role: 'USER', adminRole: null, status: 'ONLINE', isPlayer: true },
      after: { isActive: false, role: 'USER', adminRole: null, status: 'MAINTAIN', isPlayer: true },
    })
    expect(text).toBe('Trạng thái hoạt động: Đang hoạt động → Đã khoá · Trạng thái: Trực tuyến → Bảo trì')
  })

  it('quyền quản trị và loại tài khoản dùng nhãn tiếng Việt chung', () => {
    const text = summary({
      before: { role: 'USER', adminRole: null },
      after: { role: 'ADMIN', adminRole: 'FINANCE' },
    })
    expect(text).toContain('Loại tài khoản: Người dùng → Quản trị')
    expect(text).toContain('Quyền quản trị: — → Tài chính')
  })

  it('lần lưu không đổi giá trị nào vẫn kể tên các mục đã sửa', () => {
    const text = summary({
      fields: ['organizationName', 'information', 'address', 'contactEmail', 'phone', 'avatarUrl', 'isActive'],
      before: { isActive: true },
      after: { isActive: true },
    })
    expect(text).toBe('Đã lưu: Tên tổ chức, Thông tin giới thiệu, Địa chỉ, Email liên hệ…')
  })

  it('sửa cấu hình phí đọc thành phần trăm, không phải điểm cơ bản', () => {
    expect(summary({ key: 'order.platform_fee_bps', before: 1000, after: 1250 })).toBe(
      'Phí nền tảng: 10% → 12,5%',
    )
  })

  it('thêm cấu hình gọi tên cấu hình thay vì chữ Giá trị trống nghĩa', () => {
    expect(summary({ key: 'wallet.pending_release_hours', value: 6 })).toBe(
      'Thời gian chờ rút doanh thu: 6 giờ',
    )
  })

  it('bật bảo trì và duyệt rút tiền đều thành lời thường', () => {
    expect(summary({ enabled: true })).toBe('Chế độ bảo trì: Bật')
    expect(summary({ decision: 'APPROVED', amount: 120_000, userId: UUID })).toBe(
      'Kết quả xử lý: Đã duyệt · Số tiền: 120.000 đ',
    )
  })

  it('broadcast nêu tiêu đề và số người nhận', () => {
    expect(summary({ title: 'Bảo trì hệ thống', recipients: 42 })).toBe(
      'Tiêu đề thông báo: Bảo trì hệ thống · 42 người nhận',
    )
  })

  it('xử lý báo cáo bỏ adjustment bằng 0 và giấu mọi id', () => {
    const text = summary({
      decision: 'APPROVED',
      orderId: UUID,
      targetId: UUID,
      points: 0,
      satisfaction: -2,
      refundAmount: 0,
      accountLocked: true,
    })
    expect(text).toBe('Kết quả xử lý: Đã duyệt · Điểm hài lòng: -2 · Khoá tài khoản: Có')
    expect(text).not.toContain(UUID)
  })

  it('chi từ thiện đọc trạng thái trước sau kèm tên quỹ và số tiền', () => {
    expect(summary({ charity: 'Quỹ Vì Trẻ Em', amount: 500_000, before: 'PENDING', after: 'PAID' })).toBe(
      'Trạng thái: Chờ xử lý → Đã chi · Tổ chức từ thiện: Quỹ Vì Trẻ Em · Số tiền: 500.000 đ',
    )
  })

  it('sửa game kể mục đã lưu và đếm thể loại, không in danh sách id', () => {
    const text = summary({ fields: ['name', 'displayName', 'gameTypeIds'], gameTypeIds: [UUID, UUID] })
    expect(text).toBe('Thể loại game: 2 · Đã lưu: Tên, Tên hiển thị, Thể loại game')
  })

  it('đổi ảnh không in đường dẫn tệp', () => {
    expect(summary({ fields: ['avatarUrl'], before: {}, after: { avatarUrl: '/uploads/x.jpg' } })).toBe(
      'Ảnh đại diện: — → Đã đổi ảnh',
    )
  })

  it('không có chi tiết thì dùng lý do người thao tác đã nêu', () => {
    expect(summary(null, 'Khoá vì tố cáo có bằng chứng')).toBe('Khoá vì tố cáo có bằng chứng')
    expect(summary(null)).toBe('Không có chi tiết kèm theo')
    expect(summary({ orderId: UUID })).toBe('Không có chi tiết kèm theo')
  })

  it('cắt chữ quá dài và giới hạn bốn ý để dòng không phình ra', () => {
    const text = summary({ title: 'a'.repeat(200), recipients: 1, enabled: true, name: 'Liên Quân', no: 3 })
    expect(text).toContain('…')
    expect(text.split(' · ')).toHaveLength(4)
    expect(text.length).toBeLessThan(220)
  })

  it('không lọt enum trần hay UUID ra câu chữ', () => {
    const text = summary({
      before: { status: 'ONLINE', role: 'CHARITY', adminRole: 'MODERATOR' },
      after: { status: 'BUSY', role: 'USER', adminRole: 'SUPER_ADMIN' },
      userId: UUID,
      decision: 'UPHELD',
    })
    expect(text).not.toMatch(/[A-Z]{2,}_[A-Z]{2,}/)
    expect(text).not.toContain(UUID)
    expect(text).toContain('Kết quả xử lý: Giữ nguyên')
  })
})