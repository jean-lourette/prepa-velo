import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow-condensed/latin-600.css'
import './style.css'
import { App } from './App'
for (const c of ['prepa-cle-claude', 'prepa-echange']) localStorage.removeItem(c) // reste de l'ancien échange
registerSW({ immediate: true })
createRoot(document.getElementById('racine')!).render(<App />)
