import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { App as AntApp, ConfigProvider } from 'antd'
import viVN from 'antd/locale/vi_VN'
import { useMemo } from 'react'
import { RouterProvider } from 'react-router-dom'
import { router } from '@/app/router'
import { useAccent } from '@/lib/accentMode'
import { useResolvedTheme } from '@/lib/themeMode'
import { buildTheme } from '@/theme'

export function Root({ client }: { client: QueryClient }) {
  const resolved = useResolvedTheme()
  const accent = useAccent((state) => state.accent)
  // AntD rebuilds its derived token map whenever the theme object identity changes, so it is memoised
  // on the two inputs that actually affect it.
  const theme = useMemo(() => buildTheme(resolved, accent), [resolved, accent])

  return (
    <ConfigProvider locale={viVN} theme={theme}>
      <AntApp>
        <QueryClientProvider client={client}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </AntApp>
    </ConfigProvider>
  )
}