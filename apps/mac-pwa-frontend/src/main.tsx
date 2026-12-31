import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'

// El Service Worker se registra desde la aplicación (componente
// `PwaBanners`), que es quien avisa de las versiones nuevas y del estado de la
// conexión.

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('No s’ha trobat l’element arrel de l’aplicació.')

createRoot(rootElement).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
