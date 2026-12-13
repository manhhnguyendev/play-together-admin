import {
  Pencil,
  Plus,
  RefreshCw,
} from 'lucide-react'
import { Icon } from '@/components/Icon'
import { useQuery } from '@tanstack/react-query'
import {
  Button,
  Form,
  Input,
  InputNumber,
  Modal,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd'
import type { TableProps } from 'antd'
import { useState } from 'react'
import { adminService } from '@/api/admin'
import { adminKeys, publicConfigKey } from '@/api/keys'
import type { ResolvedConfig } from '@/api/types'
import { ConfirmReasonModal } from '@/components/ConfirmReasonModal'
import { FilterCard } from '@/components/FilterCard'
import { PageHeader } from '@/components/PageHeader'
import { QueryError } from '@/components/QueryError'
import { ToneTag } from '@/components/StatusTag'
import { TableCard } from '@/components/TableCard'
import { TableEmpty } from '@/components/TableEmpty'
import { useApiMutation } from '@/hooks/useApiMutation'
import { trimOrUndefined } from '@/lib/forms'
import { formatDateTime, formatNumber } from '@/lib/format'

interface ConfigForm {
  title: string
  value: number
  description?: string
  reason?: string
}

interface CreateConfigForm extends ConfigForm {
  key: string
  no: number
}

const CONFIG_KEYS = [adminKeys.configs, publicConfigKey]

export default function ConfigsPage() {
  const [editing, setEditing] = useState<ResolvedConfig | null>(null)
  const [creating, setCreating] = useState(false)
  const [prefill, setPrefill] = useState<ResolvedConfig | null>(null)
  const [deleting, setDeleting] = useState<ResolvedConfig | null>(null)
  const [editForm] = Form.useForm<ConfigForm>()
  const [createForm] = Form.useForm<CreateConfigForm>()

  const query = useQuery({ queryKey: adminKeys.configs, queryFn: adminService.configs })

  const updateMutation = useApiMutation({
    mutationFn: (input: { id: string; values: ConfigForm }) =>
      adminService.updateConfig(input.id, {
        title: input.values.title.trim(),
        value: input.values.value,
        description: trimOrUndefined(input.values.description),
        reason: trimOrUndefined(input.values.reason),
      }),
    successMessage: 'Đã cập nhật cấu hình',
    invalidate: CONFIG_KEYS,
    onSuccess: () => setEditing(null),
  })

  const createMutation = useApiMutation({
    mutationFn: (values: CreateConfigForm) =>
      adminService.createConfig({
        key: values.key.trim(),
        no: values.no,
        title: values.title.trim(),
        value: values.value,
        description: trimOrUndefined(values.description),
        reason: trimOrUndefined(values.reason),
      }),
    successMessage: 'Đã thêm cấu hình',
    invalidate: CONFIG_KEYS,
    onSuccess: () => setCreating(false),
  })

  const deleteMutation = useApiMutation({
    mutationFn: (input: { id: string; reason: string }) =>
      adminService.deleteConfig(input.id, { reason: input.reason }),
    successMessage: 'Đã xoá cấu hình',
    invalidate: CONFIG_KEYS,
    onSuccess: () => setDeleting(null),
  })

  const startCreate = (row?: ResolvedConfig) => {
    setPrefill(row ?? null)
    setCreating(true)
  }

  const columns: TableProps<ResolvedConfig>['columns'] = [
    {
      title: 'Khoá',
      dataIndex: 'key',
      width: 260,
      render: (value: string) => <Typography.Text code>{value}</Typography.Text>,
    },
    {
      title: 'Cấu hình',
      dataIndex: 'title',
      render: (_, row) => (
        <span>
          <div>{row.title}</div>
          <Typography.Text type="secondary">{row.description ?? '—'}</Typography.Text>
        </span>
      ),
    },
    {
      title: 'Giá trị',
      dataIndex: 'value',
      width: 110,
      align: 'right',
      render: (value: number) => <Typography.Text strong>{formatNumber(value)}</Typography.Text>,
    },
    {
      title: 'Nguồn',
      dataIndex: 'id',
      width: 130,
      render: (value: string | null) => (value ? <ToneTag tone="info">Bản ghi</ToneTag> : <Tag>Mặc định</Tag>),
    },
    {
      title: 'Cập nhật',
      dataIndex: 'updatedAt',
      width: 150,
      render: (value: string, row) => (row.id ? formatDateTime(value) : '—'),
    },
    {
      title: '',
      key: 'actions',
      width: 150,
      render: (_, row) =>
        row.id ? (
          <Space>
            <Button
              size="small"
              icon={<Icon glyph={Pencil} />}
              aria-label="Sửa cấu hình"
              title="Sửa cấu hình"
              onClick={() => {
                setEditing(row)
              }}
            />
            <Button
              size="small"
              danger
              loading={deleteMutation.isPending && deleteMutation.variables?.id === row.id}
              onClick={() => setDeleting(row)}
            >
              Xoá
            </Button>
          </Space>
        ) : (
          <Button size="small" icon={<Icon glyph={Plus} />} onClick={() => startCreate(row)}>
            Tạo bản ghi
          </Button>
        ),
    },
  ]

  return (
    <>
      <PageHeader
        title="Cấu hình"
        description="Giá trị vận hành của hệ thống. Bật/tắt bảo trì nhanh ở trang Bảo trì."
        extra={
          <Button
            type="primary"
            icon={<Icon glyph={Plus} />}
            onClick={() => startCreate()}
          >
            Thêm cấu hình
          </Button>
        }
      />

      <QueryError error={query.error} />

      <FilterCard>
        <Button icon={<Icon glyph={RefreshCw} />} onClick={() => void query.refetch()} loading={query.isFetching}>
          Làm mới
        </Button>
        <Typography.Text type="secondary">
          Cấu hình lõi được tạo sẵn bởi seed; có thể chỉnh sửa giá trị nhưng không xoá được.
        </Typography.Text>
      </FilterCard>

      <TableCard>
        <Table<ResolvedConfig>
          rowKey="key"
          loading={query.isLoading}
          dataSource={query.data ?? []}
          columns={columns}
          pagination={false}
          scroll={{ x: 960 }}
          locale={{ emptyText: <TableEmpty description="Chưa có cấu hình nào" /> }}
        />
      </TableCard>

      <Modal
        title={`Cập nhật ${editing?.key ?? ''}`}
        open={editing !== null}
        onCancel={() => setEditing(null)}
        onOk={() => {
          void editForm.validateFields().then((values) => {
            if (editing?.id) updateMutation.mutate({ id: editing.id, values })
          })
        }}
        confirmLoading={updateMutation.isPending}
        destroyOnHidden
      >
        <Form<ConfigForm>
          form={editForm}
          layout="vertical"
          preserve={false}
          initialValues={
            editing
              ? { title: editing.title, value: editing.value, description: editing.description ?? '', reason: '' }
              : undefined
          }
        >
          <Form.Item name="title" label="Tiêu đề" rules={[{ required: true, min: 2, max: 150 }]}>
            <Input maxLength={150} />
          </Form.Item>
          <Form.Item name="value" label="Giá trị" rules={[{ required: true, message: 'Nhập giá trị' }]}>
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="description" label="Mô tả">
            <Input.TextArea rows={3} maxLength={1000} />
          </Form.Item>
          <Form.Item
            name="reason"
            label="Lý do thay đổi"
            rules={[{ max: 500, message: 'Tối đa 500 ký tự' }]}
            extra="Được ghi vào nhật ký thao tác cùng giá trị mới."
          >
            <Input.TextArea rows={2} maxLength={500} showCount placeholder="Cần tăng cửa sổ khiếu nại lên 48 giờ" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Thêm cấu hình"
        open={creating}
        onCancel={() => setCreating(false)}
        onOk={() => {
          void createForm.validateFields().then((values) => createMutation.mutate(values))
        }}
        confirmLoading={createMutation.isPending}
        destroyOnHidden
      >
        <Form<CreateConfigForm>
          form={createForm}
          layout="vertical"
          preserve={false}
          initialValues={
            prefill
              ? {
                  key: prefill.key,
                  title: prefill.title,
                  value: prefill.value,
                  description: prefill.description ?? '',
                }
              : { value: 0 }
          }
        >
          <Form.Item
            name="key"
            label="Khoá"
            rules={[
              { required: true, message: 'Nhập khoá' },
              {
                pattern: /^[a-z][a-z0-9_.]{2,99}$/,
                message: 'Chữ thường, cách nhau bằng dấu chấm',
              },
            ]}
            extra="Ví dụ: order.reminder_minutes"
          >
            <Input maxLength={100} />
          </Form.Item>
          <Form.Item
            name="no"
            label="Thứ tự"
            rules={[{ required: true, message: 'Nhập thứ tự' }]}
            extra="Chọn số thứ tự chưa dùng (1–1000)"
          >
            <InputNumber min={1} max={1000} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="title" label="Tiêu đề" rules={[{ required: true, min: 2, max: 150 }]}>
            <Input maxLength={150} />
          </Form.Item>
          <Form.Item name="value" label="Giá trị" rules={[{ required: true, message: 'Nhập giá trị' }]}>
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="description" label="Mô tả">
            <Input.TextArea rows={3} maxLength={1000} />
          </Form.Item>
          <Form.Item
            name="reason"
            label="Lý do thêm"
            rules={[{ max: 500, message: 'Tối đa 500 ký tự' }]}
            extra="Được ghi vào nhật ký thao tác cùng giá trị mới."
          >
            <Input.TextArea rows={2} maxLength={500} showCount placeholder="Thêm ngưỡng nhắc đơn cho đội vận hành" />
          </Form.Item>
        </Form>
      </Modal>

      <ConfirmReasonModal
        open={deleting !== null}
        title={`Xoá cấu hình ${deleting?.key ?? ''}?`}
        description="Cấu hình lõi không thể xoá, chỉ có thể sửa. Giá trị mặc định của hệ thống sẽ được dùng lại."
        okText="Xoá cấu hình"
        reasonLabel="Lý do xoá"
        danger
        loading={deleteMutation.isPending}
        placeholder="Không còn dùng sau khi đổi luồng nhắc đơn"
        onCancel={() => setDeleting(null)}
        onConfirm={(reason) => {
          if (deleting?.id) deleteMutation.mutate({ id: deleting.id, reason })
        }}
      />
    </>
  )
}
