import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, LoaderCircle, LockKeyhole } from 'lucide-react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'

export const Route = createFileRoute('/login')({ component: LoginPage })

function LoginPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [checkingSession, setCheckingSession] = useState(isSupabaseConfigured)

  useEffect(() => {
    if (!supabase) return

    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      if (data.session) void navigate({ to: '/' })
      else setCheckingSession(false)
    })
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) void navigate({ to: '/' })
    })

    return () => {
      active = false
      authListener.subscription.unsubscribe()
    }
  }, [navigate])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || submitting) return

    setSubmitting(true)
    setErrorMessage('')
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
    } catch {
      setErrorMessage('Email atau password tidak cocok. Periksa kembali lalu coba lagi.')
      setSubmitting(false)
    }
  }

  if (!isSupabaseConfigured) {
    return (
      <main className="auth-screen">
        <section className="auth-card" aria-labelledby="login-title">
          <img className="auth-brand-image" src="/assets/rap-sidebar-logo.png" alt="RAP Komputer" />
          <div className="eyebrow">RAP KOMPUTER · POINT OF SALE</div>
          <h1 id="login-title">Autentikasi belum dikonfigurasi</h1>
          <p>Tambahkan URL dan anon key Supabase ke file .env untuk mengaktifkan login staf.</p>
          <Link className="checkout-button auth-link-button" to="/">Buka mode demo <ArrowRight size={16} /></Link>
          <small>Gunakan akun staf yang dibuat oleh administrator Supabase.</small>
        </section>
      </main>
    )
  }

  if (checkingSession) {
    return <main className="auth-screen"><div className="auth-loading"><LoaderCircle size={17} /> Memeriksa sesi masuk…</div></main>
  }

  return (
    <main className="auth-screen">
      <form className="auth-card" onSubmit={handleSubmit} aria-labelledby="login-title">
        <img className="auth-brand-image" src="/assets/rap-sidebar-logo.png" alt="RAP Komputer" />
        <div className="eyebrow">RAP KOMPUTER · POINT OF SALE</div>
        <h1 id="login-title">Selamat datang kembali</h1>
        <p>Masuk dengan akun staf untuk membuka kasir.</p>
        <label htmlFor="login-email">Email
          <input id="login-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nama@toko.com" />
        </label>
        <label htmlFor="login-password">Password
          <input id="login-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Masukkan password" />
        </label>
        {errorMessage && <div className="login-error" role="alert">{errorMessage}</div>}
        <button className="checkout-button" type="submit" disabled={submitting}>
          {submitting ? <><LoaderCircle className="auth-spinner" size={16} /> Memverifikasi…</> : <><LockKeyhole size={16} /> Masuk ke kasir <ArrowRight size={16} /></>}
        </button>
        <small>Akun staf dikelola oleh administrator Supabase.</small>
      </form>
    </main>
  )
}
