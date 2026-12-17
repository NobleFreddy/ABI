// muss zuerst laufen: merkt sich, welche Bereiche auf diesem Gerät schon Daten hatten
import './lib/presence'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'katex/dist/katex.min.css'
import './index.css'
import { App } from './App'
import { initBackup } from './lib/backup'
import { migrateAbiAgenda } from './lib/migrate'
import { initAuth } from './lib/auth'

migrateAbiAgenda()
initBackup()
initAuth()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
