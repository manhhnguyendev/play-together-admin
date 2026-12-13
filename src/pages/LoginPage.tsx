import {
  ClipboardList,
  Lock,
  Mail,
  ScrollText,
  ShieldCheck,
} from 'lucide-react'
import { Icon } from '@/components/Icon'
import { Alert, App, Button, Card, Form, Input, Typography } from 'antd'
import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { toApiError } from '@/api/client'
import { useAdminStore } from '@/auth/store'
import { BrandMark } from '@/components/BrandMark'

interface LoginForm {
  email: string
  password: string
}

const POINTS = [
  { icon: <Icon glyph={ClipboardList} />, text: 'Đơn thuê, đối soát và hoàn tiền trong một hàng chờ' },
  { icon: <Icon glyph={ScrollText} />, text: 'Sổ tiền ký quỹ, chi trả và quyên góp theo thời gian thực' },
  { icon: <Icon glyph={ShieldCheck} />, text: 'Mọi thao tác quản trị đều để lại nhật ký có lý do' },
]

export default function LoginPage() {
  const status = useAdminStore((state) => state.status)
  const signIn = useAdminStore((state) => state.signIn)
  const authError = useAdminStore((state) => state.error)
  const { message } = App.useApp()
  const [submitting, setSubmitting] = useState(false)

  if (status === 'signedIn') return <Navigate to="/" replace />

  const onFinish = async (values: LoginForm) => {
    setSubmitting(true)
    try {
      await signIn(values.email.trim(), values.password)
      message.success('Đăng nhập thành công')
    } catch (error) {
      message.error(toApiError(error).message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="pt-login">
      <div className="pt-login-art">
        <div className="pt-hero-art" aria-hidden="true" />
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <BrandMark size={34} />
          <span style={{ fontWeight: 700, fontSize: 16 }}>Play Together</span>
        </div>
        <div>
          <div className="pt-overline">Bảng điều hành · Vận hành nền tảng</div>
          <h1 className="pt-login-title">Một chỗ nhìn hết đơn, tiền và kiểm duyệt</h1>
          <p className="pt-login-lede">
            Công cụ vận hành cho đội ngũ Play Together: theo dõi dòng tiền ký quỹ, xử lý hàng chờ
            kiểm duyệt và tra lại mọi thay đổi đã thực hiện.
          </p>
        </div>
        <div className="pt-login-points">
          {POINTS.map((point) => (
            <div key={point.text} className="pt-login-point">
              <i>{point.icon}</i>
              {point.text}
            </div>
          ))}
        </div>
      </div>

      <div className="pt-login-side">
        <Card className="pt-login-card pt-rise">
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, marginBottom: 24 }}>
            <BrandMark size={44} />
            <Typography.Title level={3} style={{ margin: 0 }}>
              Đăng nhập quản trị
            </Typography.Title>
            <Typography.Text type="secondary">Dành cho tài khoản được gán quyền vận hành</Typography.Text>
          </div>

          {authError ? (
            <Alert type="warning" title={authError} showIcon style={{ marginBottom: 16 }} />
          ) : null}

          <Form<LoginForm> layout="vertical" onFinish={onFinish} disabled={submitting}>
            <Form.Item
              name="email"
              label="Email"
              rules={[{ required: true, message: 'Nhập email quản trị' }]}
            >
              <Input prefix={<Icon glyph={Mail} />} placeholder="Email quản trị của bạn" autoComplete="username" />
            </Form.Item>
            <Form.Item
              name="password"
              label="Mật khẩu"
              rules={[{ required: true, message: 'Nhập mật khẩu' }]}
            >
              <Input.Password prefix={<Icon glyph={Lock} />} placeholder="••••••••" autoComplete="current-password" />
            </Form.Item>
            <Button type="primary" htmlType="submit" block loading={submitting}>
              Đăng nhập
            </Button>
          </Form>

          <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginTop: 16, marginBottom: 0, textAlign: 'center' }}>
            Mọi thao tác sau đăng nhập đều được ghi vào nhật ký vận hành.
          </Typography.Paragraph>
        </Card>
      </div>
    </div>
  )
}