import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { App as AntApp, ConfigProvider } from 'antd'
import viVN from 'antd/locale/vi_VN'
import { RouterProvider } from 'react-router-dom'
import { router } from '@/app/router'
import { useResolvedTheme } from '@/lib/themeMode'
import { brandThemes } from '@/theme'

export function Root({ client }: { client: QueryClient }) {
  const resolved = useResolvedTheme()
  return (
    <ConfigProvider locale={viVN} theme={brandThemes[resolved]}>
      <AntApp>
        <QueryClientProvider client={client}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </AntApp>
    </ConfigProvider>
  )
}