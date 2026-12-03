import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'

export const Route = createFileRoute('/tracking/$token')({ component: LegacyTrackingRedirect })

function LegacyTrackingRedirect() {
  const navigate = useNavigate()
  useEffect(() => { void navigate({ to: '/tracking', replace: true }) }, [navigate])
  return <main className="tracking-page tracking-search-page"><section className="tracking-main tracking-search-main"><p className="tracking-search-hint">Membuka halaman pencarian tiket…</p></section></main>
}
