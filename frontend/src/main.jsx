import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './i18n/index.js'
import './styles.css'
import App from './App.jsx'
import ThemeProvider from './app/ThemeProvider.jsx'
import SessionProvider from './app/SessionProvider.jsx'
import { ToastProvider } from './ui/kit/Toast.jsx'

/*
 * The service worker is what makes the browser offer to install AREA, and
 * what lets an installed copy open offline.
 *
 * It is registered only in a built app. In development it would serve a
 * cached shell over the dev server's own module graph and you would spend an
 * afternoon wondering why an edit did nothing.
 */
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* No installation and no offline shell. The app itself is unaffected. */
    })
  })
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider>
      <SessionProvider>
        <ToastProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </ToastProvider>
      </SessionProvider>
    </ThemeProvider>
  </React.StrictMode>,
)
