import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { discover } from '@/core/modules/registry'
import { installPointer } from '@/core/motion/pointer'
import { initQuality } from '@/core/perf/quality'
import { initTheme } from '@/core/theme'
import { App } from '@/app/App'
import { ErrorBoundary } from '@/ui/ErrorBoundary'
import './styles/tokens.css'
import './styles/glass.css'
import './styles/app.css'
import './styles/login.css'
import './styles/team.css'
import './styles/theme.css'
import './styles/liquid.css'

initTheme()
initQuality()
installPointer()
discover()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
