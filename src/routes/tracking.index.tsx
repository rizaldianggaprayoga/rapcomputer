import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState, type FormEvent } from 'react'
import { Activity, Check, CheckCircle2, Clock3, Laptop2, LoaderCircle, MessageCircle, Search, ShieldCheck, Wrench, Send, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import '../tracking-chat.css'

export const Route = createFileRoute('/tracking/')({ component: TrackingSearchPage })

type TicketStatus = { ticket_no: string; device: string; status: string; created_at: string; updated_at: string; queue_position: number | null }
type PublicStoreInfo = { store_name: string; service_center: string; admin_online: boolean; whatsapp_number: string }
type ChatMessage = { id: string; message: string; sender: 'customer' | 'admin'; created_at: string }
const stages = ['Menunggu', 'Diperiksa', 'Dikerjakan', 'Selesai']
const statusCopy: Record<string, string> = {
  Menunggu: 'Tiket sudah tercatat dan menunggu pemeriksaan teknisi.',
  Diperiksa: 'Teknisi sedang memeriksa perangkat dan mendiagnosis kendala.',
  Dikerjakan: 'Perangkat sedang ditangani oleh teknisi kami.',
  Selesai: 'Perbaikan selesai. Silakan hubungi RAP Komputer untuk pengambilan.',
  Dibatalkan: 'Tiket ini telah dibatalkan. Hubungi RAP Komputer bila memerlukan bantuan.',
}

function TrackingSearchPage() {
  const [ticketCode, setTicketCode] = useState('')
  const [searchedCode, setSearchedCode] = useState('')
  const [ticket, setTicket] = useState<TicketStatus | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [errorKind, setErrorKind] = useState<'invalid' | 'not-found' | 'service' | ''>('')
  const [storeInfo, setStoreInfo] = useState<PublicStoreInfo>({ store_name: 'RAP Komputer', service_center: 'Makassar', admin_online: false, whatsapp_number: '082171946048' })
  const [storeInfoAvailable, setStoreInfoAvailable] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [chatCode, setChatCode] = useState('')
  const [chatText, setChatText] = useState('')
  const [chatThread, setChatThread] = useState('')
  const [chatKey, setChatKey] = useState('')
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  const [chatBusy, setChatBusy] = useState(false)
  const [chatError, setChatError] = useState('')

  useEffect(() => {
    if (!chatThread || !chatKey || !supabase) return
    const client = supabase
    let active = true
    const load = async () => {
      const { data, error: loadError } = await client.rpc('get_service_chat_messages', { p_thread_id: chatThread, p_visitor_key: chatKey })
      if (!active) return
      if (loadError) setChatError('Percakapan tidak dapat dimuat. Pastikan migrasi chat sudah dijalankan.')
      else setChatMessages((data || []) as ChatMessage[])
    }
    void load()
    const timer = window.setInterval(() => void load(), 4000)
    return () => { active = false; window.clearInterval(timer) }
  }, [chatThread, chatKey])

  async function openChat() {
    const code = (ticket?.ticket_no || chatCode || ticketCode).trim().toUpperCase()
    if (!code) { setChatError('Masukkan nomor tiket service untuk memulai chat.'); return }
    if (!supabase) { setChatError('Chat belum terhubung ke server.'); return }
    setChatBusy(true); setChatError('')
    const storageKey = `rap-service-chat:${code}`
    let visitorKey = localStorage.getItem(storageKey)
    if (!visitorKey) { visitorKey = crypto.randomUUID(); localStorage.setItem(storageKey, visitorKey) }
    const { data, error: openError } = await supabase.rpc('open_service_chat', { p_ticket_code: code, p_visitor_key: visitorKey })
    if (openError || !data) setChatError(openError?.message.includes('already claimed') ? 'Chat tiket ini sudah dibuka dari browser lain. Gunakan perangkat yang pertama kali memulai chat.' : 'Tiket tidak ditemukan atau chat belum aktif.')
    else { setChatThread(data as string); setChatKey(visitorKey) }
    setChatBusy(false)
  }

  async function sendChatMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!chatText.trim() || !supabase || !chatThread || !chatKey) return
    setChatBusy(true)
    const { error: sendError } = await supabase.rpc('send_service_chat_message', { p_thread_id: chatThread, p_visitor_key: chatKey, p_message: chatText.trim() })
    if (sendError) setChatError('Pesan gagal dikirim. Coba lagi.')
    else { setChatText(''); setChatError('') }
    setChatBusy(false)
  }

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let active = true
    const loadStoreInfo = async () => {
      const { data, error: settingsError } = await client.rpc('get_public_store_info')
      const settings = data?.[0] as PublicStoreInfo | undefined
      if (!active) return
      setStoreInfoAvailable(!settingsError && Boolean(settings))
      if (!settingsError && settings) setStoreInfo(settings)
    }
    void loadStoreInfo()
    const timer = window.setInterval(() => void loadStoreInfo(), 30_000)
    window.addEventListener('focus', loadStoreInfo)
    const channel = client.channel('public-admin-presence-status')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'admin_presence_status' }, () => void loadStoreInfo())
      .subscribe()
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', loadStoreInfo); void client.removeChannel(channel) }
  }, [])

  async function findTicket(code: string) {
    const normalized = code.trim().toUpperCase().replace(/\s+/g, '')
    if (!/^[A-Z0-9-]{4,40}$/.test(normalized)) {
      setError('Masukkan kode tiket yang tercetak pada kartu service.')
      setErrorKind('invalid')
      setTicket(null)
      return
    }
    if (!supabase) {
      setError('Layanan tracking belum terhubung. Silakan hubungi RAP Komputer.')
      setErrorKind('service')
      setTicket(null)
      return
    }
    setLoading(true)
    setError('')
    setErrorKind('')
    setSearchedCode(normalized)
    const { data, error: lookupError } = await supabase.rpc('lookup_service_ticket_by_number', { ticket_code: normalized })
    if (lookupError) {
      const functionMissing = lookupError.code === 'PGRST202' || lookupError.code === '42883'
      setError(functionMissing
        ? 'Fitur pencarian belum diaktifkan pada database. Administrator perlu menjalankan ulang operational_features.sql di Supabase.'
        : `Pencarian gagal terhubung ke database (${lookupError.message}). Coba lagi beberapa saat.`)
      setErrorKind('service')
      setTicket(null)
    } else {
      const found = (data?.[0] as TicketStatus | undefined) || null
      setTicket(found)
      if (!found) {
        setError('Kode ini belum cocok dengan tiket di database. Periksa kembali kode pada kartu service atau pastikan tiket dibuat pada akun toko yang sama.')
        setErrorKind('not-found')
      }
    }
    setLoading(false)
  }

  useEffect(() => {
    if (!searchedCode || !ticket) return
    const timer = window.setInterval(() => void findTicket(searchedCode), 60_000)
    return () => window.clearInterval(timer)
  }, [searchedCode, Boolean(ticket)])

  function chatAdmin() {
    const digits = storeInfo.whatsapp_number.replace(/\D/g, '')
    const phone = digits.startsWith('0') ? `62${digits.slice(1)}` : digits.startsWith('8') ? `62${digits}` : digits
    if (!phone) return
    const ticketContext = ticket ? ` Nomor tiket saya ${ticket.ticket_no}.` : ''
    const message = `Halo ${storeInfo.store_name}, saya ingin bertanya tentang layanan service.${ticketContext}`
    window.location.href = `whatsapp://send?phone=${phone}&text=${encodeURIComponent(message)}`
  }

  const currentStage = ticket ? stages.indexOf(ticket.status) : -1
  const cancelled = ticket?.status === 'Dibatalkan'
  const updated = ticket ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(ticket.updated_at || ticket.created_at)) : ''

  return <main className="tracking-page tracking-search-page">
    <div className="tracking-glow tracking-glow-one"/><div className="tracking-glow tracking-glow-two"/>
    <header className="tracking-nav"><a href="/" className="tracking-logo"><img className="tracking-sidebar-logo" src="/assets/rap-sidebar-logo.png" alt="RAP Komputer"/></a><div className="tracking-header-meta"><span className="tracking-help">SERVICE CENTER · {storeInfo.service_center || 'Makassar'}</span><span className={`tracking-admin-status ${storeInfo.admin_online ? 'is-online' : 'is-offline'}`}><i/>{!storeInfoAvailable ? 'Status online belum tersambung' : storeInfo.admin_online ? 'Admin sedang online' : 'Admin sedang offline'}</span></div></header>
    <section className="tracking-main tracking-search-main">
      <div className="tracking-intro"><div className="tracking-eyebrow"><Activity size={14}/> SERVICE TRACKER</div><h1>Cek status <span>service.</span></h1><p>Masukkan nomor tiket pada kartu service untuk melihat status perbaikan dan posisi antrean laptop Anda.</p></div>
      <form className="tracking-search-form" onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); void findTicket(ticketCode) }}><label htmlFor="tracking-ticket-code">NOMOR TIKET SERVICE</label><div><Search size={18}/><input id="tracking-ticket-code" autoComplete="off" value={ticketCode} onChange={(event) => setTicketCode(event.target.value.toUpperCase())} placeholder="Contoh: SRV-261203-482" maxLength={14}/><button type="submit" disabled={loading || !ticketCode.trim()}>{loading ? <LoaderCircle className="tracking-spin" size={17}/> : 'Cari tiket'}</button></div><small>Gunakan kode yang tertulis di bawah QR atau kartu service.</small></form>
      {loading && <section className="tracking-card tracking-loading"><LoaderCircle className="tracking-spin" size={28}/><strong>Mencari tiket Anda</strong><span>Mohon tunggu sebentar…</span></section>}
      {!loading && error && <section className="tracking-card tracking-empty"><div className="tracking-empty-icon"><Search size={22}/></div><h2>{errorKind === 'service' ? 'Pencarian belum tersedia' : errorKind === 'invalid' ? 'Periksa kode tiket' : 'Tiket belum ditemukan'}</h2><p>{error}</p></section>}
      {!loading && !ticket && !error && <section className="tracking-search-hint"><ShieldCheck size={18}/><span>Data pelanggan tetap terlindungi. Halaman ini hanya menampilkan perangkat, status service, dan nomor antrean.</span></section>}
      {!loading && ticket && <section className="tracking-card">
        <div className="tracking-card-top"><div><span className="tracking-label">NOMOR TIKET</span><strong className="tracking-ticket">{ticket.ticket_no}</strong></div><span className="tracking-live"><span/> STATUS TERKINI</span></div>
        <div className="tracking-device"><span><Laptop2 size={22}/></span><div><small>PERANGKAT</small><strong>{ticket.device}</strong></div><ShieldCheck size={20}/></div>
        {ticket.queue_position && <div className="tracking-queue-card"><div><small>POSISI ANTREAN</small><strong>Perkiraan antrean service aktif</strong></div><b>#{ticket.queue_position}</b></div>}
        <div className={`tracking-status-banner ${currentStage === 3 ? 'complete' : ''} ${cancelled ? 'cancelled' : ''}`}><div className="tracking-status-icon">{cancelled ? <Activity size={19}/> : currentStage === 3 ? <CheckCircle2 size={20}/> : <Wrench size={19}/>}</div><div><small>STATUS SAAT INI</small><strong>{ticket.status}</strong><p>{statusCopy[ticket.status] || 'Status tiket diperbarui oleh teknisi.'}</p></div></div>
        {!cancelled && <div className="tracking-timeline"><div className="tracking-timeline-heading"><strong>Perjalanan perbaikan</strong><span><Clock3 size={13}/> Langkah {Math.max(1, currentStage + 1)} dari 4</span></div><div className="tracking-steps">{stages.map((stage, index) => <div className={`tracking-step ${index < currentStage ? 'complete' : ''} ${index === currentStage ? 'current' : ''}`} key={stage}><div className="tracking-step-marker">{index < currentStage ? <Check size={15}/> : <span>{String(index + 1).padStart(2, '0')}</span>}</div><div className="tracking-step-copy"><strong>{stage}</strong><small>{['Tiket diterima', 'Pemeriksaan perangkat', 'Proses perbaikan', 'Siap diambil'][index]}</small></div></div>)}</div></div>}
        <div className="tracking-card-footer"><span><Clock3 size={13}/> Pembaruan terakhir</span><strong>{updated}</strong></div>
      </section>}
      <p className="tracking-privacy"><ShieldCheck size={15}/> Anda dapat mencari tiket lain kapan saja menggunakan nomor tiketnya.</p>
    </section>
    <footer className="tracking-site-footer"><span>{storeInfo.store_name}</span><span>Perawatan terbaik untuk perangkat Anda.</span><span>© {new Date().getFullYear()} {storeInfo.store_name} · {storeInfo.service_center}</span></footer>
    <button className="tracking-chat-fab" aria-label="Buka chat" onClick={() => setChatOpen((open) => !open)}><MessageCircle size={21}/></button>
    {chatOpen && <section className="tracking-chat-panel"><header><div><strong>RAP Komputer</strong><small>Chat layanan pelanggan</small></div><button aria-label="Tutup chat" onClick={() => setChatOpen(false)}><X size={18}/></button></header>{chatThread ? <><div className="tracking-chat-messages">{chatMessages.length ? chatMessages.map((message) => <div key={message.id} className={`tracking-chat-message ${message.sender}`}><p>{message.message}</p><small>{new Date(message.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</small></div>) : <p className="tracking-chat-empty">Silakan tulis pertanyaan Anda. Admin akan membalas di sini.</p>}</div><form onSubmit={sendChatMessage}><input value={chatText} onChange={(event) => setChatText(event.target.value)} placeholder="Tulis pesan…" maxLength={1000}/><button disabled={chatBusy || !chatText.trim()} aria-label="Kirim pesan"><Send size={17}/></button></form></> : <div className="tracking-chat-start"><p>Masukkan nomor tiket agar admin dapat membantu service Anda.</p><input value={ticket ? ticket.ticket_no : chatCode || ticketCode} onChange={(event) => setChatCode(event.target.value.toUpperCase())} placeholder="Nomor tiket" disabled={Boolean(ticket)}/><button onClick={() => void openChat()} disabled={chatBusy}>{chatBusy ? 'Menghubungkan…' : 'Mulai chat'}</button></div>}{chatError && <small className="tracking-chat-error">{chatError}</small>}</section>}
  </main>
}
