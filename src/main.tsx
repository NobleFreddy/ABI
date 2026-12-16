import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'katex/dist/katex.min.css'
import './index.css'
import { App } from './App'
import { initBackup } from './lib/backup'
import { migrateAbiAgenda } from './lib/migrate'

migrateAbiAgenda()
initBackup()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
