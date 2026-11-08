import { QueryClient } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Root } from '@/app/Root'
import { useAdminStore } from '@/auth/store'
import './index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false },
  },
})

void useAdminStore.getState().bootstrap()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root client={queryClient} />
  </StrictMode>,
)