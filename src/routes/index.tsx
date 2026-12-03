import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Bell, Boxes, Check,
  ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Clock3, CreditCard,
  LayoutDashboard, Menu, Minus, MonitorCog, MoreHorizontal, Package, Camera,
  FileSpreadsheet, FileText, Plus, ReceiptText, RotateCcw, Search, Settings2, ShoppingBag, ShoppingCart, SlidersHorizontal,
  LockKeyhole, LogOut, MessageCircle, ScanLine, Sparkles, Tag, Trash2, TrendingUp, UserRound, Users, Wallet, Wrench, X,
} from 'lucide-react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { toDataURL } from 'qrcode'
import jsPDF from 'jspdf'
import html2canvas from 'html2canvas'
import { BrowserMultiFormatReader } from '@zxing/browser'
import '../account-menu.css'

export const Route = createFileRoute('/')({ component: PointOfSale })

type Product = { id: string; name: string; specification?: string | null; category: string; sku: string; price: number; stock: number; image_url?: string | null; icon: string; color: string }
type CartLine = Product & { quantity: number }
type ServiceTicket = { id: string; ticket_no: string; customer_name: string; customer_phone: string | null; device: string; issue: string | null; status: string; estimated_cost: number; created_at: string; tracking_token?: string | null; invoice_printed_at?: string | null }
type SaleRecord = { id: string; invoice_no: string; customer_name: string | null; customer_phone?: string | null; total: number; discount?: number; amount_paid?: number | null; change_due?: number | null; payment_method: string; status: string; created_at: string; service_ticket_id?: string | null; receipt_printed_at?: string | null; invoice_saved_at?: string | null }
type SaleItem = { id: string; sale_id: string; product_id: string | null; product_name: string; specification?: string | null; quantity: number; unit_price: number; line_total: number }
type StockMovement = { id: string; product_name: string; quantity_change: number; reason: string; reference: string | null; actor_name?: string | null; created_at: string }
type ReturnRecord = { sale_item_id: string; quantity: number }
type SaleReturn = { saleId: string; item: SaleItem; quantity: number; reason: string }
type ReceiptLine = { id: string; name: string; specification?: string | null; quantity: number; price: number }
type Receipt = { invoice: string; date: string; customer: string; customerPhone?: string; payment: string; items: ReceiptLine[]; total: number; discount?: number; amountPaid?: number; changeDue?: number; serviceTicketId?: string | null; saleId?: string; status?: string; printedAt?: string; printCount?: number }
type WindowWithRapWhatsApp = Window & { rapComputerWhatsApp?: Window }

const startingProducts: Product[] = [
  { id: '1', name: 'Logitech Pebble M350', category: 'Mouse', sku: 'MOU-001', price: 245000, stock: 14, icon: '🖱️', color: 'lavender' },
  { id: '2', name: 'Logitech K380', category: 'Keyboard', sku: 'KEY-002', price: 385000, stock: 8, icon: '⌨️', color: 'peach' },
  { id: '3', name: 'JETE Headphone H2', category: 'Audio', sku: 'AUD-003', price: 179000, stock: 21, icon: '🎧', color: 'mint' },
  { id: '4', name: 'UGREEN USB-C Hub 6-in-1', category: 'Aksesoris', sku: 'ACC-004', price: 425000, stock: 6, icon: '🔌', color: 'blue' },
  { id: '5', name: 'Baseus Laptop Stand', category: 'Aksesoris', sku: 'ACC-005', price: 215000, stock: 11, icon: '💻', color: 'sand' },
  { id: '6', name: 'Sandisk Ultra 128GB', category: 'Storage', sku: 'STR-006', price: 139000, stock: 18, icon: '💾', color: 'pink' },
  { id: '7', name: 'Logitech C270 Webcam', category: 'Aksesoris', sku: 'ACC-007', price: 329000, stock: 5, icon: '📷', color: 'blue' },
  { id: '8', name: 'Taffware Cooling Pad', category: 'Aksesoris', sku: 'ACC-008', price: 195000, stock: 9, icon: '🌀', color: 'mint' },
]

const navItems = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Kasir', icon: ShoppingCart },
  { label: 'Service', icon: Wrench, badge: '4' },
  { label: 'Chat', icon: MessageCircle },
  { label: 'Produk', icon: Package },
  { label: 'Inventori', icon: Boxes },
  { label: 'Pelanggan', icon: Users },
  { label: 'Invoice', icon: ReceiptText },
]
const categories = ['Semua', 'Aksesoris', 'Mouse', 'Keyboard', 'Audio', 'Storage', 'Komputer', 'Laptop', 'Printer', 'Scaner', 'Jaringan']
const defaultSkuPrefixes: Record<string, string> = { aksesoris: 'ACC', mouse: 'MOU', keyboard: 'KEY', audio: 'AUD', storage: 'STR', komputer: 'KOM', laptop: 'LAP', printer: 'PRI', scaner: 'SCN', jaringan: 'JAR', lainnya: 'OTH' }

function nextProductSku(category: string, products: Product[]) {
  const categoryProducts = products.filter((product) => product.category.trim().toLocaleLowerCase('id-ID') === category.trim().toLocaleLowerCase('id-ID'))
  const prefixCounts = new Map<string, number>()
  for (const product of categoryProducts) {
    const match = (product.sku || '').trim().match(/^([A-Z0-9]+)-\d+$/i)
    if (match) prefixCounts.set(match[1].toUpperCase(), (prefixCounts.get(match[1].toUpperCase()) || 0) + 1)
  }
  const prefix = [...prefixCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
    || defaultSkuPrefixes[category.trim().toLocaleLowerCase('id-ID')]
    || category.trim().replace(/[^a-z0-9]/gi, '').slice(0, 3).toUpperCase()
    || 'PRD'
  const maxNumber = categoryProducts.reduce((maximum, product) => {
    const match = (product.sku || '').trim().match(new RegExp(`^${prefix}-(\\d+)$`, 'i'))
    return match ? Math.max(maximum, Number(match[1])) : maximum
  }, 0)
  return `${prefix}-${String(maxNumber + 1).padStart(3, '0')}`
}
const rupiah = (amount: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(amount)
const isReturnedStatus = (status?: string) => ['returned', 'partially_returned'].includes((status || '').toLowerCase())
const normalizeCustomerName = (name: string) => name.trim().toLocaleLowerCase('id-ID')
const toLocalDateInputValue = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const invoicePrintCountKey = (invoice: string) => `rap-invoice-print-count:${invoice}`
const WHATSAPP_ATTACHMENT_MAX_BYTES = 1_000_000
function canvasToJpegUnderLimit(source: HTMLCanvasElement, maxBytes = WHATSAPP_ATTACHMENT_MAX_BYTES) {
  const qualities = [0.96, 0.93, 0.9, 0.87, 0.84, 0.8, 0.76, 0.72, 0.68, 0.64]
  for (let scale = 1; scale >= 0.5; scale -= 0.1) {
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(source.width * scale))
    canvas.height = Math.max(1, Math.round(source.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Kanvas gambar tidak dapat diproses.')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(source, 0, 0, canvas.width, canvas.height)
    for (const quality of qualities) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality)
      const bytes = Math.ceil((dataUrl.length - dataUrl.indexOf(',') - 1) * 3 / 4)
      if (bytes <= maxBytes) return dataUrl
    }
  }
  throw new Error('Gambar tidak dapat dikompres hingga maksimal 1 MB.')
}
async function shareAttachment(file: File, text: string): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (!navigator.share || !navigator.canShare?.({ files: [file] })) return 'unsupported'
  try {
    await navigator.share({ files: [file], title: file.name, text })
    return 'shared'
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
    return 'unsupported'
  }
}
const formatPrintedAt = (date: string) => {
  const parts = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Jakarta' }).formatToParts(new Date(date))
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value || ''
  return `${part('weekday')}, ${part('day')}/${part('month')}/${part('year')} ${part('hour')}:${part('minute')} WIB`
}

function InvoiceVerificationQr({ invoice, total, date }: { invoice: string; total: number; date: string }) {
  const [imageUrl, setImageUrl] = useState('')

  useEffect(() => {
    let active = true
    const payload = JSON.stringify({ merchant: 'RAP Computer', invoice, total, date })
    void toDataURL(payload, { width: 360, margin: 1, errorCorrectionLevel: 'M' })
      .then((url) => { if (active) setImageUrl(url) })
      .catch(() => { if (active) setImageUrl('') })
    return () => { active = false }
  }, [invoice, total, date])

  if (!imageUrl) return null
  return <div className="invoice-verification-qr"><img src={imageUrl} alt={`QR verifikasi invoice ${invoice}`} /><small>Verifikasi invoice</small></div>
}

function PointOfSale() {
  const scannerVideoRef = useRef<HTMLVideoElement | null>(null)
  const [activeNav, setActiveNav] = useState('Kasir')
  const [category, setCategory] = useState('Semua')
  const [query, setQuery] = useState('')
  const [products, setProducts] = useState(startingProducts)
  const [cart, setCart] = useState<CartLine[]>([])
  const [customer, setCustomer] = useState('Pelanggan umum')
  const [walkInName, setWalkInName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [customerOption, setCustomerOption] = useState('general')
  const [payment, setPayment] = useState('Tunai')
  const [cashReceived, setCashReceived] = useState('')
  const [discount, setDiscount] = useState(0)
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [scanMode, setScanMode] = useState<'invoice' | null>(null)
  const [invoiceVerification, setInvoiceVerification] = useState<{ valid: boolean; invoice: string; customer?: string; date?: string; payment?: string; total?: number; details: string } | null>(null)
  const [productForm, setProductForm] = useState({ id: '', name: '', specification: '', category: 'Aksesoris', sku: '', price: '', stock: '', image_url: '' })
  const [notice, setNotice] = useState('')
  const [mobileCart, setMobileCart] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [serviceOpen, setServiceOpen] = useState(false)
  const [newServiceTicket, setNewServiceTicket] = useState<ServiceTicket | null>(null)
  const [newServiceQr, setNewServiceQr] = useState('')
  const [newServiceShareImage, setNewServiceShareImage] = useState('')
  const [tickets, setTickets] = useState<ServiceTicket[]>([])
  const [serviceChats, setServiceChats] = useState<{ id: string; thread_id: string; ticket_id: string; sender: 'customer' | 'admin'; message: string; created_at: string; read_at: string | null }[]>([])
  const [selectedChatTicket, setSelectedChatTicket] = useState('')
  const [adminChatText, setAdminChatText] = useState('')
  const [sales, setSales] = useState<SaleRecord[]>([])
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([])
  const [returnedQuantities, setReturnedQuantities] = useState<Record<string, number>>({})
  const [returnDraft, setReturnDraft] = useState<SaleReturn | null>(null)
  const [returnQuantity, setReturnQuantity] = useState(1)
  const [returnReason, setReturnReason] = useState('')
  const [lowStockThreshold, setLowStockThreshold] = useState(5)
  const lowStockSnapshot = useRef<Record<string, number> | null>(null)
  const [reportStartDate, setReportStartDate] = useState(() => toLocalDateInputValue(new Date()))
  const [reportEndDate, setReportEndDate] = useState(() => toLocalDateInputValue(new Date()))
  const [reportExportOpen, setReportExportOpen] = useState(false)
  const [saleItems, setSaleItems] = useState<Record<string, SaleItem[]>>({})
  const [invoiceEdit, setInvoiceEdit] = useState<{ sale: SaleRecord; items: SaleItem[] } | null>(null)
  const [invoiceToDelete, setInvoiceToDelete] = useState<SaleRecord | null>(null)
  const [invoiceFilter, setInvoiceFilter] = useState<'Semua' | 'Pembelian' | 'Service'>('Semua')
  const [deleteInvoiceStep, setDeleteInvoiceStep] = useState<'review' | 'verify'>('review')
  const [deleteInvoiceText, setDeleteInvoiceText] = useState('')
  const [deleteInvoiceLoading, setDeleteInvoiceLoading] = useState(false)
  const [clearDataKind, setClearDataKind] = useState<'service' | 'customers' | 'invoices' | null>(null)
  const [clearDataStep, setClearDataStep] = useState<'review' | 'verify'>('review')
  const [clearDataText, setClearDataText] = useState('')
  const [clearDataLoading, setClearDataLoading] = useState(false)
  const [customers, setCustomers] = useState<{ name: string; phone: string; source: string }[]>([])
  const [productOpen, setProductOpen] = useState(false)
  const [productDetails, setProductDetails] = useState<Product | null>(null)
  const [productPage, setProductPage] = useState(1)
  const [productImageFile, setProductImageFile] = useState<File | null>(null)
  const [productImagePreview, setProductImagePreview] = useState('')
  const [storeName, setStoreName] = useState('RAP Komputer')
  const [storeBranch, setStoreBranch] = useState('Cabang Makassar')
  const [whatsappNumber, setWhatsappNumber] = useState('082171946048')
  const [profileOpen, setProfileOpen] = useState(false)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const accountMenuRef = useRef<HTMLDivElement | null>(null)
  const [profileSaving, setProfileSaving] = useState(false)
  const [profile, setProfile] = useState({ name: 'Aditya Rahman', email: '', password: '', avatarUrl: '' })
  const [clockTime, setClockTime] = useState(() => new Date())
  const [sessionReady, setSessionReady] = useState(!isSupabaseConfigured)
  const [signedIn, setSignedIn] = useState(!isSupabaseConfigured)
  const [staffRole, setStaffRole] = useState<'admin' | 'kasir' | 'teknisi'>('kasir')
  const [serviceForm, setServiceForm] = useState({ customer: '', phone: '', device: '', issue: '', cost: '' })

  useEffect(() => {
    if (!accountMenuOpen) return
    const closeMenu = (event: MouseEvent) => { if (!(event.target as HTMLElement).closest('.profile-edit-trigger') && !accountMenuRef.current?.contains(event.target as Node)) setAccountMenuOpen(false) }
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setAccountMenuOpen(false) }
    document.addEventListener('mousedown', closeMenu)
    document.addEventListener('keydown', closeOnEscape)
    return () => { document.removeEventListener('mousedown', closeMenu); document.removeEventListener('keydown', closeOnEscape) }
  }, [accountMenuOpen])

  useEffect(() => {
    if (!supabase || !signedIn) return
    let active = true
    const loadChats = async () => {
      const { data } = await supabase!.from('service_chat_messages').select('*').order('created_at', { ascending: true }).limit(1000)
      if (active && data) setServiceChats(data as typeof serviceChats)
    }
    void loadChats()
    const timer = window.setInterval(() => void loadChats(), 4000)
    const channel = supabase.channel('admin-service-chat-inbox').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'service_chat_messages' }, () => void loadChats()).subscribe()
    return () => { active = false; window.clearInterval(timer); void supabase!.removeChannel(channel) }
  }, [signedIn])

  async function sendAdminChatMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const thread = serviceChats.find((chat) => chat.ticket_id === selectedChatTicket)?.thread_id
    if (!supabase || !thread || !adminChatText.trim()) return
    const { error } = await supabase.rpc('reply_service_chat_message', { p_thread_id: thread, p_message: adminChatText.trim() })
    if (error) setNotice(`Pesan tidak terkirim: ${error.message}`)
    else { setAdminChatText(''); const { data } = await supabase.from('service_chat_messages').select('*').order('created_at', { ascending: true }).limit(1000); if (data) setServiceChats(data as typeof serviceChats) }
  }

  async function markChatRead(ticketId: string) {
    const thread = serviceChats.find((chat) => chat.ticket_id === ticketId)?.thread_id
    if (!thread) return
    const readAt = new Date().toISOString()
    setServiceChats((chats) => chats.map((chat) => chat.ticket_id === ticketId && chat.sender === 'customer' && !chat.read_at ? { ...chat, read_at: readAt } : chat))
    if (supabase) {
      const { error } = await supabase.rpc('mark_service_chat_read', { p_thread_id: thread })
      if (error) setNotice(`Status baca chat belum tersimpan: ${error.message}`)
    }
  }

  useEffect(() => {
    if (selectedChatTicket && serviceChats.some((chat) => chat.ticket_id === selectedChatTicket && chat.sender === 'customer' && !chat.read_at)) void markChatRead(selectedChatTicket)
  }, [selectedChatTicket, serviceChats])

  async function saveNewPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (newPassword.length < 6) { setNotice('Kata sandi minimal 6 karakter.'); return }
    if (newPassword !== confirmPassword) { setNotice('Konfirmasi kata sandi belum sama.'); return }
    if (!supabase) { setNotice('Perubahan kata sandi memerlukan akun yang terhubung.'); return }
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    if (error) setNotice(`Kata sandi gagal diperbarui: ${error.message}`)
    else { setNotice('Kata sandi berhasil diperbarui.'); setPasswordOpen(false); setNewPassword(''); setConfirmPassword('') }
  }
  const [selectedServiceTicketId, setSelectedServiceTicketId] = useState<string | null>(null)
  const subtotal = cart.reduce((sum, line) => sum + line.price * line.quantity, 0)
  const appliedDiscount = Math.min(subtotal, Math.max(0, discount))
  const payableTotal = subtotal - appliedDiscount
  const totalQty = cart.reduce((sum, line) => sum + line.quantity, 0)
  const hour = clockTime.getHours()
  const timeGreeting = hour >= 5 && hour < 11 ? 'pagi' : hour < 15 && hour >= 11 ? 'siang' : hour < 19 && hour >= 15 ? 'sore' : 'malam'
  const firstName = profile.name.trim().split(/\s+/)[0] || 'Aditya'
  const currentDate = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(clockTime)
  const validSales = sales.filter((sale) => !['cancelled', 'canceled', 'dibatalkan', 'batal', 'returned'].includes(sale.status.toLowerCase()))
  const yesterday = new Date(clockTime)
  yesterday.setDate(yesterday.getDate() - 1)
  const salesToday = validSales.filter((sale) => new Date(sale.created_at).toDateString() === clockTime.toDateString())
  const salesYesterday = validSales.filter((sale) => new Date(sale.created_at).toDateString() === yesterday.toDateString())
  const revenueToday = salesToday.reduce((sum, sale) => sum + sale.total, 0)
  const revenueYesterday = salesYesterday.reduce((sum, sale) => sum + sale.total, 0)
  const formatTrend = (today: number, priorDay: number) => {
    if (priorDay === 0) return today === 0 ? '0%' : 'Baru'
    const percentage = Math.round(((today - priorDay) / priorDay) * 1000) / 10
    return `${percentage > 0 ? '+' : ''}${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(percentage)}%`
  }
  const ticketsToHandle = tickets.filter((ticket) => !['Selesai', 'Dibatalkan'].includes(ticket.status)).length
  const lowStockProducts = products.filter((product) => product.stock <= lowStockThreshold).length
  const reportStart = new Date(`${reportStartDate}T00:00:00`)
  const reportEnd = new Date(`${reportEndDate}T23:59:59.999`)
  const reportSales = sales.filter((sale) => {
    const date = new Date(sale.created_at)
    return date >= reportStart && date <= reportEnd
  })
  const reportRangeLabel = reportStartDate === reportEndDate
    ? new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }).format(reportStart)
    : `${new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(reportStart)} – ${new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(reportEnd)}`
  const filtered = useMemo(() => products.filter((item) => (category === 'Semua' || item.category === category) && `${item.name} ${item.sku}`.toLowerCase().includes(query.toLowerCase())), [category, products, query])
  const productsPerPage = 20
  const totalProductPages = Math.max(1, Math.ceil(filtered.length / productsPerPage))
  const visibleProducts = filtered.slice((productPage - 1) * productsPerPage, productPage * productsPerPage)
  useEffect(() => { setProductPage((page) => Math.min(page, totalProductPages)) }, [totalProductPages])
  useEffect(() => { const storedThreshold = Number(localStorage.getItem('rap-low-stock-threshold')); if (Number.isFinite(storedThreshold) && storedThreshold >= 0) setLowStockThreshold(storedThreshold) }, [])
  useEffect(() => {
    const current = Object.fromEntries(products.filter((product) => product.stock <= lowStockThreshold).map((product) => [product.id, product.stock]))
    const previous = lowStockSnapshot.current
    lowStockSnapshot.current = current
    if (!previous) return
    const newlyLow = products.filter((product) => current[product.id] !== undefined && previous[product.id] === undefined)
    if (newlyLow.length) setNotice(`Peringatan stok menipis: ${newlyLow.map((product) => product.name).join(', ')}.`)
  }, [products, lowStockThreshold])
  const availableServiceTickets = tickets.filter((ticket) => {
    const linkedInvoice = sales.find((sale) => sale.service_ticket_id === ticket.id || (
      normalizeCustomerName(sale.customer_name || '') === normalizeCustomerName(ticket.customer_name)
      && saleItems[sale.id]?.some((item) => item.product_id === null && item.product_name.trim().toLocaleLowerCase('id-ID').startsWith('service'))
    ))
    return ticket.status === 'Selesai' && !ticket.invoice_printed_at && !linkedInvoice
  })
  const savedInvoices = sales.filter((sale) => Boolean(sale.invoice_saved_at))
  const isServiceInvoice = (sale: SaleRecord) => Boolean(sale.service_ticket_id) || (saleItems[sale.id] || []).some((item) => item.product_id === null && item.product_name.trim().toLocaleLowerCase('id-ID').startsWith('service'))
  const filteredInvoices = savedInvoices.filter((sale) => invoiceFilter === 'Semua' || (invoiceFilter === 'Service' ? isServiceInvoice(sale) : !isServiceInvoice(sale)))
  const navigate = useNavigate()

  useEffect(() => {
    try {
      const saved = localStorage.getItem('rap-store-settings')
      if (saved) { const parsed = JSON.parse(saved); setStoreName(parsed.storeName || 'RAP Komputer'); setStoreBranch(parsed.storeBranch || 'Cabang Makassar'); setWhatsappNumber(parsed.whatsappNumber || '082171946048') }
    } catch { /* Ignore invalid local settings and use the defaults. */ }
    if (supabase) void supabase.rpc('get_public_store_info').then(({ data, error }) => {
      const settings = data?.[0]
      if (!error && settings) {
        setStoreName(settings.store_name || 'RAP Komputer')
        setStoreBranch(settings.service_center || 'Makassar')
        setWhatsappNumber(settings.whatsapp_number || '082171946048')
      }
    })
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 3000)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    const loadStaffRole = async () => { const { data, error } = await client.rpc('current_staff_role'); if (!error && ['admin', 'kasir', 'teknisi'].includes(data)) setStaffRole(data as 'admin' | 'kasir' | 'teknisi') }
    const loadProducts = () => client.from('products').select('id,name,specification,category,sku,price,stock,image_url').order('name').then(({ data }) => {
      if (data?.length) setProducts(data.map((item, index) => ({ ...item, price: Number(item.price), stock: Number(item.stock), icon: startingProducts[index % startingProducts.length].icon, color: startingProducts[index % startingProducts.length].color })))
    })
    client.auth.getSession().then(({ data }) => { setSignedIn(Boolean(data.session)); setSessionReady(true); if (data.session) { void loadStaffRole(); void loadProducts(); void loadWorkspaceData(); setProfile({ name: data.session.user.user_metadata?.full_name || data.session.user.email?.split('@')[0] || 'Pengguna', email: data.session.user.email || '', password: '', avatarUrl: data.session.user.user_metadata?.avatar_url || '' }) } })
    const { data: authListener } = client.auth.onAuthStateChange((_event, session) => { setSignedIn(Boolean(session)); if (session) { void loadStaffRole(); void loadProducts(); void loadWorkspaceData(); setProfile((old) => ({ ...old, name: session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || 'Pengguna', email: session.user.email || '', avatarUrl: session.user.user_metadata?.avatar_url || '' })) } else setStaffRole('kasir') })
    return () => authListener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase || !signedIn) return
    const client = supabase
    const presenceId = crypto.randomUUID()
    let active = true
    const touchPresence = (reportError = false) => {
      if (active && document.visibilityState !== 'hidden') {
        void client.rpc('touch_staff_presence', { p_presence_id: presenceId }).then(({ error }) => {
          if (active && reportError && error) setNotice(`Status online belum tercatat: ${error.message}. Jalankan ulang operational_features.sql di Supabase.`)
        })
      }
    }
    touchPresence(true)
    const timer = window.setInterval(() => touchPresence(), 30_000)
    const onVisibilityChange = () => touchPresence()
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      void client.rpc('clear_staff_presence', { p_presence_id: presenceId })
    }
  }, [signedIn])

  useEffect(() => {
    const timer = window.setInterval(() => setClockTime(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (isSupabaseConfigured && sessionReady && !signedIn) void navigate({ to: '/login' })
  }, [navigate, sessionReady, signedIn])

  useEffect(() => {
    if (!scanMode || !scannerVideoRef.current) return
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setNotice('Kamera memerlukan localhost atau HTTPS. Jika membuka aplikasi dari HP melalui jaringan lokal, gunakan alamat HTTPS.')
      setScanMode(null)
      return
    }
    let stopped = false
    let handled = false
    let controls: { stop: () => void } | undefined
    const reader = new BrowserMultiFormatReader()
    const video = scannerVideoRef.current
    void reader.decodeFromConstraints({ video: { facingMode: { ideal: 'environment' } }, audio: false }, video, (result, _error, activeControls) => {
      controls = activeControls
      if (!result || handled || stopped) return
      handled = true
      activeControls.stop()
      handleCameraScan(result.getText())
    }).then((startedControls) => {
      controls = startedControls
      if (stopped) startedControls.stop()
    }).catch((error: unknown) => {
      if (stopped || handled) return
      const name = error instanceof DOMException ? error.name : ''
      const message = name === 'NotAllowedError'
        ? 'Izin kamera ditolak. Izinkan akses kamera pada pengaturan browser, lalu coba lagi.'
        : name === 'NotFoundError'
          ? 'Kamera tidak ditemukan pada perangkat ini.'
          : `Kamera tidak dapat dibuka: ${error instanceof Error ? error.message : 'periksa izin kamera.'}`
      setNotice(message)
      setScanMode(null)
    })
    return () => {
      stopped = true
      controls?.stop()
    }
  }, [scanMode])

  useEffect(() => {
    if (!newServiceTicket?.tracking_token) return
    const trackingUrl = `${window.location.origin}/tracking`
    let active = true
    setNewServiceQr('')
    setNewServiceShareImage('')
    void toDataURL(trackingUrl, { width: 560, margin: 2, errorCorrectionLevel: 'H' })
      .then((image) => {
        if (!active) return
        setNewServiceQr(image)
        const qr = new Image()
        qr.onload = async () => {
          if (!active) return
          const canvas = document.createElement('canvas')
          canvas.width = 640
          canvas.height = 740
          const context = canvas.getContext('2d')
          if (!context) return
          context.fillStyle = '#ffffff'
          context.fillRect(0, 0, canvas.width, canvas.height)
          context.drawImage(qr, 40, 20, 560, 560)
          context.fillStyle = '#252638'
          context.textAlign = 'center'
          context.font = 'bold 44px Arial'
          context.fillText(newServiceTicket.ticket_no, 320, 650)
          context.fillStyle = '#74758a'
          context.font = 'bold 22px Arial'
          context.fillText('NOMOR TIKET / NOMOR ANTREAN', 320, 700)
          try { setNewServiceShareImage(canvasToJpegUnderLimit(canvas)) }
          catch { setNotice('QR tiket dibuat, tetapi gambar gagal dikompres hingga maksimal 1 MB.') }
        }
        qr.src = image
      })
      .catch(() => { if (active) setNotice('Tiket tersimpan, tetapi barcode gagal dibuat. Coba buka ulang tiket dari menu Service.') })
    return () => { active = false }
  }, [newServiceTicket])

  function openWhatsAppWeb(whatsappUrl: string, preparedWindow?: Window | null) {
    const appWindow = window as WindowWithRapWhatsApp
    let whatsappWindow = preparedWindow || window.open(whatsappUrl, 'rap-computer-whatsapp')
    if (preparedWindow) {
      try { preparedWindow.location.href = whatsappUrl } catch { /* Reuse the window when browser isolation blocks direct navigation. */ }
    }
    if (!whatsappWindow && appWindow.rapComputerWhatsApp) {
      whatsappWindow = appWindow.rapComputerWhatsApp
      try { whatsappWindow.location.href = whatsappUrl } catch { /* The browser can isolate WhatsApp from the opener. */ }
    }
    if (whatsappWindow) {
      appWindow.rapComputerWhatsApp = whatsappWindow
      try { whatsappWindow.focus() } catch { /* WhatsApp may isolate its window from the opener. */ }
      return true
    }
    setNotice('WhatsApp Web tidak dapat dibuka. Izinkan pop-up untuk RAP Komputer lalu coba lagi.')
    return false
  }

  async function shareServiceTicketImage() {
    if (!newServiceTicket || !newServiceShareImage) return
    const trackingUrl = `${window.location.origin}/tracking`
    const message = `Halo ${newServiceTicket.customer_name}, berikut QR untuk memantau service ${newServiceTicket.device}. Nomor tiket: ${newServiceTicket.ticket_no}. Scan QR pada gambar untuk melihat status dan antrean. Terima kasih, RAP Komputer.\n${trackingUrl}`
    const imageBlob = await fetch(newServiceShareImage).then((response) => response.blob())
    const imageFile = new File([imageBlob], `${newServiceTicket.ticket_no}.jpg`, { type: 'image/jpeg' })
    const shareResult = await shareAttachment(imageFile, message)
    if (shareResult === 'shared') {
      setNotice('Gambar tiket dan teks sudah dibuka pada menu berbagi. Pilih WhatsApp, lalu pilih pelanggan tujuan.')
      return
    }
    if (shareResult === 'cancelled') return
    const download = document.createElement('a')
    download.href = newServiceShareImage
    download.download = `${newServiceTicket.ticket_no}.jpg`
    download.click()
    const digits = (newServiceTicket.customer_phone || '').replace(/\D/g, '')
    const phone = digits.startsWith('0') ? `62${digits.slice(1)}` : digits.startsWith('8') ? `62${digits}` : digits
    const whatsappUrl = `https://web.whatsapp.com/send?${phone ? `phone=${encodeURIComponent(phone)}&` : ''}text=${encodeURIComponent(message)}`
    if (openWhatsAppWeb(whatsappUrl)) setNotice(`Browser ini belum mendukung lampiran langsung. WhatsApp Web dibuka${phone ? ` ke ${newServiceTicket.customer_phone}` : ''}; JPG ${newServiceTicket.ticket_no} diunduh untuk dilampirkan.`)
  }

  async function loadWorkspaceData() {
    if (!supabase) return
    const [ticketResult, salesResult, saleItemResult, serviceCustomers, saleCustomers] = await Promise.all([
      supabase.from('service_tickets').select('id,ticket_no,customer_name,customer_phone,device,issue,status,estimated_cost,created_at,tracking_token,invoice_printed_at').order('created_at', { ascending: false }),
      supabase.from('sales').select('id,invoice_no,customer_name,customer_phone,total,discount,amount_paid,change_due,payment_method,status,created_at,service_ticket_id,receipt_printed_at,invoice_saved_at').order('created_at', { ascending: false }),
      supabase.from('sale_items').select('id,sale_id,product_id,product_name,specification,quantity,unit_price,line_total').order('id'),
      supabase.from('service_tickets').select('customer_name,customer_phone').order('created_at', { ascending: false }),
      supabase.from('sales').select('customer_name,customer_phone').order('created_at', { ascending: false }),
    ])
    if (ticketResult.error) setNotice(`Data service gagal dimuat: ${ticketResult.error.message}`)
    else setTickets((ticketResult.data || []).map((item) => ({ ...item, estimated_cost: Number(item.estimated_cost) })))
    if (salesResult.error) setNotice(`Data laporan gagal dimuat: ${salesResult.error.message}`)
    else {
      const servicePhones = new Map((ticketResult.data || []).map((ticket) => [ticket.id, ticket.customer_phone || '']))
      setSales((salesResult.data || []).map((item) => ({ ...item, total: Number(item.total), discount: Number(item.discount || 0), amount_paid: item.amount_paid == null ? null : Number(item.amount_paid), change_due: item.change_due == null ? null : Number(item.change_due), customer_phone: item.customer_phone || servicePhones.get(item.service_ticket_id || '') || null })))
    }
    if (saleItemResult.error) setNotice(`Rincian invoice gagal dimuat: ${saleItemResult.error.message}`)
    else {
      const grouped: Record<string, SaleItem[]> = {}
      for (const item of saleItemResult.data || []) (grouped[item.sale_id] ||= []).push({ ...item, quantity: Number(item.quantity), unit_price: Number(item.unit_price), line_total: Number(item.line_total) })
      setSaleItems(grouped)
    }
    const serviceCustomerNames = new Set((ticketResult.data || []).map((item) => normalizeCustomerName(item.customer_name)))
    const combined = [
      ...(serviceCustomers.data || []).filter((item) => item.customer_name && normalizeCustomerName(item.customer_name) !== 'pelanggan umum').map((item) => ({ name: item.customer_name, phone: item.customer_phone || '', source: 'Service' })),
      ...(saleCustomers.data || []).filter((item) => item.customer_name && normalizeCustomerName(item.customer_name) !== 'pelanggan umum' && !serviceCustomerNames.has(normalizeCustomerName(item.customer_name))).map((item) => ({ name: item.customer_name as string, phone: item.customer_phone || '', source: 'Transaksi' })),
    ]
    const unique = new Map<string, { name: string; phone: string; source: string }>()
    combined.forEach((item) => { const key = `${item.name.toLowerCase()}|${item.phone}`; if (!unique.has(key)) unique.set(key, item) })
    setCustomers([...unique.values()])
    const [movementResult, returnResult] = await Promise.all([
      supabase.from('stock_movements').select('id,product_name,quantity_change,reason,reference,actor_name,created_at').order('created_at', { ascending: false }).limit(100),
      supabase.from('sale_returns').select('sale_item_id,quantity'),
    ])
    if (!movementResult.error) setStockMovements(movementResult.data || [])
    if (!returnResult.error) setReturnedQuantities((returnResult.data || []).reduce((result: Record<string, number>, row: ReturnRecord) => { if (row.sale_item_id) result[row.sale_item_id] = (result[row.sale_item_id] || 0) + Number(row.quantity); return result }, {}))
  }

  async function loadProducts() {
    if (!supabase) return
    const { data, error } = await supabase.from('products').select('id,name,specification,category,sku,price,stock,image_url').order('name')
    if (error) { setNotice(`Produk gagal dimuat: ${error.message}`); return }
    setProducts((data || []).map((item, index) => ({ ...item, price: Number(item.price), stock: Number(item.stock), icon: startingProducts[index % startingProducts.length]?.icon || '📦', color: startingProducts[index % startingProducts.length]?.color || 'lavender' })))
  }

  if (isSupabaseConfigured && (!sessionReady || !signedIn)) return <main className="auth-screen"><div className="auth-loading">Memeriksa sesi masuk…</div></main>

  const addToCart = (product: Product) => setCart((lines) => {
    const existing = lines.find((line) => line.id === product.id)
    if (existing) return lines.map((line) => line.id === product.id ? { ...line, quantity: Math.min(product.stock, line.quantity + 1) } : line)
    return [...lines, { ...product, quantity: 1 }]
  })
  function handleCameraScan(rawValue: string) {
    setNotice('')
    setScanMode(null)
    let payload: { merchant?: unknown; invoice?: unknown; total?: unknown; date?: unknown }
    try {
      payload = JSON.parse(rawValue)
    } catch {
      setInvoiceVerification({ valid: false, invoice: 'QR tidak valid', details: 'QR ini bukan kode verifikasi invoice RAP Computer.' })
      return
    }
    const invoiceNo = typeof payload.invoice === 'string' ? payload.invoice : ''
    const sale = sales.find((item) => item.invoice_no === invoiceNo)
    if (payload.merchant !== 'RAP Computer' || !invoiceNo || !sale) {
      setInvoiceVerification({ valid: false, invoice: invoiceNo || 'Tidak dikenal', details: 'Nomor invoice tidak ditemukan pada data transaksi RAP Computer.' })
      return
    }
    const totalMatches = Number(payload.total) === Number(sale.total)
    const returned = isReturnedStatus(sale.status)
    const qrDate = typeof payload.date === 'string' ? new Date(payload.date).getTime() : Number.NaN
    const saleDate = new Date(sale.created_at).getTime()
    const dateMatches = Number.isFinite(qrDate) && qrDate === saleDate
    const valid = !returned && totalMatches && dateMatches
    setInvoiceVerification({
      valid,
      invoice: invoiceNo,
      customer: sale.customer_name || 'Pelanggan umum',
      date: sale.created_at,
      payment: sale.payment_method,
      total: sale.total,
      details: returned ? 'Invoice ini tidak valid karena barang pada transaksi telah diretur.' : valid ? 'Nomor invoice, tanggal, dan total sesuai dengan data transaksi RAP Computer.' : 'Data QR berbeda dari invoice tersimpan. Periksa kembali nomor, tanggal, dan total transaksi.',
    })
  }
  const adjust = (id: string, change: number) => setCart((lines) => lines.map((line) => line.id === id ? { ...line, quantity: line.quantity + change } : line).filter((line) => line.quantity > 0))

  async function completeSale() {
    if (!cart.length) return
    const invoiceCustomer = customerOption === 'general' ? walkInName.trim() || 'Pelanggan umum' : customer
    const invoiceCustomerPhone = customerPhone.trim()
    const existingInvoice = selectedServiceTicketId ? sales.find((sale) => sale.service_ticket_id === selectedServiceTicketId) : undefined
    if (existingInvoice) {
      void sendInvoiceWhatsApp(existingInvoice)
      setCart([])
      setSelectedServiceTicketId(null)
      setCustomer('Pelanggan umum')
      setCustomerOption('general')
      setCustomerPhone('')
      setWalkInName('')
      return
    }
    const amountPaid = payment === 'Tunai' ? Number(cashReceived) : payableTotal
    const changeDue = payment === 'Tunai' ? Math.max(0, amountPaid - payableTotal) : 0
    if (payment === 'Tunai' && (!Number.isFinite(amountPaid) || amountPaid < payableTotal)) {
      setNotice('Uang diterima harus sama dengan atau lebih besar dari total pembayaran.')
      return
    }
    const invoice = `${supabase ? 'INV' : 'DEMO'}-${new Date().toISOString().slice(2, 10).replaceAll('-', '')}-${Math.floor(1000 + Math.random() * 9000)}`
    let completedSaleId: string | undefined
    let pendingWhatsAppWindow: Window | null = null
    if (invoiceCustomerPhone) {
      pendingWhatsAppWindow = window.open('', 'rap-computer-whatsapp')
      if (pendingWhatsAppWindow) (window as WindowWithRapWhatsApp).rapComputerWhatsApp = pendingWhatsAppWindow
    }
    if (supabase) {
      const client = supabase
      const savedAt = new Date().toISOString()
      const { data: saleId, error } = await client.rpc('create_sale_with_stock', {
        p_sale: { invoice_no: invoice, customer_name: invoiceCustomer, customer_phone: invoiceCustomerPhone || null, subtotal, discount: appliedDiscount, total: payableTotal, amount_paid: amountPaid, change_due: changeDue, payment_method: payment, service_ticket_id: selectedServiceTicketId, invoice_saved_at: savedAt },
        p_items: cart.map((line) => ({ product_id: line.id.startsWith('service:') ? null : line.id, product_name: line.name, specification: line.specification?.trim() || '', quantity: line.quantity, unit_price: line.price, line_total: line.price * line.quantity })),
      })
      if (error || !saleId) { pendingWhatsAppWindow?.close(); setNotice(`Transaksi gagal: ${error?.message || 'Respons server tidak valid.'}`); return }
      completedSaleId = saleId as string
      const { data: insertedItems, error: itemError } = await client.from('sale_items').select('id,sale_id,product_id,product_name,specification,quantity,unit_price,line_total').eq('sale_id', saleId)
      if (itemError) { pendingWhatsAppWindow?.close(); setNotice(`Transaksi tersimpan, tetapi rincian gagal dimuat: ${itemError.message}`); return }
      setSales((items) => [{ id: saleId as string, invoice_no: invoice, customer_name: invoiceCustomer, customer_phone: invoiceCustomerPhone || null, total: payableTotal, discount: appliedDiscount, amount_paid: amountPaid, change_due: changeDue, payment_method: payment, status: 'paid', created_at: savedAt, service_ticket_id: selectedServiceTicketId, receipt_printed_at: null, invoice_saved_at: savedAt }, ...items])
      setSaleItems((items) => ({ ...items, [saleId as string]: (insertedItems || []).map((item) => ({ ...item, quantity: Number(item.quantity), unit_price: Number(item.unit_price), line_total: Number(item.line_total) })) }))
        if (invoiceCustomer !== 'Pelanggan umum') setCustomers((items) => items.some((item) => item.name === invoiceCustomer) ? items : [{ name: invoiceCustomer, phone: invoiceCustomerPhone, source: 'Transaksi' }, ...items])
        setProducts((items) => items.map((item) => { const line = cart.find((entry) => entry.id === item.id); return line ? { ...item, stock: Math.max(0, item.stock - line.quantity) } : item }))
    } else {
      const id = crypto.randomUUID()
      completedSaleId = id
      const savedAt = new Date().toISOString()
      setSales((items) => [{ id, invoice_no: invoice, customer_name: invoiceCustomer, customer_phone: invoiceCustomerPhone || null, total: payableTotal, amount_paid: amountPaid, change_due: changeDue, payment_method: payment, status: 'paid', created_at: savedAt, service_ticket_id: selectedServiceTicketId, invoice_saved_at: savedAt }, ...items])
      setSaleItems((items) => ({ ...items, [id]: cart.map((line, index) => ({ id: `${id}-${index}`, sale_id: id, product_id: line.id.startsWith('service:') ? null : line.id, product_name: line.name, specification: line.specification?.trim() || '', quantity: line.quantity, unit_price: line.price, line_total: line.price * line.quantity })) }))
      setProducts((items) => items.map((item) => { const line = cart.find((entry) => entry.id === item.id); return line ? { ...item, stock: Math.max(0, item.stock - line.quantity) } : item }))
      if (invoiceCustomer !== 'Pelanggan umum') setCustomers((items) => items.some((item) => item.name === invoiceCustomer) ? items : [{ name: invoiceCustomer, phone: invoiceCustomerPhone, source: 'Transaksi' }, ...items])
    }
    if (supabase) void Promise.all([loadWorkspaceData(), loadProducts()])
    const savedAt = new Date().toISOString()
    const savedSale: SaleRecord = { id: completedSaleId || crypto.randomUUID(), invoice_no: invoice, customer_name: invoiceCustomer, customer_phone: invoiceCustomerPhone || null, total: payableTotal, discount: appliedDiscount, amount_paid: amountPaid, change_due: changeDue, payment_method: payment, status: 'paid', created_at: savedAt, service_ticket_id: selectedServiceTicketId, invoice_saved_at: savedAt }
    const invoiceReceipt: Receipt = { invoice, date: savedAt, customer: invoiceCustomer, customerPhone: invoiceCustomerPhone, payment, items: cart.map((line) => ({ id: line.id, name: line.name, specification: line.specification || '', quantity: line.quantity, price: line.price })), total: payableTotal, discount: appliedDiscount, amountPaid, changeDue, serviceTicketId: selectedServiceTicketId, saleId: completedSaleId, status: 'paid' }
    if (invoiceCustomerPhone) {
      setNotice('Invoice tersimpan. WhatsApp diarahkan ke pelanggan dan PDF invoice disiapkan untuk dilampirkan.')
      void sendInvoiceWhatsApp(savedSale, invoiceReceipt, pendingWhatsAppWindow)
    } else {
      setReceipt(invoiceReceipt)
      setNotice('Invoice tersimpan, tetapi nomor WhatsApp pelanggan belum diisi. Isi nomor agar invoice dapat dikirim.')
    }
    setCart([])
    setSelectedServiceTicketId(null)
    setCustomer('Pelanggan umum')
    setCustomerOption('general')
    setCustomerPhone('')
    setWalkInName('')
    setDiscount(0)
    setCashReceived('')
    setCashReceived('')
  }

  async function createServiceTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const ticketNo = `SRV-${new Date().toISOString().slice(2, 10).replaceAll('-', '')}-${Math.floor(100 + Math.random() * 900)}`
    let createdTicket: ServiceTicket
    if (supabase) {
      const { data, error } = await supabase.from('service_tickets').insert({ ticket_no: ticketNo, customer_name: serviceForm.customer, customer_phone: serviceForm.phone, device: serviceForm.device, issue: serviceForm.issue, estimated_cost: Number(serviceForm.cost) || 0 }).select('id,ticket_no,customer_name,customer_phone,device,issue,status,estimated_cost,created_at,tracking_token').single()
      if (error) { setNotice(`Tiket gagal disimpan: ${error.message}`); return }
      if (!data) { setNotice('Tiket tersimpan tetapi detailnya tidak dapat dibaca.'); return }
      createdTicket = { ...data, estimated_cost: Number(data.estimated_cost) }
      setTickets((items) => [createdTicket, ...items])
    } else {
      createdTicket = { id: crypto.randomUUID(), ticket_no: ticketNo, tracking_token: crypto.randomUUID().replaceAll('-', ''), customer_name: serviceForm.customer, customer_phone: serviceForm.phone || null, device: serviceForm.device, issue: serviceForm.issue || null, status: 'Menunggu', estimated_cost: Number(serviceForm.cost) || 0, created_at: new Date().toISOString() }
      setTickets((items) => [createdTicket, ...items])
    }
    setCustomers((items) => items.some((item) => item.name.toLowerCase() === serviceForm.customer.trim().toLowerCase() && item.phone === serviceForm.phone) ? items : [{ name: serviceForm.customer.trim(), phone: serviceForm.phone, source: 'Service' }, ...items])
    setServiceOpen(false)
    setActiveNav('Service')
    setServiceForm({ customer: '', phone: '', device: '', issue: '', cost: '' })
    setNewServiceQr('')
    setNewServiceTicket(createdTicket)
    setNotice(isSupabaseConfigured ? `Tiket ${ticketNo} berhasil dibuat.` : `Tiket demo ${ticketNo} berhasil dibuat.`)
  }

  async function changeTicketStatus(ticket: ServiceTicket, status: string) {
    if (supabase) {
      const { error } = await supabase.from('service_tickets').update({ status, updated_at: new Date().toISOString() }).eq('id', ticket.id)
      if (error) { setNotice(`Status tiket gagal diperbarui: ${error.message}`); return }
    }
    setTickets((items) => items.map((item) => item.id === ticket.id ? { ...item, status } : item))
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    let imageUrl = productForm.image_url || null
    if (productImageFile) {
      if (!productImageFile.type.startsWith('image/') || productImageFile.size > 5 * 1024 * 1024) { setNotice('Pilih foto produk berformat gambar dengan ukuran maksimal 5 MB.'); return }
      if (supabase) {
        const { data: authData } = await supabase.auth.getUser()
        if (!authData.user) { setNotice('Sesi pengguna tidak ditemukan. Silakan masuk kembali.'); return }
        const safeName = productImageFile.name.replace(/[^a-zA-Z0-9._-]/g, '-')
        const imagePath = `products/${authData.user.id}/${crypto.randomUUID()}-${safeName}`
        const { error: uploadError } = await supabase.storage.from('product-images').upload(imagePath, productImageFile, { contentType: productImageFile.type })
        if (uploadError) { setNotice(`Foto produk gagal diunggah: ${uploadError.message}`); return }
        imageUrl = supabase.storage.from('product-images').getPublicUrl(imagePath).data.publicUrl
      } else imageUrl = productImagePreview
    }
    const productSku = productForm.id ? productForm.sku.trim() : nextProductSku(productForm.category, products)
    const values = { name: productForm.name.trim(), specification: productForm.specification.trim(), category: productForm.category, sku: productSku || null, price: Number(productForm.price) || 0, stock: productForm.id ? products.find((item) => item.id === productForm.id)?.stock ?? 0 : Number(productForm.stock) || 0, image_url: imageUrl }
    if (supabase) {
      const query = productForm.id
        ? supabase.from('products').update(values).eq('id', productForm.id).select('id,name,specification,category,sku,price,stock,image_url').single()
        : supabase.from('products').insert(values).select('id,name,specification,category,sku,price,stock,image_url').single()
      const { data, error } = await query
      if (error) { setNotice(`Produk gagal disimpan: ${error.message}`); return }
      if (data) setProducts((items) => {
        const found = items.find((item) => item.id === data.id)
        const product = { ...data, sku: data.sku || '', price: Number(data.price), stock: Number(data.stock), icon: found?.icon || '📦', color: found?.color || 'lavender' }
        return found ? items.map((item) => item.id === data.id ? product : item) : [...items, product]
      })
    } else {
      const item: Product = { id: productForm.id || crypto.randomUUID(), ...values, sku: values.sku || '', icon: '📦', color: 'lavender' }
      setProducts((items) => productForm.id ? items.map((p) => p.id === item.id ? item : p) : [...items, item])
    }
    setProductOpen(false)
    setProductForm({ id: '', name: '', specification: '', category: 'Aksesoris', sku: '', price: '', stock: '', image_url: '' })
    setProductImageFile(null)
    setProductImagePreview('')
    setNotice('Produk berhasil disimpan.')
  }

  async function deleteProduct(product: Product) {
    if (!window.confirm(`Hapus produk "${product.name}"?`)) return
    if (supabase) {
      const { error } = await supabase.from('products').delete().eq('id', product.id)
      if (error) { setNotice(`Produk gagal dihapus: ${error.message}`); return }
    }
    setProducts((items) => items.filter((item) => item.id !== product.id))
    setNotice('Produk berhasil dihapus.')
  }

  async function adjustStock(product: Product, delta: number) {
    const stock = Math.max(0, product.stock + delta)
    if (supabase) {
      const { data, error } = await supabase.rpc('adjust_product_stock', { p_product_id: product.id, p_delta: delta, p_reason: 'Penyesuaian manual', p_reference: null })
      if (error) { setNotice(`Stok gagal diperbarui: ${error.message}`); return }
      setProducts((items) => items.map((item) => item.id === product.id ? { ...item, stock: Number(data) } : item))
      await loadWorkspaceData()
      return
    }
    setProducts((items) => items.map((item) => item.id === product.id ? { ...item, stock } : item))
    const movement = { product_id: product.id, product_name: product.name, quantity_change: stock - product.stock, reason: 'Penyesuaian manual', reference: null }
    setStockMovements((items) => [{ ...movement, id: crypto.randomUUID(), created_at: new Date().toISOString() }, ...items])
  }

  async function logoutStaff() {
    if (!supabase) return
    await supabase.rpc('clear_staff_presence', { p_presence_id: null })
    await supabase.auth.signOut()
    void navigate({ to: '/login' })
  }

  async function savePublicStoreSettings() {
    const values = { storeName: storeName.trim() || 'RAP Komputer', storeBranch: storeBranch.trim() || 'Makassar', whatsappNumber: whatsappNumber.trim() }
    localStorage.setItem('rap-store-settings', JSON.stringify(values))
    if (supabase) {
      const { data: authData } = await supabase.auth.getUser()
      const { error } = await supabase.from('store_settings').upsert({
        id: true,
        store_name: values.storeName,
        service_center: values.storeBranch,
        whatsapp_number: values.whatsappNumber,
        updated_at: new Date().toISOString(),
        updated_by: authData.user?.id || null,
      }, { onConflict: 'id' })
      if (error) {
        setNotice(`Pengaturan hanya tersimpan di perangkat ini. Simpan di database gagal: ${error.message}`)
        return
      }
    }
    setStoreName(values.storeName)
    setStoreBranch(values.storeBranch)
    setNotice('Pengaturan service center, status admin, dan kontak WhatsApp berhasil disimpan.')
  }

  function exportBackup() {
    const backup = { exportedAt: new Date().toISOString(), products, sales, saleItems, tickets, customers, stockMovements }
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a'); link.href = url; link.download = `rap-komputer-backup-${toLocalDateInputValue(new Date())}.json`; link.click(); URL.revokeObjectURL(url)
    setNotice('Cadangan data berhasil diunduh.')
  }

  function exportCsv() {
    const rows = [['Invoice', 'Pelanggan', 'Telepon', 'Pembayaran', 'Status', 'Total', 'Tanggal'], ...reportSales.map((sale) => [sale.invoice_no, sale.customer_name || 'Pelanggan umum', sale.customer_phone || '', sale.payment_method, sale.status, String(sale.total), sale.created_at])]
    const csv = rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a'); link.href = url; link.download = `laporan-${reportStartDate}-${reportEndDate}.csv`; link.click(); URL.revokeObjectURL(url)
  }

  async function processReturn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!returnDraft) return
    const { item, saleId } = returnDraft
    const alreadyReturned = returnedQuantities[item.id] || 0
    const qty = Math.min(item.quantity - alreadyReturned, Math.max(1, returnQuantity))
    if (qty < 1) { setNotice('Semua jumlah barang ini sudah diretur.'); setReturnDraft(null); return }
    const product = products.find((entry) => entry.id === item.product_id)
    let refund = qty * item.unit_price
    let updatedTotal: number | undefined
    let updatedStatus: string | undefined
    if (supabase) {
      const { data, error } = await supabase.rpc('process_sale_return', { p_sale_item_id: item.id, p_quantity: qty, p_reason: returnReason })
      if (error) { setNotice(`Retur gagal disimpan: ${error.message}`); return }
      refund = Number(data?.refund_amount ?? refund)
      updatedTotal = Number(data?.total)
      updatedStatus = data?.status
    }
    if (product) setProducts((items) => items.map((entry) => entry.id === product.id ? { ...entry, stock: entry.stock + qty } : entry))
    setReturnedQuantities((items) => ({ ...items, [item.id]: alreadyReturned + qty }))
    setSales((items) => items.map((sale) => sale.id === saleId ? { ...sale, total: updatedTotal ?? Math.max(0, sale.total - refund), status: updatedStatus ?? 'partially_returned' } : sale))
    if (supabase) void Promise.all([loadWorkspaceData(), loadProducts()])
    setReturnDraft(null); setReturnReason(''); setReturnQuantity(1)
    setNotice(`Retur ${qty} ${item.product_name} dicatat. Pengembalian dana: ${rupiah(refund)}.`)
  }

  function getExistingInvoiceReceipt(sale: SaleRecord): Receipt {
    return { invoice: sale.invoice_no, date: sale.created_at, customer: sale.customer_name || 'Pelanggan umum', customerPhone: sale.customer_phone || '', payment: sale.payment_method, items: (saleItems[sale.id] || []).map((item) => ({ id: item.id, name: item.product_name, specification: item.specification || (item.product_id ? products.find((product) => product.id === item.product_id)?.specification : '') || '', quantity: item.quantity, price: item.unit_price })), total: sale.total, discount: sale.discount || 0, amountPaid: sale.amount_paid ?? sale.total, changeDue: sale.change_due ?? 0, serviceTicketId: sale.service_ticket_id, saleId: sale.id, status: sale.status, printedAt: new Date().toISOString(), printCount: Number(window.localStorage.getItem(invoicePrintCountKey(sale.invoice_no)) || 0) }
  }

  function printExistingInvoice(sale: SaleRecord) {
    setReceipt(getExistingInvoiceReceipt(sale))
  }

  async function sendInvoiceWhatsApp(sale: SaleRecord, receiptOverride?: Receipt, preparedWindow?: Window | null) {
    const phone = (sale.customer_phone || '').replace(/\D/g, '')
    if (!phone) {
      setNotice(`Nomor WhatsApp untuk invoice ${sale.invoice_no} belum tersedia.`)
      return
    }
    const whatsappPhone = phone.startsWith('0') ? `62${phone.slice(1)}` : phone.startsWith('8') ? `62${phone}` : phone
    const message = `Halo ${sale.customer_name || 'Pelanggan'}, berikut invoice RAP Computer Anda.\nNo. Invoice: ${sale.invoice_no}\nTotal: ${rupiah(sale.total)}\nTerima kasih telah berbelanja.`
    const whatsappUrl = `https://web.whatsapp.com/send?phone=${whatsappPhone}&text=${encodeURIComponent(message)}`
    const invoiceReceipt = receiptOverride || getExistingInvoiceReceipt(sale)
    setReceipt(invoiceReceipt)
    try {
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
      const sourcePage = document.querySelector<HTMLElement>('.invoice-screen-preview .invoice-a5')
      if (!sourcePage) throw new Error('Tampilan invoice tidak tersedia.')
      for (let attempt = 0; attempt < 20 && !sourcePage.querySelector('.invoice-verification-qr img'); attempt += 1) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
      }
      const rows = Array.from(sourcePage.querySelectorAll<HTMLTableRowElement>('.invoice-document > tbody > tr'))
      const staging = document.createElement('div')
      staging.style.cssText = 'position:fixed;left:-10000px;top:0;width:210mm;background:#fff;z-index:-1;'
      document.body.appendChild(staging)
      const pageCanvases: HTMLCanvasElement[] = []
      try {
        const rowsPerPage = 5
        for (let start = 0; start < Math.max(1, rows.length); start += rowsPerPage) {
          const page = sourcePage.cloneNode(true) as HTMLElement
          page.classList.add('invoice-pdf-render')
          const body = page.querySelector<HTMLTableSectionElement>('.invoice-document > tbody')
          if (body) body.replaceChildren(...rows.slice(start, start + rowsPerPage).map((row) => row.cloneNode(true)))
          staging.replaceChildren(page)
          await Promise.all(Array.from(page.querySelectorAll<HTMLImageElement>('img')).map((image) => image.decode().catch(() => undefined)))
          const canvas = await html2canvas(page, { scale: 3, backgroundColor: '#ffffff', useCORS: true, width: 794, height: 559, windowWidth: 1200 })
          pageCanvases.push(canvas)
        }
      } finally {
        staging.remove()
      }
      let pdfBlob: Blob | null = null
      let highestQualityPdf: Blob | null = null
      const compressionLevels = [
        { scale: 1, quality: 0.98 }, { scale: 1, quality: 0.96 }, { scale: 1, quality: 0.94 },
        { scale: 0.96, quality: 0.94 }, { scale: 0.92, quality: 0.92 },
      ]
      for (const level of compressionLevels) {
        const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a5', compress: true })
        pageCanvases.forEach((sourceCanvas, index) => {
          if (index > 0) pdf.addPage('a5', 'landscape')
          let imageCanvas = sourceCanvas
          if (level.scale < 1) {
            imageCanvas = document.createElement('canvas')
            imageCanvas.width = Math.max(1, Math.round(sourceCanvas.width * level.scale))
            imageCanvas.height = Math.max(1, Math.round(sourceCanvas.height * level.scale))
            imageCanvas.getContext('2d')?.drawImage(sourceCanvas, 0, 0, imageCanvas.width, imageCanvas.height)
          }
          pdf.addImage(imageCanvas.toDataURL('image/jpeg', level.quality), 'JPEG', 0, 0, 210, 148, undefined, 'FAST')
        })
        const candidate = pdf.output('blob')
        if (!highestQualityPdf) highestQualityPdf = candidate
        if (candidate.size <= WHATSAPP_ATTACHMENT_MAX_BYTES) { pdfBlob = candidate; break }
      }
      pdfBlob ||= highestQualityPdf
      if (!pdfBlob) throw new Error('PDF invoice tidak berhasil dibuat.')
      const pdfFile = new File([pdfBlob], `invoice-${sale.invoice_no}.pdf`, { type: 'application/pdf' })
      const shareResult = await shareAttachment(pdfFile, message)
      if (shareResult === 'shared') {
        preparedWindow?.close()
        setReceipt(null)
      setNotice(`Invoice ${sale.invoice_no} kualitas tinggi (${(pdfBlob.size / 1024).toFixed(0)} KB) sudah terlampir pada menu berbagi. Pilih WhatsApp, lalu pilih pelanggan tujuan.`)
        return
      }
      if (shareResult === 'cancelled') {
        preparedWindow?.close()
        setReceipt(null)
        setNotice('Berbagi invoice dibatalkan.')
        return
      }
      const pdfUrl = URL.createObjectURL(pdfBlob)
      const download = document.createElement('a')
      download.href = pdfUrl
      download.download = `invoice-${sale.invoice_no}.pdf`
      download.click()
      window.setTimeout(() => URL.revokeObjectURL(pdfUrl), 60_000)
      openWhatsAppWeb(whatsappUrl, preparedWindow)
      setReceipt(null)
      setNotice(`Browser ini belum mendukung lampiran langsung. WhatsApp diarahkan ke ${sale.customer_phone}; PDF kualitas tinggi ${sale.invoice_no} (${(pdfBlob.size / 1024).toFixed(0)} KB) diunduh untuk dilampirkan.`)
    } catch (error) {
      preparedWindow?.close()
      setReceipt(null)
      setNotice(`PDF invoice gagal dibuat: ${error instanceof Error ? error.message : 'terjadi kesalahan.'}`)
    }
  }

  function sendServiceUpdate(ticket: ServiceTicket) {
    const phone = (ticket.customer_phone || '').replace(/\D/g, '')
    if (!phone) { setNotice(`Nomor WhatsApp tiket ${ticket.ticket_no} belum tersedia.`); return }
    const trackingUrl = ticket.tracking_token ? `${window.location.origin}/tracking/${ticket.tracking_token}` : ''
    const message = `Halo ${ticket.customer_name}, status service ${ticket.ticket_no} (${ticket.device}) saat ini: ${ticket.status}.${trackingUrl ? ` Pantau progres: ${trackingUrl}` : ''}`
    const whatsappPhone = phone.startsWith('0') ? `62${phone.slice(1)}` : phone.startsWith('8') ? `62${phone}` : phone
    const whatsappUrl = `https://web.whatsapp.com/send?phone=${encodeURIComponent(whatsappPhone)}&text=${encodeURIComponent(message)}`
    openWhatsAppWeb(whatsappUrl)
  }

  function exportReportPdf() {
    const printWindow = window.open('', '_blank')
    if (!printWindow) {
      setNotice('Jendela cetak diblokir. Izinkan pop-up untuk mencetak laporan PDF.')
      return
    }
    const htmlEntities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
    const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => htmlEntities[char])
    const rows = reportSales.map((sale) => `<tr><td>${escapeHtml(sale.invoice_no)}</td><td>${escapeHtml(sale.customer_name || 'Pelanggan umum')}</td><td>${escapeHtml(sale.payment_method)}</td><td>${escapeHtml(sale.status)}</td><td class="number">${rupiah(sale.total)}</td><td>${escapeHtml(new Date(sale.created_at).toLocaleString('id-ID'))}</td></tr>`).join('')
    const total = rupiah(reportSales.reduce((sum, sale) => sum + sale.total, 0))
    printWindow.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Laporan Penjualan ${reportStartDate} - ${reportEndDate}</title><style>body{font:12px Arial,sans-serif;color:#222;padding:24px}h1{font-size:20px;margin:0 0 6px}p{margin:0 0 20px;color:#555}table{width:100%;border-collapse:collapse}th,td{border:1px solid #bbb;padding:8px;text-align:left}th{background:#eaf3f8}.number{text-align:right;white-space:nowrap}.total{margin-top:16px;text-align:right;font-weight:bold}@page{size:landscape;margin:12mm}</style></head><body><h1>RAP Computer · Laporan Penjualan</h1><p>Periode ${escapeHtml(reportRangeLabel)} · ${reportSales.length} transaksi</p><table><thead><tr><th>Invoice</th><th>Pelanggan</th><th>Pembayaran</th><th>Status</th><th>Total</th><th>Tanggal</th></tr></thead><tbody>${rows || '<tr><td colspan="6">Tidak ada transaksi pada periode ini.</td></tr>'}</tbody></table><div class="total">Total penjualan: ${total}</div><script>window.onload=()=>window.print()<\/script></body></html>`)
    printWindow.document.close()
  }

  function exportReportExcel() {
    const xmlEntities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }
    const xml = (value: string) => value.replace(/[&<>"']/g, (char) => xmlEntities[char])
    const columns = ['A', 'B', 'C', 'D', 'E', 'F', 'G']
    const sheetRows: (string | number)[][] = [
      ['Invoice', 'Pelanggan', 'Telepon', 'Pembayaran', 'Status', 'Total', 'Tanggal'],
      ...reportSales.map((sale) => [sale.invoice_no, sale.customer_name || 'Pelanggan umum', sale.customer_phone || '', sale.payment_method, sale.status, sale.total, new Date(sale.created_at).toLocaleString('id-ID')]),
      ['', '', '', '', 'Total penjualan', reportSales.reduce((sum, sale) => sum + sale.total, 0), ''],
    ]
    const sheetXmlRows = sheetRows.map((row, rowIndex) => {
      const rowNumber = rowIndex + 1
      const cells = row.map((value, columnIndex) => {
        const reference = `${columns[columnIndex]}${rowNumber}`
        const style = rowIndex === 0 ? ' s="1"' : columnIndex === 5 && rowIndex > 0 ? ' s="2"' : ''
        if (typeof value === 'number') return `<c r="${reference}"${style}><v>${value}</v></c>`
        return `<c r="${reference}" t="inlineStr"${style}><is><t>${xml(value)}</t></is></c>`
      }).join('')
      return `<row r="${rowNumber}">${cells}</row>`
    }).join('')
    const files = [
      { name: '[Content_Types].xml', content: '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
      { name: '_rels/.rels', content: '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: 'xl/workbook.xml', content: '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Laporan Penjualan" sheetId="1" r:id="rId1"/></sheets></workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', content: '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { name: 'xl/styles.xml', content: '<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;Rp&quot; #,##0"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF287EA5"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>' },
      { name: 'xl/worksheets/sheet1.xml', content: `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetXmlRows}</sheetData><autoFilter ref="A1:G${Math.max(1, reportSales.length + 1)}"/></worksheet>` },
    ]
    const encoder = new TextEncoder()
    const crc32 = (bytes: Uint8Array) => {
      let crc = 0xffffffff
      for (const byte of bytes) {
        crc ^= byte
        for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
      }
      return (crc ^ 0xffffffff) >>> 0
    }
    const zip = (entries: typeof files) => {
      const localParts: Uint8Array[] = []
      const centralParts: Uint8Array[] = []
      let offset = 0
      const header = (length: number, signature: number) => {
        const bytes = new Uint8Array(length)
        new DataView(bytes.buffer).setUint32(0, signature, true)
        return bytes
      }
      for (const entry of entries) {
        const name = encoder.encode(entry.name)
        const data = encoder.encode(entry.content)
        const checksum = crc32(data)
        const local = header(30, 0x04034b50)
        const localView = new DataView(local.buffer)
        localView.setUint16(4, 20, true); localView.setUint16(6, 0x0800, true); localView.setUint16(8, 0, true)
        localView.setUint32(14, checksum, true); localView.setUint32(18, data.length, true); localView.setUint32(22, data.length, true); localView.setUint16(26, name.length, true)
        localParts.push(local, name, data)
        const central = header(46, 0x02014b50)
        const centralView = new DataView(central.buffer)
        centralView.setUint16(4, 20, true); centralView.setUint16(6, 20, true); centralView.setUint16(8, 0x0800, true); centralView.setUint16(10, 0, true)
        centralView.setUint32(16, checksum, true); centralView.setUint32(20, data.length, true); centralView.setUint32(24, data.length, true); centralView.setUint16(28, name.length, true); centralView.setUint32(42, offset, true)
        centralParts.push(central, name)
        offset += local.length + name.length + data.length
      }
      const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0)
      const end = header(22, 0x06054b50)
      const endView = new DataView(end.buffer)
      endView.setUint16(8, entries.length, true); endView.setUint16(10, entries.length, true); endView.setUint32(12, centralSize, true); endView.setUint32(16, offset, true)
      const all = [...localParts, ...centralParts, end]
      const result = new Uint8Array(all.reduce((sum, part) => sum + part.length, 0))
      let cursor = 0
      for (const part of all) { result.set(part, cursor); cursor += part.length }
      return result
    }
    const workbook = zip(files)
    const url = URL.createObjectURL(new Blob([workbook], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `laporan-penjualan-${reportStartDate}-${reportEndDate}.xlsx`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function printReceipt(receiptToPrint: Receipt | null = receipt) {
    if (!receiptToPrint) return
    const printedAt = new Date().toISOString()
    const printCount = Number(window.localStorage.getItem(invoicePrintCountKey(receiptToPrint.invoice)) || 0) + 1
    window.localStorage.setItem(invoicePrintCountKey(receiptToPrint.invoice), String(printCount))
    setReceipt({ ...receiptToPrint, printedAt, printCount })
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    const sourcePage = document.querySelector<HTMLElement>('.invoice-screen-preview .invoice-a5')
    const printPages = document.querySelector<HTMLElement>('.invoice-print-pages')
    if (sourcePage && printPages) {
      printPages.replaceChildren()
      const rows = Array.from(sourcePage.querySelectorAll<HTMLTableRowElement>('.invoice-document > tbody > tr'))
      const rowsPerPage = 5
      for (let index = 0; index < Math.max(1, rows.length); index += rowsPerPage) {
        const page = sourcePage.cloneNode(true) as HTMLElement
        page.classList.add('invoice-print-page')
        const body = page.querySelector<HTMLTableSectionElement>('.invoice-document > tbody')
        if (!body) continue
        const pageRows = rows.slice(index, index + rowsPerPage).map((row) => row.cloneNode(true))
        body.replaceChildren(...pageRows)
        printPages.appendChild(page)
      }
    }
    const previousDocumentTitle = document.title
    document.title = receiptToPrint.invoice
    try {
      window.print()
    } finally {
      document.title = previousDocumentTitle
      printPages?.replaceChildren()
    }
    let printError = ''
    const linkedTicket = receiptToPrint.serviceTicketId
      ? tickets.find((ticket) => ticket.id === receiptToPrint.serviceTicketId)
      : receiptToPrint.items.some((item) => item.name.startsWith('Service '))
        ? tickets.find((ticket) => ticket.status === 'Selesai' && !ticket.invoice_printed_at && ticket.customer_name.toLowerCase() === receiptToPrint.customer.toLowerCase() && (!receiptToPrint.customerPhone || ticket.customer_phone === receiptToPrint.customerPhone))
        : undefined
    const serviceTicketIdToPrint = receiptToPrint.serviceTicketId || linkedTicket?.id
    if (serviceTicketIdToPrint) {
      if (supabase) {
        const { error } = await supabase.from('service_tickets').update({ invoice_printed_at: printedAt }).eq('id', serviceTicketIdToPrint)
        if (error) printError = `Tiket belum berhasil ditandai: ${error.message}`
        else setTickets((items) => items.map((ticket) => ticket.id === serviceTicketIdToPrint ? { ...ticket, invoice_printed_at: printedAt } : ticket))
      } else {
        setTickets((items) => items.map((ticket) => ticket.id === serviceTicketIdToPrint ? { ...ticket, invoice_printed_at: printedAt } : ticket))
      }
      setSelectedServiceTicketId(null)
    }
    if (supabase && receiptToPrint.saleId) {
      const { error } = await supabase.from('sales').update({ receipt_printed_at: printedAt }).eq('id', receiptToPrint.saleId)
      if (error) printError = [printError, `Invoice belum berhasil ditandai: ${error.message}`].filter(Boolean).join(' ')
      else setSales((items) => items.map((sale) => sale.id === receiptToPrint.saleId ? { ...sale, receipt_printed_at: printedAt } : sale))
    } else if (receiptToPrint.saleId) {
      setSales((items) => items.map((sale) => sale.id === receiptToPrint.saleId ? { ...sale, receipt_printed_at: printedAt } : sale))
    }
    if (printError) setNotice(`Nota tercetak. ${printError}`)
  }

  async function saveInvoiceEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!invoiceEdit) return
    const total = invoiceEdit.items.length
      ? invoiceEdit.items.reduce((sum, item) => sum + Number(item.quantity) * Number(item.unit_price), 0)
      : invoiceEdit.sale.total
    if (supabase) {
      const { error: invoiceError } = await supabase.from('sales').update({ customer_name: invoiceEdit.sale.customer_name, customer_phone: invoiceEdit.sale.customer_phone, payment_method: invoiceEdit.sale.payment_method, subtotal: total, total }).eq('id', invoiceEdit.sale.id)
      if (invoiceError) { setNotice(`Invoice gagal diperbarui: ${invoiceError.message}`); return }
      for (const item of invoiceEdit.items) {
        const previous = saleItems[invoiceEdit.sale.id]?.find((old) => old.id === item.id)
        const lineTotal = Number(item.quantity) * Number(item.unit_price)
        const { error } = await supabase.from('sale_items').update({ quantity: item.quantity, unit_price: item.unit_price, line_total: lineTotal }).eq('id', item.id)
        if (error) { setNotice(`Rincian invoice gagal diperbarui: ${error.message}`); return }
        if (previous?.product_id && previous.quantity !== item.quantity) {
          const product = products.find((entry) => entry.id === previous.product_id)
          if (product) await adjustStock(product, previous.quantity - item.quantity)
        }
      }
    }
    setSales((items) => items.map((sale) => sale.id === invoiceEdit.sale.id ? { ...sale, customer_name: invoiceEdit.sale.customer_name, customer_phone: invoiceEdit.sale.customer_phone, payment_method: invoiceEdit.sale.payment_method, total } : sale))
    setSaleItems((items) => ({ ...items, [invoiceEdit.sale.id]: invoiceEdit.items.map((item) => ({ ...item, line_total: Number(item.quantity) * Number(item.unit_price) })) }))
    setInvoiceEdit(null)
    setNotice('Invoice berhasil diperbarui.')
  }

  async function deleteInvoice() {
    if (!invoiceToDelete || deleteInvoiceText.trim() !== invoiceToDelete.invoice_no) return
    setDeleteInvoiceLoading(true)
    if (supabase) {
      const { error } = await supabase.from('sales').delete().eq('id', invoiceToDelete.id)
      if (error) {
        setNotice(`Invoice gagal dihapus: ${error.message}`)
        setDeleteInvoiceLoading(false)
        return
      }
    }
    setSales((items) => items.filter((sale) => sale.id !== invoiceToDelete.id))
    setSaleItems((items) => { const next = { ...items }; delete next[invoiceToDelete.id]; return next })
    setInvoiceToDelete(null)
    setDeleteInvoiceText('')
    setDeleteInvoiceStep('review')
    setDeleteInvoiceLoading(false)
    setNotice(`Invoice ${invoiceToDelete.invoice_no} berhasil dihapus.`)
  }

  async function clearOperationalData() {
    if (!clearDataKind || clearDataText.trim() !== 'KOSONGKAN') return
    setClearDataLoading(true)
    const kind = clearDataKind
    const rpcName = { service: 'clear_service_data', customers: 'clear_customer_data', invoices: 'clear_invoice_data' }[kind]
    try {
      if (supabase) {
        const { error } = await supabase.rpc(rpcName)
        if (error) {
          const diagnostics = [error.code, error.message, error.details, error.hint].filter(Boolean).join(' — ')
          throw new Error(diagnostics || 'Supabase mengembalikan error tanpa detail.')
        }
      }
      if (kind === 'service') {
        const ticketIds = new Set(tickets.map((ticket) => ticket.id))
        const linkedSaleIds = new Set(sales.filter((sale) => sale.service_ticket_id && ticketIds.has(sale.service_ticket_id)).map((sale) => sale.id))
        setTickets([])
        setSales((items) => items.filter((sale) => !linkedSaleIds.has(sale.id)))
        setSaleItems((items) => Object.fromEntries(Object.entries(items).filter(([saleId]) => !linkedSaleIds.has(saleId))))
        setCart((items) => items.filter((line) => !line.id.startsWith('service:')))
        setSelectedServiceTicketId(null)
        setCustomerOption('general')
        setCustomer('Pelanggan umum')
        setCustomerPhone('')
      } else if (kind === 'invoices') {
        setSales([])
        setSaleItems({})
        setTickets((items) => items.map((ticket) => ({ ...ticket, invoice_printed_at: null })))
        sales.forEach((sale) => window.localStorage.removeItem(invoicePrintCountKey(sale.invoice_no)))
      } else {
        setSales((items) => items.map((sale) => ({ ...sale, customer_name: 'Pelanggan umum', customer_phone: null })))
        setTickets((items) => items.map((ticket) => ({ ...ticket, customer_name: 'Pelanggan umum', customer_phone: null })))
        setCustomers([])
        setCustomer('Pelanggan umum')
        setCustomerOption('general')
        setCustomerPhone('')
        setWalkInName('')
        setSelectedServiceTicketId(null)
      }
      setReceipt(null)
      if (supabase) await loadWorkspaceData()
      const labels = { service: 'tiket service dan invoice service terkait', customers: 'data nama dan nomor kontak pelanggan', invoices: 'invoice dan seluruh rincian barangnya' }
      setNotice(`Berhasil mengosongkan ${labels[kind]}.`)
      setClearDataKind(null)
      setClearDataText('')
      setClearDataStep('review')
    } catch (error) {
      const message = error instanceof Error ? error.message : typeof error === 'string' ? error : JSON.stringify(error)
      const migrationHint = message.includes('PGRST202') || message.includes('42883')
        ? ' Fungsi belum terdaftar: jalankan operational_features.sql terbaru di Supabase SQL Editor.'
        : ''
      setNotice(`Data gagal dikosongkan: ${message || 'error tidak diketahui'}.${migrationHint}`)
    } finally {
      setClearDataLoading(false)
    }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const file = (form.elements.namedItem('avatar') as HTMLInputElement)?.files?.[0]
    if (!supabase) { setNotice('Hubungkan Supabase untuk menyimpan perubahan profil.'); return }
    setProfileSaving(true)
    try {
      const { data: current } = await supabase.auth.getUser()
      const metadata: Record<string, string> = { full_name: profile.name.trim() }
      if (file) {
        if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) throw new Error('Pilih file gambar berukuran maksimal 5 MB.')
        const userId = current.user?.id
        if (!userId) throw new Error('Sesi pengguna tidak ditemukan.')
        const path = `${userId}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '-')}`
        const { error: uploadError } = await supabase.storage.from('profile-avatars').upload(path, file, { contentType: file.type })
        if (uploadError) throw uploadError
        metadata.avatar_url = supabase.storage.from('profile-avatars').getPublicUrl(path).data.publicUrl
      }
      const updates: { data: Record<string, string>; email?: string } = { data: metadata }
      if (profile.email.trim() !== current.user?.email) updates.email = profile.email.trim()
      const { error } = await supabase.auth.updateUser(updates)
      if (error) throw error
      setProfile((old) => ({ ...old, avatarUrl: metadata.avatar_url || old.avatarUrl }))
      setProfileOpen(false)
      setNotice(updates.email ? 'Profil disimpan. Periksa email baru untuk konfirmasi alamat.' : 'Profil berhasil diperbarui.')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Terjadi kesalahan.'
      setNotice(message.toLowerCase().includes('bucket not found')
        ? 'Bucket foto belum tersedia. Jalankan bagian profile-avatars di supabase/schema.sql melalui Supabase SQL Editor.'
        : message.toLowerCase().includes('row-level security')
          ? 'Akses unggah foto ditolak. Jalankan supabase/profile_storage.sql di Supabase SQL Editor, lalu coba lagi.'
        : `Profil gagal disimpan: ${message}`)
    }
    finally { setProfileSaving(false) }
  }

  const goTo = (label: string) => {
    setActiveNav(label)
    setMobileNavOpen(false)
    if (supabase && ['Produk', 'Inventori'].includes(label)) void loadProducts()
    if (supabase && ['Service', 'Pelanggan', 'Laporan', 'Overview', 'Invoice', 'Kasir'].includes(label)) void loadWorkspaceData()
  }

  const renderManagementPage = () => {
    const heading = {
      Overview: ['Ringkasan operasional', 'Pantau aktivitas toko dan buka modul yang dibutuhkan.'],
      Service: ['Tiket service', 'Daftarkan perbaikan dan perbarui progres pengerjaan.'],
      Chat: ['Chat pelanggan', 'Balas pesan pelanggan dari halaman tracking secara langsung.'],
      Produk: ['Data produk', 'Tambah, ubah, dan hapus katalog produk toko.'],
      Inventori: ['Inventori', 'Pantau jumlah stok dan sesuaikan stok barang.'],
      Pelanggan: ['Pelanggan', 'Daftar pelanggan yang tercatat dari transaksi dan tiket service.'],
      Laporan: ['Laporan penjualan', 'Riwayat penjualan tersimpan dan total transaksi.'],
      Invoice: ['Daftar invoice', 'Cetak ulang nota dan ubah detail invoice yang tersimpan.'],
      Pengaturan: ['Pengaturan toko', 'Kelola informasi cabang dan profil akun.'],
    }[activeNav] || ['Workspace', 'Kelola operasional toko.']
    return <>

      {activeNav === 'Pengaturan' && <section className="manager-panel settings-section"><div><h2>Cadangan data & akses staf</h2><p>Unduh salinan operasional berkala. Untuk menetapkan admin, jalankan migrasi operational_features.sql lalu ubah role akun melalui Supabase SQL Editor.</p></div><button className="outline-button" onClick={exportBackup}><FileSpreadsheet size={15}/> Unduh cadangan JSON</button><small>Role tersedia: admin, kasir, teknisi. Akun baru otomatis berperan sebagai kasir.</small></section>}
      <div className="manager-heading"><div><div className="eyebrow"><Sparkles size={14}/> RAP KOMPUTER</div><h1>{heading[0]}</h1><p>{heading[1]}</p></div>
        {activeNav === 'Invoice' && <button className="checkout-button manager-primary" onClick={() => { setInvoiceVerification(null); setScanMode('invoice') }}><ScanLine size={15}/> Scan QR keaslian invoice</button>}
        {activeNav === 'Service' && <button className="checkout-button manager-primary" onClick={() => { setServiceForm({ customer: '', phone: '', device: '', issue: '', cost: '' }); setServiceOpen(true) }}><Plus size={15}/> Tiket service baru</button>}
        {activeNav === 'Produk' && <button className="checkout-button manager-primary" onClick={() => { setProductForm({ id: '', name: '', specification: '', category: 'Aksesoris', sku: nextProductSku('Aksesoris', products), price: '', stock: '', image_url: '' }); setProductImageFile(null); setProductImagePreview(''); setProductOpen(true) }}><Plus size={15}/> Tambah produk</button>}
      </div>
      {activeNav === 'Overview' && <><section className="stats-grid manager-stats"><StatCard title="Produk aktif" value={String(products.length)} icon={<Package size={19}/>} tone="violet" detail="Di katalog toko"/><StatCard title="Tiket menunggu" value={String(tickets.filter((ticket) => ticket.status === 'Menunggu').length)} icon={<Wrench size={19}/>} tone="orange" detail="Perlu ditangani"/><StatCard title="Transaksi tercatat" value={String(sales.length)} icon={<ShoppingBag size={19}/>} tone="blue" detail="Riwayat penjualan"/><StatCard title="Stok menipis" value={String(lowStockProducts)} icon={<Boxes size={19}/>} tone="pink" detail="Stok 5 atau kurang"/></section><div className="manager-shortcuts">{[['Kasir','Mulai transaksi'],['Service','Kelola tiket service'],['Produk','Kelola katalog'],['Laporan','Lihat penjualan']].filter(([label]) => staffRole !== 'teknisi' || label === 'Service').map(([label, text]) => <button key={label} className="manager-shortcut" onClick={() => goTo(label)}><strong>{text}</strong><ArrowRight size={16}/></button>)}</div></>}
      {activeNav === 'Service' && <section className="manager-panel"><div className="manager-toolbar"><strong>{tickets.length} tiket</strong><div className="manager-row-actions"><button className="outline-button" onClick={() => void loadWorkspaceData()}><Activity size={14}/> Muat ulang</button><button className="outline-button danger-button" disabled={!tickets.length} onClick={() => { setClearDataKind('service'); setClearDataStep('review'); setClearDataText('') }}><Trash2 size={14}/> Kosongkan data</button></div></div>{tickets.length ? <div className="manager-table-wrap"><table className="manager-table"><thead><tr><th>No. tiket</th><th>Pelanggan</th><th>Perangkat & keluhan</th><th>Biaya</th><th>Status</th><th>Tanggal</th><th>Aksi</th></tr></thead><tbody>{tickets.map((ticket) => <tr key={ticket.id}><td><strong>{ticket.ticket_no}</strong></td><td>{ticket.customer_name}<small>{ticket.customer_phone || '—'}</small></td><td>{ticket.device}<small>{ticket.issue || 'Keluhan belum dicatat'}</small></td><td>{rupiah(ticket.estimated_cost)}</td><td><select aria-label={`Status ${ticket.ticket_no}`} value={ticket.status} onChange={(event) => void changeTicketStatus(ticket, event.target.value)}>{['Menunggu','Diperiksa','Dikerjakan','Selesai','Dibatalkan'].map((status) => <option key={status}>{status}</option>)}</select></td><td>{new Date(ticket.created_at).toLocaleDateString('id-ID')}</td><td><details className="row-action-dropdown"><summary><MoreHorizontal size={16}/> Aksi</summary><div className="row-action-menu" onClick={(event) => { if ((event.target as HTMLElement).closest('button, a')) event.currentTarget.closest('details')?.removeAttribute('open') }}>{ticket.tracking_token && <a href={`/tracking/${ticket.tracking_token}`} target="_blank" rel="noreferrer">Lacak tiket</a>}<button onClick={() => sendServiceUpdate(ticket)}><MessageCircle size={14}/> Ingatkan pelanggan</button></div></details></td></tr>)}</tbody></table></div> : <div className="manager-empty"><Wrench size={24}/><strong>Belum ada tiket service</strong><span>Buat tiket baru untuk mencatat perangkat yang masuk.</span></div>}</section>}
      {activeNav === 'Chat' && <section className="manager-panel admin-chat-layout"><aside className="admin-chat-list"><strong>Percakapan tiket</strong>{[...new Set(serviceChats.map((chat) => chat.ticket_id))].map((ticketId) => { const ticketInfo = tickets.find((item) => item.id === ticketId); const latest = serviceChats.filter((item) => item.ticket_id === ticketId).at(-1)!; return <button key={ticketId} className={selectedChatTicket === ticketId ? 'active' : ''} onClick={() => setSelectedChatTicket(ticketId)}><b>{ticketInfo?.ticket_no || 'Tiket service'}</b><span>{latest.message}</span><small>{latest.sender === 'customer' ? 'Pelanggan' : 'Admin'}</small></button> })}{serviceChats.length === 0 && <p>Belum ada pesan pelanggan.</p>}</aside><div className="admin-chat-thread">{selectedChatTicket ? <><div className="admin-chat-thread-head"><strong>{tickets.find((item) => item.id === selectedChatTicket)?.ticket_no || 'Chat service'}</strong><span>{tickets.find((item) => item.id === selectedChatTicket)?.customer_name}</span></div><div className="admin-chat-messages">{serviceChats.filter((chat) => chat.ticket_id === selectedChatTicket).map((chat) => <article key={chat.id} className={chat.sender}><p>{chat.message}</p><small>{chat.sender === 'customer' ? 'Pelanggan' : 'Admin'} · {new Date(chat.created_at).toLocaleString('id-ID')}</small></article>)}</div><form onSubmit={sendAdminChatMessage}><input value={adminChatText} onChange={(event) => setAdminChatText(event.target.value)} placeholder="Tulis balasan…"/><button className="checkout-button" disabled={!adminChatText.trim()}><MessageCircle size={15}/> Kirim</button></form></> : <div className="manager-empty"><MessageCircle size={24}/><strong>Pilih percakapan</strong><span>Pesan baru dari halaman tracking akan muncul otomatis.</span></div>}</div></section>}
      {activeNav === 'Produk' && <section className="manager-panel"><div className="manager-toolbar"><strong>{products.length} produk</strong><button className="outline-button" onClick={() => void loadProducts()}><Activity size={14}/> Muat ulang</button></div><div className="manager-table-wrap"><table className="manager-table"><thead><tr><th>Nama produk</th><th>Spesifikasi</th><th>SKU</th><th>Kategori</th><th>Harga</th><th>Stok</th><th>Aksi</th></tr></thead><tbody>{products.map((product) => <tr key={product.id}><td><strong>{product.name}</strong></td><td>{product.specification || '—'}</td><td>{product.sku || '—'}</td><td>{product.category}</td><td>{rupiah(product.price)}</td><td>{product.stock}</td><td><div className="manager-row-actions"><button className="outline-button" onClick={() => { setProductForm({ id: product.id, name: product.name, specification: product.specification || '', category: product.category, sku: product.sku, price: String(product.price), stock: String(product.stock), image_url: product.image_url || '' }); setProductImageFile(null); setProductImagePreview(product.image_url || ''); setProductOpen(true) }}>Edit</button><button className="outline-button danger-button" onClick={() => void deleteProduct(product)}>Hapus</button></div></td></tr>)}</tbody></table></div></section>}
      {activeNav === 'Inventori' && <section className="manager-panel"><div className="manager-toolbar"><strong>{products.length} item inventori</strong><button className="outline-button" onClick={() => void loadProducts()}><Activity size={14}/> Muat ulang</button></div><div className="manager-table-wrap"><table className="manager-table"><thead><tr><th>Produk</th><th>SKU</th><th>Stok saat ini</th><th>Penyesuaian</th></tr></thead><tbody>{products.map((product) => <tr key={product.id}><td><strong>{product.name}</strong><small>{product.category}</small></td><td>{product.sku || '—'}</td><td><span className={product.stock <= lowStockThreshold ? 'stock-low' : ''}>{product.stock} unit</span></td><td><div className="stock-actions"><button onClick={() => void adjustStock(product, -1)} aria-label={`Kurangi stok ${product.name}`} disabled={product.stock === 0}><Minus size={14}/></button><button onClick={() => void adjustStock(product, 1)} aria-label={`Tambah stok ${product.name}`}><Plus size={14}/> Tambah</button></div></td></tr>)}</tbody></table></div></section>}
      {activeNav === 'Pelanggan' && <section className="manager-panel"><div className="manager-toolbar"><strong>{customers.length} pelanggan tercatat</strong><div className="manager-row-actions"><button className="outline-button" onClick={() => void loadWorkspaceData()}><Activity size={14}/> Muat ulang</button><button className="outline-button danger-button" disabled={!customers.length} onClick={() => { setClearDataKind('customers'); setClearDataStep('review'); setClearDataText('') }}><Trash2 size={14}/> Kosongkan data</button></div></div>{customers.length ? <div className="manager-table-wrap"><table className="manager-table"><thead><tr><th>Nama pelanggan</th><th>Kontak</th><th>Sumber data</th></tr></thead><tbody>{customers.map((person, index) => <tr key={`${person.name}-${person.phone}-${index}`}><td><strong>{person.name}</strong></td><td>{person.phone || 'Belum tersedia'}</td><td>{person.source}</td></tr>)}</tbody></table></div> : <div className="manager-empty"><Users size={24}/><strong>Belum ada data pelanggan</strong><span>Nama pelanggan akan muncul setelah ada transaksi atau tiket service.</span></div>}</section>}
      {activeNav === 'Laporan' && <section className="manager-panel"><div className="manager-toolbar report-toolbar"><strong>{reportSales.length} transaksi · {reportRangeLabel}</strong><div className="report-date-filters"><label>Dari<input type="date" value={reportStartDate} onChange={(event) => { const value = event.target.value; setReportStartDate(value); if (value > reportEndDate) setReportEndDate(value) }}/></label><label>Sampai<input type="date" min={reportStartDate} value={reportEndDate} onChange={(event) => setReportEndDate(event.target.value)}/></label><button className="outline-button" onClick={() => void loadWorkspaceData()}><Activity size={14}/> Muat ulang</button><button className="outline-button" onClick={exportCsv}><FileSpreadsheet size={14}/> CSV</button><div className="report-export-menu"><button className="checkout-button report-export-trigger" aria-haspopup="menu" aria-expanded={reportExportOpen} onClick={() => setReportExportOpen((open) => !open)}><FileText size={14}/> Cetak laporan <ChevronDown size={14}/></button>{reportExportOpen && <div className="report-export-dropdown" role="menu"><button role="menuitem" onClick={() => { setReportExportOpen(false); exportReportPdf() }}><FileText size={15}/> PDF</button><button role="menuitem" onClick={() => { setReportExportOpen(false); exportReportExcel() }}><FileSpreadsheet size={15}/> Excel (.xlsx)</button></div>}</div></div></div><div className="report-total"><span>Total penjualan {reportRangeLabel}</span><strong>{rupiah(reportSales.reduce((sum, sale) => sum + sale.total, 0))}</strong></div>{reportSales.length ? <div className="manager-table-wrap"><table className="manager-table"><thead><tr><th>Invoice</th><th>Pelanggan</th><th>Pembayaran</th><th>Status</th><th>Total</th><th>Tanggal</th></tr></thead><tbody>{reportSales.map((sale) => <tr key={sale.id}><td><strong>{sale.invoice_no}</strong></td><td>{sale.customer_name || 'Pelanggan umum'}{sale.customer_phone && <small>{sale.customer_phone}</small>}</td><td>{sale.payment_method}</td><td>{sale.status}</td><td>{rupiah(sale.total)}</td><td>{new Date(sale.created_at).toLocaleString('id-ID')}</td></tr>)}</tbody></table></div> : <div className="manager-empty"><TrendingUp size={24}/><strong>Tidak ada transaksi</strong><span>Belum ada transaksi pada {reportRangeLabel}.</span></div>}</section>}
      {activeNav === 'Invoice' && <section className="manager-panel"><div className="manager-toolbar invoice-manager-toolbar"><strong>{filteredInvoices.length} invoice {invoiceFilter === 'Semua' ? 'tersimpan' : invoiceFilter.toLowerCase()}</strong><div className="invoice-filter-tabs">{(['Semua', 'Pembelian', 'Service'] as const).map((filter) => <button key={filter} className={invoiceFilter === filter ? 'active' : ''} onClick={() => setInvoiceFilter(filter)}>{filter}</button>)}</div><div className="manager-row-actions"><button className="outline-button" onClick={() => void loadWorkspaceData()}><Activity size={14}/> Muat ulang</button><button className="outline-button danger-button" disabled={!sales.length} onClick={() => { setClearDataKind('invoices'); setClearDataStep('review'); setClearDataText('') }}><Trash2 size={14}/> Kosongkan data</button></div></div>{filteredInvoices.length ? <div className="manager-table-wrap"><table className="manager-table"><thead><tr><th>No. invoice</th><th>Jenis</th><th>Pelanggan</th><th>Pembayaran</th><th>Total</th><th>Tanggal</th><th>Status cetak</th><th>Aksi</th></tr></thead><tbody>{filteredInvoices.map((sale) => <tr key={sale.id}><td><strong>{sale.invoice_no}</strong></td><td><span className={`invoice-kind-tag ${isServiceInvoice(sale) ? 'service' : 'purchase'}`}>{isServiceInvoice(sale) ? 'Service' : 'Pembelian'}</span></td><td>{sale.customer_name || 'Pelanggan umum'}{sale.customer_phone && <small>{sale.customer_phone}</small>}</td><td>{sale.payment_method}</td><td>{rupiah(sale.total)}</td><td>{new Date(sale.created_at).toLocaleString('id-ID')}</td><td>{isReturnedStatus(sale.status) ? <span className="invoice-return-invalid-badge">TIDAK VALID · RETUR BARANG</span> : sale.receipt_printed_at ? 'Sudah dicetak' : 'Belum dicetak'}</td><td><details className="row-action-dropdown"><summary><MoreHorizontal size={16}/> Aksi</summary><div className="row-action-menu" onClick={(event) => { if ((event.target as HTMLElement).closest('button, a')) event.currentTarget.closest('details')?.removeAttribute('open') }}><button onClick={() => sendInvoiceWhatsApp(sale)}><MessageCircle size={14}/> Kirim WA</button>{saleItems[sale.id]?.find((item) => item.product_id) && <button onClick={() => { const firstItem = saleItems[sale.id].find((item) => item.product_id)!; setReturnDraft({ saleId: sale.id, item: firstItem, quantity: 1, reason: "" }); setReturnQuantity(1) }}><RotateCcw size={14}/> Retur barang</button>}<button onClick={() => printExistingInvoice(sale)}><FileText size={14}/> Cetak ulang</button><button onClick={() => setInvoiceEdit({ sale: { ...sale }, items: [...(saleItems[sale.id] || [])] })}><FileText size={14}/> Edit invoice</button><button className="danger" onClick={() => { setInvoiceToDelete(sale); setDeleteInvoiceStep('review'); setDeleteInvoiceText('') }}><Trash2 size={14}/> Hapus</button></div></details></td></tr>)}</tbody></table></div> : <div className="manager-empty"><ReceiptText size={24}/><strong>{savedInvoices.length ? 'Tidak ada invoice pada kategori ini' : 'Belum ada invoice'}</strong><span>{savedInvoices.length ? 'Pilih kategori lain untuk melihat invoice.' : 'Invoice akan muncul setelah disimpan dari kasir.'}</span></div>}</section>}
      {activeNav === 'Pengaturan' && <section className="manager-panel settings-panel"><div className="settings-section"><div><h2>Informasi toko & layanan pelanggan</h2><p>Detail ini tampil pada halaman tracking publik. Nama cabang dan nomor WhatsApp dapat diubah akun admin; status online mengikuti akun staf terdaftar yang sedang login.</p></div><label>Nama toko<input value={storeName} onChange={(event) => setStoreName(event.target.value)}/></label><label>Service center / cabang<input value={storeBranch} onChange={(event) => setStoreBranch(event.target.value)}/></label><label>Nomor WhatsApp admin<input type="tel" value={whatsappNumber} onChange={(event) => setWhatsappNumber(event.target.value)} placeholder="08xxxxxxxxxx"/></label><label className="admin-online-setting">Status layanan<span><b>Otomatis mengikuti akun staf terdaftar yang sedang login</b></span></label><button className="checkout-button manager-primary" onClick={() => void savePublicStoreSettings()}>Simpan pengaturan publik</button></div><div className="settings-section"><div><h2>Akun pengguna</h2><p>{profile.name} · {profile.email || 'Mode demo'}</p></div><button className="outline-button" onClick={() => setProfileOpen(true)}><UserRound size={15}/> Edit profil akun</button></div></section>}
    </>
  }

  return (
    <main className="app-shell">
      {returnDraft && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setReturnDraft(null) }}><form className="service-modal" onSubmit={processReturn}><div className="modal-heading"><div className="service-modal-icon"><ArrowDownRight size={19}/></div><div><h2>Retur barang</h2><p>{sales.find((sale) => sale.id === returnDraft.saleId)?.invoice_no}</p></div><button type="button" onClick={() => setReturnDraft(null)} aria-label="Tutup"><X size={18}/></button></div><div className="form-grid"><label className="form-wide">Barang<select value={returnDraft.item.id} onChange={(event) => { const item = saleItems[returnDraft.saleId]?.find((line) => line.id === event.target.value); if (item) { setReturnDraft((draft) => draft ? { ...draft, item } : draft); setReturnQuantity(1) } }}>{(saleItems[returnDraft.saleId] || []).filter((item) => item.product_id).map((item) => <option key={item.id} value={item.id}>{item.product_name} · {item.quantity} terjual</option>)}</select></label><label>Jumlah<input required type="number" min="1" max={returnDraft.item.quantity} value={returnQuantity} onChange={(event) => setReturnQuantity(Math.min(returnDraft.item.quantity, Math.max(1, Number(event.target.value) || 1)))}/></label><label className="form-wide">Alasan retur<textarea value={returnReason} onChange={(event) => setReturnReason(event.target.value)} rows={2} placeholder="Alasan pengembalian"/></label></div><div className="report-total"><span>Estimasi pengembalian dana</span><strong>{rupiah(returnDraft.item.unit_price * returnQuantity)}</strong></div><div className="modal-actions"><button type="button" className="outline-button" onClick={() => setReturnDraft(null)}>Batal</button><button type="submit" className="checkout-button">Catat retur</button></div></form></div>}
      {productDetails && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setProductDetails(null) }}><section className="product-detail-modal"><div className="modal-heading"><div className="service-modal-icon"><Package size={19}/></div><div><h2>Rincian produk</h2><p>{productDetails.category} · {productDetails.sku || 'Tanpa SKU'}</p></div><button type="button" onClick={() => setProductDetails(null)} aria-label="Tutup"><X size={18}/></button></div><div className={`product-detail-art product-art ${productDetails.color}`}>{productDetails.image_url ? <img className="product-photo" src={productDetails.image_url} alt={productDetails.name}/> : <span>{productDetails.icon}</span>}</div><h3>{productDetails.name}</h3><p className="product-detail-specification">{productDetails.specification || 'Tidak ada spesifikasi tambahan.'}</p><div className="product-detail-meta"><span>Stok<strong>{productDetails.stock} unit</strong></span><span>Harga<strong>{rupiah(productDetails.price)}</strong></span></div><button type="button" className="checkout-button" onClick={() => { addToCart(productDetails); setProductDetails(null) }}><span><Plus size={16}/> Tambah ke invoice</span><strong>{rupiah(productDetails.price)}</strong></button></section></div>}
      <aside className={`sidebar ${mobileNavOpen ? 'mobile-open' : ''}`}>
        <a className="brand" href="#"><img className="brand-logo-image" src="/assets/rap-sidebar-logo.png" alt="RAP Komputer" /></a>
        <div className="store-switch"><div className="store-icon">R</div><div className="store-label"><strong>{storeName}</strong><small>{storeBranch}</small></div><ChevronDown size={16} /></div>
        <div className="nav-label">MENU UTAMA</div>
        <nav className="main-nav">{navItems.filter(({ label }) => staffRole !== 'teknisi' || ['Overview', 'Service', 'Chat'].includes(label)).map(({ label, icon: Icon, badge }) => { const pending = label === 'Service' ? tickets.filter((ticket) => ticket.status === 'Menunggu').length : 0; const unread = label === 'Chat' ? new Set(serviceChats.filter((chat) => chat.sender === 'customer' && !chat.read_at).map((chat) => chat.ticket_id)).size : 0; const count = label === 'Service' ? pending : label === 'Chat' ? unread : badge; return <button key={label} className={`nav-link ${activeNav === label ? 'active' : ''}`} onClick={() => goTo(label)}><Icon size={18} /><span>{label}</span>{count ? <em>{count}</em> : null}</button> })}</nav>
        <div className="nav-label tools-label">PREFERENSI</div>
        <nav className="main-nav"><button className="nav-link" onClick={() => goTo('Laporan')}><Activity size={18} /><span>Laporan</span></button><button className="nav-link" onClick={() => goTo('Pengaturan')}><Settings2 size={18} /><span>Pengaturan</span></button></nav>
        <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><CircleHelp size={17} /></div><strong>Butuh bantuan?</strong><p>Tim kami siap membantu operasional toko.</p><button onClick={() => setNotice('Hubungi tim RAP Komputer melalui WhatsApp.')}>Hubungi support <ArrowRight size={14} /></button></div></div>
      </aside>

      <section className="workspace">
        <header className="topbar"><button className="icon-button mobile-menu" aria-label="Buka menu" onClick={() => setMobileNavOpen((open) => !open)}><Menu size={20} /></button><div className="breadcrumb">Workspace <ChevronRight size={14} /><span>{activeNav}</span></div><div className="top-actions"><div className="top-status-group"><div className="live-pill"><span /> Toko buka</div><button className="icon-button notification" aria-label="Notifikasi"><Bell size={18} /><i /></button></div><div className="top-profile-column"><div className="profile"><button className="profile-edit-trigger" aria-label="Menu akun" title="Menu akun" onClick={() => setAccountMenuOpen((open) => !open)}>{profile.avatarUrl ? <img src={profile.avatarUrl} alt=""/> : (profile.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase() || 'U')}</button><div className="profile-identity"><strong>{profile.name}</strong><small>{profile.email || 'Mode demo'}</small></div></div><div className="date-chip"><Clock3 size={16} /><span>{currentDate}</span></div></div></div></header>
        <div className="page-content">
          {activeNav === 'Kasir' ? <>
          <div className="welcome-row"><div><div className="eyebrow"><Sparkles size={14} /> HARI YANG PRODUKTIF</div><h1>Selamat {timeGreeting}, {firstName} <span>✦</span></h1><p>Ini ringkasan aktivitas tokomu hari ini. Semangat melayani! 👋</p></div><button className="outline-button" onClick={() => setNotice('Laporan harian siap diunduh setelah data tersambung.')}><TrendingUp size={16} /> Lihat laporan <ArrowRight size={15} /></button></div>

          <section className="stats-grid" aria-label="Ringkasan toko"><StatCard title="Penjualan hari ini" value={rupiah(revenueToday)} change={formatTrend(revenueToday, revenueYesterday)} icon={<Wallet size={19} />} tone="violet" detail="vs. hari kemarin"/><StatCard title="Transaksi" value={String(salesToday.length)} change={formatTrend(salesToday.length, salesYesterday.length)} icon={<ShoppingBag size={19} />} tone="blue" detail="vs. hari kemarin"/><StatCard title="Tiket service" value={String(tickets.length).padStart(2, '0')} icon={<MonitorCog size={19} />} tone="orange" detail={<><span className="dot orange-dot"/> {ticketsToHandle} perlu ditangani</>}/><StatCard title="Produk menipis" value={String(lowStockProducts).padStart(2, '0')} icon={<Boxes size={19} />} tone="pink" detail={<><span className="dot pink-dot"/> {lowStockProducts > 0 ? 'Perlu restock' : 'Stok aman'}</>}/></section>

          <div className="pos-heading"><div><div className="eyebrow small-eyebrow">TRANSAKSI BARU</div><h2>Kasir penjualan</h2><p>Pilih produk untuk memulai transaksi.</p></div><div className="pos-shortcuts"><span><kbd>Ctrl</kbd> + <kbd>K</kbd> Cari produk</span><button className="outline-button filter-button" onClick={() => setServiceOpen(true)}><Wrench size={15}/> Tiket service</button><button className="outline-button filter-button" onClick={() => setCategory('Semua')}><SlidersHorizontal size={16} /> Filter</button></div></div>

          <div className="pos-layout"><section className="catalog-panel"><div className="catalog-toolbar"><div className="search-box"><Search size={17}/><input value={query} onChange={(e) => { setQuery(e.target.value); setProductPage(1) }} placeholder="Cari nama produk atau SKU..."/><kbd>/</kbd></div><button className="scan-button" onClick={() => { setInvoiceVerification(null); setScanMode('invoice') }}><ScanLine size={16}/> Scan QR invoice</button></div><div className="category-row">{categories.map((item) => <button key={item} className={category === item ? 'selected' : ''} onClick={() => { setCategory(item); setProductPage(1) }}>{item}</button>)}<button className="category-next" onClick={() => { setCategory('Storage'); setProductPage(1) }}><ChevronRight size={16}/></button></div><div className="catalog-meta"><span><strong>{filtered.length}</strong> produk tersedia</span><button onClick={() => setNotice('Urutan produk: paling sering terjual')}><SlidersHorizontal size={14}/> Terpopuler <ChevronDown size={14}/></button></div><div className="product-grid">{visibleProducts.map((product) => <article className="product-card" key={product.id}><button type="button" className="product-image-button" onClick={() => setProductDetails(product)} aria-label={`Lihat rincian ${product.name}`}><div className={`product-art ${product.color}`}>{product.image_url ? <img className="product-photo" src={product.image_url} alt={product.name}/> : <span>{product.icon}</span>}<small>{product.stock} stok</small></div></button><div className="product-info"><small>{product.category} <span>·</span> {product.sku}</small><strong>{product.name}</strong><b>{rupiah(product.price)}</b><button type="button" className="add-product-action" onClick={() => addToCart(product)}><Plus size={13}/> Tambah</button></div></article>)}</div><div className="catalog-footer"><span>Menampilkan <strong>{filtered.length ? (productPage - 1) * productsPerPage + 1 : 0}–{Math.min(productPage * productsPerPage, filtered.length)}</strong> dari <strong>{filtered.length}</strong> produk</span><div><button aria-label="Halaman sebelumnya" disabled={productPage <= 1} onClick={() => setProductPage((page) => Math.max(1, page - 1))}><ChevronLeft size={15}/></button>{Array.from({ length: totalProductPages }, (_, index) => index + 1).map((page) => <button key={page} className={`page-number ${productPage === page ? 'current' : ''}`} onClick={() => setProductPage(page)}>{page}</button>)}<button aria-label="Halaman berikutnya" disabled={productPage >= totalProductPages} onClick={() => setProductPage((page) => Math.min(totalProductPages, page + 1))}><ChevronRight size={15}/></button></div></div></section>

            <aside className={`cart-panel ${mobileCart ? 'mobile-visible' : ''}`}><div className="cart-head"><div><h3>Invoice <span>{totalQty}</span></h3><p>Rincian tagihan pelanggan</p></div><button className="clear-cart" onClick={() => { setCart([]); setSelectedServiceTicketId(null); setCustomerOption('general'); setCustomer('Pelanggan umum'); setCustomerPhone(''); setWalkInName('') }} disabled={!cart.length}><Trash2 size={15}/> Hapus</button><button className="close-cart" onClick={() => setMobileCart(false)}><X size={18}/></button></div><label className="field-label">PELANGGAN / TIKET SERVICE SELESAI</label><div className="customer-select"><span className="customer-icon"><UserRound size={16}/></span><select aria-label="Pilih pelanggan atau tiket service selesai" value={customerOption} onChange={(event) => { const value = event.target.value; if (value.startsWith('service:')) { const ticketId = value.slice(8); const ticket = availableServiceTickets.find((item) => item.id === ticketId); if (!ticket) return; setSelectedServiceTicketId(ticket.id); setCustomerOption(value); setCustomer(ticket.customer_name); setCustomerPhone(ticket.customer_phone || ''); setWalkInName(''); const serviceLine: CartLine = { id: `service:${ticket.id}`, name: `Service ${ticket.device}`, category: 'Service', sku: ticket.ticket_no, price: ticket.estimated_cost, stock: 999, icon: '🔧', color: 'blue', quantity: 1 }; setCart((items) => items.some((item) => item.id === serviceLine.id) ? items : [...items, serviceLine]) } else { setSelectedServiceTicketId(null); setCustomerOption(value); setWalkInName(''); if (value === 'general') { setCustomer('Pelanggan umum'); setCustomerPhone('') } else { const selected = customers.find((person) => `customer:${person.name}` === value); setCustomer(value.slice(9)); setCustomerPhone(selected?.phone || '') } } }}><option value="general">Pelanggan umum</option>{availableServiceTickets.length > 0 && <optgroup label="Tiket service selesai belum dicetak">{availableServiceTickets.map((ticket) => <option key={ticket.id} value={`service:${ticket.id}`}>{ticket.ticket_no} · {ticket.customer_name} · {ticket.device} · {rupiah(ticket.estimated_cost)}</option>)}</optgroup>}</select><ChevronDown size={16}/></div>{customerOption === 'general' && <div className="walk-in-fields"><label>Nama pembeli<input maxLength={120} value={walkInName} onChange={(event) => setWalkInName(event.target.value)} placeholder="Nama pelanggan (opsional)"/></label><label>Nomor HP<input type="tel" maxLength={30} value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} placeholder="08xxxxxxxxxx"/></label></div>}<div className="cart-items">{cart.length ? cart.map((line) => <div className="cart-item" key={line.id}><div className={`mini-product ${line.color}`}>{line.icon}</div><div className="cart-item-info"><strong>{line.name}</strong><small>{rupiah(line.price)}</small><div className="quantity-control"><button onClick={() => adjust(line.id, -1)}><Minus size={12}/></button><span>{line.quantity}</span><button onClick={() => adjust(line.id, 1)}><Plus size={12}/></button></div></div><b className="line-total">{rupiah(line.price * line.quantity)}</b></div>) : <div className="empty-cart"><div><ShoppingCart size={22}/></div><strong>Invoice masih kosong</strong><span>Pilih produk atau tiket service selesai</span></div>}</div><label className="discount-entry"><Tag size={15}/> Diskon transaksi (Rp)<input type="number" min="0" max={subtotal} value={discount} onChange={(event) => setDiscount(Math.min(subtotal, Math.max(0, Number(event.target.value) || 0)))}/></label><div className="cart-summary"><div><span>Subtotal <small>({totalQty} item)</small></span><b>{rupiah(subtotal)}</b></div><div><span>Diskon</span><b>{rupiah(appliedDiscount)}</b></div><div className="total-row"><strong>Total pembayaran</strong><strong>{rupiah(payableTotal)}</strong></div></div><label className="field-label payment-label">METODE PEMBAYARAN</label><div className="payment-options">{['Tunai', 'QRIS', 'Transfer'].map((method) => <button key={method} className={payment === method ? 'chosen' : ''} onClick={() => setPayment(method)}>{method === 'Tunai' ? <Wallet size={16}/> : <CreditCard size={16}/>} {method}</button>)}</div>{payment === 'Tunai' && <div className="cash-payment-entry"><label htmlFor="cash-received">Uang diterima</label><input id="cash-received" type="number" min={payableTotal} step="1000" inputMode="numeric" value={cashReceived} onChange={(event) => setCashReceived(event.target.value)} placeholder={`Minimal ${rupiah(payableTotal)}`}/><div><span>Kembalian</span><strong>{rupiah(Math.max(0, (Number(cashReceived) || 0) - payableTotal))}</strong></div></div>}<button className="checkout-button" disabled={!cart.length || (payment === 'Tunai' && Number(cashReceived) < payableTotal)} onClick={completeSale}><span><MessageCircle size={17}/> Simpan & kirim invoice</span><span>{rupiah(payableTotal)} <ArrowRight size={16}/></span></button><div className="secure-note"><Check size={13}/> Invoice tersimpan di menu Invoice</div></aside>
          </div>
          <footer className="page-footer"><span>Â© 2025 RAP Komputer. Dibuat untuk operasional yang lebih mudah.</span><span><span className="connection-dot"/> {isSupabaseConfigured ? 'Supabase terhubung' : 'Mode demo'} <span className="footer-sep">·</span> v1.0.0</span></footer>
          </> : renderManagementPage()}
        </div>
      </section>
      <button className="mobile-cart-fab" onClick={() => setMobileCart(true)}><ShoppingCart size={18}/> Keranjang <span>{totalQty}</span></button>
      {newServiceTicket && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setNewServiceTicket(null) }}><section className="ticket-created-modal"><button className="ticket-created-close" onClick={() => setNewServiceTicket(null)} aria-label="Tutup"><X size={18}/></button><div className="ticket-created-badge"><Check size={16}/> TIKET BERHASIL DIBUAT</div><h2>Simpan nomor antrean Anda</h2><p>Scan kode ini untuk membuka status perbaikan kapan saja.</p><div className="ticket-qr-frame">{newServiceQr ? <img src={newServiceQr} alt={`QR tracking tiket ${newServiceTicket.ticket_no}`}/> : <div className="ticket-qr-loading">Membuat QR…</div>}</div><strong className="ticket-created-number">{newServiceTicket.ticket_no}</strong><span className="ticket-created-caption">NOMOR TIKET / NOMOR ANTREAN</span><div className="ticket-created-queue"><span>Posisi antrean saat ini</span><strong>{tickets.filter((ticket) => ticket.id !== newServiceTicket.id && !['Selesai','Dibatalkan'].includes(ticket.status) && new Date(ticket.created_at) < new Date(newServiceTicket.created_at)).length + 1}</strong></div><div className="ticket-created-actions"><button type="button" className="checkout-button" disabled={!newServiceShareImage} onClick={() => void shareServiceTicketImage()}><MessageCircle size={15}/> Kirim WA</button><button className="outline-button" onClick={() => setNewServiceTicket(null)}>Selesai</button></div></section></div>}      {serviceOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setServiceOpen(false) }}><form className="service-modal" onSubmit={createServiceTicket}><div className="modal-heading"><div className="service-modal-icon"><Wrench size={19}/></div><div><h2>Daftarkan service</h2><p>Buat tiket perbaikan perangkat pelanggan.</p></div><button type="button" onClick={() => setServiceOpen(false)} aria-label="Tutup"><X size={18}/></button></div><div className="form-grid"><label>Nama pelanggan<input required value={serviceForm.customer} onChange={e => setServiceForm({...serviceForm, customer: e.target.value})} placeholder="Nama lengkap"/></label><label>Nomor WhatsApp<input value={serviceForm.phone} onChange={e => setServiceForm({...serviceForm, phone: e.target.value})} placeholder="08xxxxxxxxxx"/></label><label className="form-wide">Perangkat<input required value={serviceForm.device} onChange={e => setServiceForm({...serviceForm, device: e.target.value})} placeholder="Contoh: ASUS VivoBook 14"/></label><label className="form-wide">Keluhan<textarea value={serviceForm.issue} onChange={e => setServiceForm({...serviceForm, issue: e.target.value})} placeholder="Ceritakan kendala perangkat..." rows={3}/></label><label className="form-wide">Estimasi biaya<input type="number" min="0" value={serviceForm.cost} onChange={e => setServiceForm({...serviceForm, cost: e.target.value})} placeholder="0"/></label></div><div className="modal-actions"><button type="button" className="outline-button" onClick={() => setServiceOpen(false)}>Batal</button><button type="submit" className="checkout-button"><Wrench size={15}/> Buat tiket service</button></div></form></div>}
      {productOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setProductOpen(false) }}><form className="service-modal" onSubmit={saveProduct}><div className="modal-heading"><div className="service-modal-icon"><Package size={19}/></div><div><h2>{productForm.id ? 'Edit produk' : 'Tambah produk'}</h2><p>Isi informasi produk dan jumlah stok awal.</p></div><button type="button" onClick={() => setProductOpen(false)} aria-label="Tutup"><X size={18}/></button></div>{productImagePreview && <img className="product-image-preview" src={productImagePreview} alt="Pratinjau foto produk"/>}<div className="form-grid"><label className="form-wide">Foto produk<input type="file" accept="image/*" onChange={(event) => { const file = event.target.files?.[0]; if (file) { setProductImageFile(file); setProductImagePreview(URL.createObjectURL(file)) } }}/><small>Format gambar, maksimal 5 MB. Kosongkan untuk mempertahankan foto saat ini.</small></label><label className="form-wide">Nama produk<input required maxLength={150} value={productForm.name} onChange={(event) => setProductForm({...productForm, name: event.target.value})} placeholder="Nama produk"/></label><label className="form-wide">Spesifikasi<textarea maxLength={1000} rows={3} value={productForm.specification} onChange={(event) => setProductForm({...productForm, specification: event.target.value})} placeholder="Contoh: RAM 8 GB, SSD 512 GB, warna hitam"/></label><label>Kategori<select value={productForm.category} onChange={(event) => { const category = event.target.value; setProductForm((value) => ({...value, category, sku: value.id ? value.sku : nextProductSku(category, products)})) }}>{categories.filter((category) => category !== 'Semua').map((category) => <option key={category}>{category}</option>)}<option>Lainnya</option></select></label><label>SKU<input value={productForm.sku} readOnly={!productForm.id} onChange={(event) => setProductForm({...productForm, sku: event.target.value})} placeholder="Dibuat otomatis"/></label><label>Harga (Rp)<input required type="number" min="0" value={productForm.price} onChange={(event) => setProductForm({...productForm, price: event.target.value})} placeholder="0"/></label><label>Stok<input required type="number" min="0" value={productForm.stock} onChange={(event) => setProductForm({...productForm, stock: event.target.value})} placeholder="0"/></label></div><div className="modal-actions"><button type="button" className="outline-button" onClick={() => setProductOpen(false)}>Batal</button><button type="submit" className="checkout-button">Simpan produk</button></div></form></div>}
      {accountMenuOpen && isSupabaseConfigured && <div className="account-dropdown" ref={accountMenuRef}><div className="account-dropdown-heading"><strong>{profile.name}</strong><small>{profile.email}</small></div><button onClick={() => { setAccountMenuOpen(false); setProfileOpen(true) }}><UserRound size={15}/> Edit data akun</button><button onClick={() => { setAccountMenuOpen(false); setPasswordOpen(true) }}><LockKeyhole size={15}/> Ubah password</button><button className="account-logout-action" onClick={() => { setAccountMenuOpen(false); void logoutStaff() }}><LogOut size={15}/> Logout</button></div>}
      {passwordOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setPasswordOpen(false) }}><form className="service-modal" onSubmit={saveNewPassword}><div className="modal-heading"><div className="service-modal-icon"><LockKeyhole size={19}/></div><div><h2>Ubah password</h2><p>Gunakan password baru minimal 6 karakter.</p></div><button type="button" onClick={() => setPasswordOpen(false)} aria-label="Tutup"><X size={18}/></button></div><div className="form-grid"><label className="form-wide">Password baru<input required minLength={6} type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="Minimal 6 karakter"/></label><label className="form-wide">Ulangi password baru<input required minLength={6} type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Ketik ulang password"/></label></div><div className="modal-actions"><button type="button" className="outline-button" onClick={() => setPasswordOpen(false)}>Batal</button><button type="submit" className="checkout-button">Simpan password</button></div></form></div>}
      {profileOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setProfileOpen(false) }}><form className="service-modal" onSubmit={saveProfile}><div className="modal-heading"><div className="service-modal-icon"><UserRound size={19}/></div><div><h2>Edit profil</h2><p>Perbarui informasi akun pengguna Anda.</p></div><button type="button" onClick={() => setProfileOpen(false)} aria-label="Tutup"><X size={18}/></button></div><div className="profile-form"><div className="profile-preview">{profile.avatarUrl ? <img src={profile.avatarUrl} alt="Foto profil"/> : <span>{profile.name.slice(0, 1).toUpperCase()}</span>}</div><label className="avatar-upload"><Camera size={15}/> Pilih foto<input type="file" name="avatar" accept="image/*"/></label></div><div className="form-grid"><label className="form-wide">Nama lengkap<input required maxLength={100} value={profile.name} onChange={(e) => setProfile({...profile, name: e.target.value})} placeholder="Nama Anda"/></label><label className="form-wide">Email<input required type="email" value={profile.email} onChange={(e) => setProfile({...profile, email: e.target.value})} placeholder="nama@email.com"/></label></div><div className="modal-actions"><button type="button" className="outline-button" onClick={() => setProfileOpen(false)}>Batal</button><button type="submit" disabled={profileSaving} className="checkout-button">{profileSaving ? 'Menyimpan…' : 'Simpan perubahan'}</button></div></form></div>}
      {clearDataKind && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !clearDataLoading) { setClearDataKind(null); setClearDataText(''); setClearDataStep('review') } }}><section className="delete-invoice-dialog clear-data-dialog"><div className="delete-dialog-icon"><Trash2 size={21}/></div><h2>{clearDataStep === 'review' ? 'Kosongkan data?' : 'Konfirmasi pengosongan data'}</h2><p>{clearDataStep === 'review' ? ({ service: `Semua ${tickets.length} tiket service dan invoice service yang terhubung akan dihapus permanen.`, customers: `Nama dan nomor kontak pelanggan akan dihapus dari ${customers.length} entri pelanggan serta data transaksi dan service terkait. Invoice dan tiket tetap tersimpan sebagai Pelanggan umum.`, invoices: `Semua ${sales.length} data transaksi/invoice beserta seluruh rincian barangnya akan dihapus permanen. Tiket service tetap ada dan dapat ditagihkan kembali.` }[clearDataKind]) : 'Tindakan ini langsung mengubah data di database dan tidak dapat dibatalkan. Ketik KOSONGKAN untuk melanjutkan.'}</p><div className="delete-invoice-summary"><span>Bagian</span><strong>{{ service: 'Service', customers: 'Pelanggan', invoices: 'Invoice' }[clearDataKind]}</strong><span>Jumlah yang tampil</span><strong>{{ service: tickets.length, customers: customers.length, invoices: sales.length }[clearDataKind]}</strong><span>Database</span><strong>{supabase ? 'Supabase' : 'Mode lokal'}</strong></div>{clearDataStep === 'verify' && <label className="delete-confirm-field">Ketik KOSONGKAN<input autoFocus value={clearDataText} onChange={(event) => setClearDataText(event.target.value)} placeholder="KOSONGKAN"/></label>}<div className="modal-actions"><button className="outline-button" disabled={clearDataLoading} onClick={() => { if (clearDataStep === 'verify') { setClearDataStep('review'); setClearDataText('') } else setClearDataKind(null) }}>{clearDataStep === 'verify' ? 'Kembali' : 'Batal'}</button>{clearDataStep === 'review' ? <button className="checkout-button delete-continue" onClick={() => setClearDataStep('verify')}>Lanjutkan</button> : <button className="checkout-button delete-final" disabled={clearDataLoading || clearDataText.trim() !== 'KOSONGKAN'} onClick={() => void clearOperationalData()}>{clearDataLoading ? 'Mengosongkan…' : 'Kosongkan permanen'}</button>}</div></section></div>}
      {invoiceToDelete && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !deleteInvoiceLoading) { setInvoiceToDelete(null); setDeleteInvoiceText(''); setDeleteInvoiceStep('review') } }}><section className="delete-invoice-dialog"><div className="delete-dialog-icon"><Trash2 size={21}/></div><h2>{deleteInvoiceStep === 'review' ? 'Hapus invoice?' : 'Konfirmasi penghapusan'}</h2><p>{deleteInvoiceStep === 'review' ? 'Invoice dan seluruh rincian barangnya akan dihapus permanen.' : 'Untuk memastikan, ketik nomor invoice persis seperti yang tertera.'}</p><div className="delete-invoice-summary"><span>Nomor invoice</span><strong>{invoiceToDelete.invoice_no}</strong><span>Pelanggan</span><strong>{invoiceToDelete.customer_name || 'Pelanggan umum'}</strong><span>Total</span><strong>{rupiah(invoiceToDelete.total)}</strong></div>{deleteInvoiceStep === 'verify' && <label className="delete-confirm-field">Ketik nomor invoice<input autoFocus value={deleteInvoiceText} onChange={(event) => setDeleteInvoiceText(event.target.value)} placeholder={invoiceToDelete.invoice_no}/></label>}<div className="modal-actions"><button className="outline-button" disabled={deleteInvoiceLoading} onClick={() => { if (deleteInvoiceStep === 'verify') { setDeleteInvoiceStep('review'); setDeleteInvoiceText('') } else setInvoiceToDelete(null) }}>{deleteInvoiceStep === 'verify' ? 'Kembali' : 'Batal'}</button>{deleteInvoiceStep === 'review' ? <button className="checkout-button delete-continue" onClick={() => setDeleteInvoiceStep('verify')}>Lanjutkan</button> : <button className="checkout-button delete-final" disabled={deleteInvoiceLoading || deleteInvoiceText.trim() !== invoiceToDelete.invoice_no} onClick={() => void deleteInvoice()}>{deleteInvoiceLoading ? 'Menghapus…' : 'Hapus permanen'}</button>}</div></section></div>}
      {invoiceEdit && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setInvoiceEdit(null) }}><form className="service-modal invoice-edit-modal" onSubmit={saveInvoiceEdit}><div className="modal-heading"><div className="service-modal-icon"><ReceiptText size={19}/></div><div><h2>Edit invoice</h2><p>{invoiceEdit.sale.invoice_no}</p></div><button type="button" onClick={() => setInvoiceEdit(null)} aria-label="Tutup"><X size={18}/></button></div><div className="form-grid"><label className="form-wide">Nama pelanggan<input value={invoiceEdit.sale.customer_name || ''} onChange={(event) => setInvoiceEdit((value) => value ? { ...value, sale: { ...value.sale, customer_name: event.target.value } } : value)}/></label><label className="form-wide">Nomor HP pelanggan<input type="tel" value={invoiceEdit.sale.customer_phone || ''} onChange={(event) => setInvoiceEdit((value) => value ? { ...value, sale: { ...value.sale, customer_phone: event.target.value } } : value)}/></label><label className="form-wide">Metode pembayaran<select value={invoiceEdit.sale.payment_method} onChange={(event) => setInvoiceEdit((value) => value ? { ...value, sale: { ...value.sale, payment_method: event.target.value } } : value)}>{['Tunai','QRIS','Transfer'].map((method) => <option key={method}>{method}</option>)}</select></label></div>{invoiceEdit.items.length > 0 && <div className="invoice-edit-lines"><strong>Rincian barang/service</strong>{invoiceEdit.items.map((item) => <div key={item.id}><span>{item.product_name}</span><label>Qty<input type="number" min="1" value={item.quantity} onChange={(event) => setInvoiceEdit((value) => value ? { ...value, items: value.items.map((line) => line.id === item.id ? { ...line, quantity: Math.max(1, Number(event.target.value) || 1) } : line) } : value)}/></label><label>Harga<input type="number" min="0" value={item.unit_price} onChange={(event) => setInvoiceEdit((value) => value ? { ...value, items: value.items.map((line) => line.id === item.id ? { ...line, unit_price: Math.max(0, Number(event.target.value) || 0) } : line) } : value)}/></label></div>)}<div className="invoice-edit-total">Total baru <strong>{rupiah(invoiceEdit.items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0))}</strong></div></div>}<div className="modal-actions"><button type="button" className="outline-button" onClick={() => setInvoiceEdit(null)}>Batal</button><button type="submit" className="checkout-button">Simpan perubahan</button></div></form></div>}
      {scanMode && <div className="modal-backdrop scanner-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setScanMode(null) }}><section className="scanner-modal"><div className="modal-heading"><div className="service-modal-icon"><ScanLine size={19}/></div><div><h2>Verifikasi QR keaslian invoice</h2><p>Arahkan kamera ke QR verifikasi pada invoice.</p></div><button type="button" onClick={() => setScanMode(null)} aria-label="Tutup pemindai"><X size={18}/></button></div><div className="scanner-video-frame"><video ref={scannerVideoRef} autoPlay muted playsInline/><span className="scanner-frame-guide"/></div><p className="scanner-hint">Izinkan akses kamera pada browser. Di HP, kamera belakang akan dipilih jika tersedia.</p><div className="modal-actions"><button className="outline-button" onClick={() => setScanMode(null)}>Batal</button></div></section></div>}
      {invoiceVerification && <div className="modal-backdrop scanner-backdrop"><section className={`scan-result-modal ${invoiceVerification.valid ? 'valid' : 'invalid'}`}><div className="modal-heading"><div className="service-modal-icon"><ScanLine size={19}/></div><div><h2>Hasil verifikasi invoice</h2><p>{invoiceVerification.valid ? 'Invoice ini terdaftar dan cocok dengan data RAP Computer.' : 'Invoice tidak dapat dinyatakan asli.'}</p></div><button type="button" onClick={() => setInvoiceVerification(null)} aria-label="Tutup hasil"><X size={18}/></button></div><div className="scan-result-status">{invoiceVerification.valid ? 'INVOICE ASLI DARI RAP COMPUTER' : 'INVOICE TIDAK VALID'}</div><dl><dt>No. invoice</dt><dd>{invoiceVerification.invoice}</dd>{invoiceVerification.customer && <><dt>Pelanggan</dt><dd>{invoiceVerification.customer}</dd></>}{invoiceVerification.date && <><dt>Tanggal</dt><dd>{new Date(invoiceVerification.date).toLocaleString('id-ID')}</dd></>}{invoiceVerification.payment && <><dt>Pembayaran</dt><dd>{invoiceVerification.payment}</dd></>}{invoiceVerification.total !== undefined && <><dt>Total tersimpan</dt><dd>{rupiah(invoiceVerification.total)}</dd></>}<dt>Keterangan</dt><dd>{invoiceVerification.details}</dd></dl><p className="scan-security-note">Pemeriksaan ini mencocokkan isi QR dengan data transaksi aplikasi. QR statis masih dapat disalin; ini bukan tanda tangan digital.</p><div className="modal-actions"><button className="checkout-button" onClick={() => setInvoiceVerification(null)}>Selesai</button></div></section></div>}
      {receipt && <div className="modal-backdrop receipt-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setReceipt(null) }}><section className="receipt-modal"><div className="invoice-screen-preview"><article className="receipt-paper invoice-a5"><table className="invoice-table invoice-document"><colgroup><col className="invoice-col-no"/><col className="invoice-col-name"/><col className="invoice-col-spec"/><col className="invoice-col-qty"/><col className="invoice-col-price"/><col className="invoice-col-total"/></colgroup><thead><tr><th colSpan={6} className="invoice-page-head"><header className="invoice-head"><div className="invoice-brand"><img src="/assets/invoice-logo-cropped.png" alt="Logo RAP Komputer"/><div className="invoice-contact"><span className="invoice-address">Jl. Simpang Permata No. 24 RT. 13 RW. 03 Desa Dirgahayu Kecamatan Pulau Laut Utara Kalimantan Selatan</span><span className="invoice-social"><svg className="social-instagram" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" className="social-icon-dot"/></svg>@rapkomputer</span><span className="invoice-social"><svg className="social-whatsapp" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.52 3.48A11.82 11.82 0 0 0 12.1 0C5.55 0 .22 5.33.22 11.88c0 2.1.55 4.15 1.6 5.96L.12 24l6.32-1.66a11.9 11.9 0 0 0 5.66 1.44h.01c6.55 0 11.88-5.33 11.88-11.88 0-3.17-1.23-6.15-3.47-8.42ZM12.1 21.75a9.9 9.9 0 0 1-5.04-1.38l-.36-.21-3.75.98 1-3.66-.24-.38a9.84 9.84 0 0 1-1.51-5.22c0-5.47 4.45-9.92 9.92-9.92a9.86 9.86 0 0 1 7.02 2.91 9.86 9.86 0 0 1 2.9 7.02c0 5.47-4.45 9.92-9.92 9.92Zm5.44-7.43c-.3-.15-1.77-.87-2.05-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.95 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.47-.89-.8-1.49-1.79-1.66-2.09-.18-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.38-.02-.53-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.08-.79.38-.27.3-1.04 1.02-1.04 2.49s1.07 2.89 1.22 3.09c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.5 1.69.64.71.23 1.36.2 1.87.12.57-.08 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.08-.13-.27-.2-.57-.35Z"/></svg>0821-7194-6048</span><span className="invoice-social"><i className="social-email">✉</i>rizaldianggaprayoga@gmail.com</span></div></div><div className="invoice-recipient"><h2>INVOICE</h2><p className="invoice-number">{receipt.invoice}{isReturnedStatus(receipt.status) && <span className="invoice-return-invalid-stamp">TIDAK VALID · RETUR BARANG</span>}</p><div><span>Tanggal</span><strong className="invoice-fill-line">{new Date(receipt.date).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })}</strong><span>Kepada</span><strong className="invoice-fill-line">{receipt.customer}</strong><span>Telepon</span><strong className="invoice-fill-line">{receipt.customerPhone || '—'}</strong></div></div></header></th></tr><tr><th>NO</th><th>NAMA BARANG</th><th>SPESIFIKASI</th><th>QTY</th><th>HARGA</th><th>TOTAL HARGA</th></tr></thead><tbody>{receipt.items.map((item, index) => <tr key={item.id}><td>{index + 1}</td><td>{item.name}</td><td>{item.specification || '—'}</td><td>{item.quantity}</td><td>{rupiah(item.price)}</td><td>{rupiah(item.quantity * item.price)}</td></tr>)}</tbody><tfoot><tr><td colSpan={6} className="invoice-page-footer"><div className="invoice-lower"><div className="invoice-payment-box"><strong>PEMBAYARAN</strong><span>Metode: {receipt.payment}</span><strong className="invoice-account-label">No. Rekening:</strong><span>BNI a.n Putri Rahmah <b>0442792718</b></span><span>QRIS a.n RAP Computer <b>0442792718</b></span><span>No. Invoice: {receipt.invoice}</span><InvoiceVerificationQr invoice={receipt.invoice} total={receipt.total} date={receipt.date}/></div><div className="invoice-signatures"><div><strong>HORMAT KAMI</strong><span>Putri Rahmah</span></div><img className="invoice-paid-watermark" src="/assets/invoice-paid-stamp.jpg" alt="LUNAS"/><div><strong>PEMBELI</strong><span>{receipt.customer}</span></div></div><div className="invoice-total-area"><div className="invoice-total-box">{Boolean(receipt.discount) && <><span>Diskon</span><strong>{rupiah(receipt.discount || 0)}</strong></>}<span>Total Order</span><strong>{rupiah(receipt.total)}</strong><span>Jumlah Bayar</span><strong>{rupiah(receipt.amountPaid ?? receipt.total)}</strong><span className="invoice-change">Kembalian</span><strong className="invoice-change">{rupiah(receipt.changeDue ?? 0)}</strong></div><div className="invoice-terms"><span>Dicetak pada {formatPrintedAt(receipt.printedAt || new Date().toISOString())} | {receipt.printCount ?? 0} x cetak</span><strong>Terimakasih sudah belanja di RAP COMPUTER</strong><span>Barang Yang Sudah Dibeli Tidak Dapat Di Batalkan</span><span>Barang tidak di ambil lebih dari 1 bulan</span><strong>BUKAN TANGGUNG JAWAB KAMI!!!</strong></div></div></div><footer className="invoice-footer">RAP KOMPUTER · Terima kasih telah berbelanja</footer></td></tr></tfoot></table></article></div><div className="invoice-print-pages"/><div className="modal-actions receipt-actions"><button className="outline-button" onClick={() => setReceipt(null)}>Tutup</button><button className="checkout-button" onClick={() => void printReceipt()}><span><CreditCard size={15}/> Cetak invoice A5</span></button></div></section></div>}
      {notice && <div className="toast"><span><Check size={16}/></span>{notice}<button onClick={() => setNotice('')}><X size={16}/></button></div>}
    </main>
  )
}

function StatCard({ title, value, change, icon, tone, detail }: { title: string; value: string; change?: string; icon: ReactNode; tone: string; detail: ReactNode }) {
  return <article className="stat-card"><div className={`stat-icon ${tone}`}>{icon}</div><span className="stat-title">{title}</span><strong className="stat-value">{value}</strong><div className="stat-detail">{change && <b className={change.startsWith('-') ? 'stat-trend-down' : ''}>{change.startsWith('-') ? <ArrowDownRight size={13}/> : <ArrowUpRight size={13}/>} {change}</b>}{detail}</div><div className="stat-spark"><svg viewBox="0 0 90 35" preserveAspectRatio="none"><path d="M0 28 C10 24, 13 27, 20 19 S34 27, 42 17 S53 20, 61 12 S73 18, 82 8 S88 10, 90 3"/></svg></div></article>
}
