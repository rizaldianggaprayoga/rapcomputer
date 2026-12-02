import type { ReactNode } from 'react'
import { createRootRoute, HeadContent, Outlet, Scripts } from '@tanstack/react-router'
import '../styles.css'
import '../modal.css'
import '../auth.css'

export const Route = createRootRoute({
  head: () => ({
    links: [
      { rel: 'icon', href: '/assets/rap-app-icon-192.png', type: 'image/png', sizes: '192x192' },
      { rel: 'apple-touch-icon', href: '/assets/rap-app-icon-192.png' },
      { rel: 'manifest', href: '/manifest.webmanifest' },
    ],
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'theme-color', content: '#0757ce' },
      { title: 'RAP Computer' },
      { name: 'description', content: 'Aplikasi kasir dan service RAP Computer.' },
    ],
  }),
  component: Root,
})

function Root() {
  return <Document><Outlet /></Document>
}

function Document({ children }: Readonly<{ children: ReactNode }>) {
  return <html lang="id"><head><HeadContent /></head><body>{children}<Scripts /></body></html>
}
