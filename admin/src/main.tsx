import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './design-system'
import './index.css'
import './admin.css'
import App from './App'
import { createHalClient, fetchTransport, localTokenStore } from './hal/client'
import type { Transport } from './hal/client'

async function transport(): Promise<Transport> {
  // npm run dev → 목 어댑터 (server/api-spec/examples). npm run dev:api · 배포 → 실제 서버.
  if (import.meta.env.MODE === 'mock') {
    const { createMockTransport } = await import('./mock/transport')
    return createMockTransport()
  }
  return fetchTransport
}

const client = createHalClient({ transport: await transport(), tokens: localTokenStore() })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App client={client} />
  </StrictMode>,
)
