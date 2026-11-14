import { MEDIA_BUCKET, SUPABASE_ANON_KEY, SUPABASE_URL } from '../config/env'

/* =====================================================================
   Cliente mínimo do Supabase (REST + Auth + Storage) sem dependências.
   ===================================================================== */

export class ApiError extends Error {
  status: number
  code?: string
  constructor(message: string, status: number, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export interface AuthUser {
  id: string
  email: string
  email_confirmed_at?: string | null
  user_metadata?: Record<string, unknown>
}

interface Session {
  access_token: string
  refresh_token: string
  expires_at: number
  user: AuthUser
}

const SESSION_KEY = 'techcell:session'
const listeners = new Set<(u: AuthUser | null) => void>()

const loadSession = (): Session | null => {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

let session: Session | null = loadSession()

const setSession = (s: Session | null) => {
  session = s
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s))
    else localStorage.removeItem(SESSION_KEY)
  } catch {
    /* modo privado: a sessão vale só até fechar a aba */
  }
  listeners.forEach((fn) => fn(s?.user ?? null))
}

export const currentUser = () => session?.user ?? null
export const onAuthChange = (fn: (u: AuthUser | null) => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/* ---------- mensagens em português ---------- */
const TRANSLATIONS: [RegExp, string][] = [
  [/invalid login credentials/i, 'E-mail ou senha incorretos.'],
  [/email not confirmed/i, 'Confirme seu e-mail pelo link que enviamos antes de entrar.'],
  [/user already registered|already been registered/i, 'Já existe uma conta com este e-mail. Entre ou recupere a senha.'],
  [/password should be at least (\d+)/i, 'A senha precisa ter pelo menos $1 caracteres.'],
  [/weak.?password|password is too weak/i, 'Escolha uma senha mais forte, com letras e números.'],
  [/same.?password|different from the old/i, 'A nova senha precisa ser diferente da atual.'],
  [/for security purposes, you can only request this after (\d+)/i, 'Por segurança, aguarde $1 segundos e tente de novo.'],
  [/rate limit/i, 'Muitas tentativas em pouco tempo. Aguarde alguns minutos.'],
  [/unable to validate email|invalid email|email address .* is invalid/i, 'Digite um e-mail válido.'],
  [/jwt expired|invalid jwt|token is expired/i, 'Sua sessão expirou. Entre de novo.'],
  [/permission denied|row-level security|violates row-level/i, 'Você não tem permissão para fazer isso.'],
  [/duplicate key value/i, 'Já existe um registro com esses dados.'],
  [/violates foreign key/i, 'Este registro está ligado a outros dados e não pode ser removido. Desative em vez de excluir.'],
  [/violates check constraint/i, 'Algum campo tem um valor fora do permitido. Revise e tente de novo.'],
  [/signups not allowed/i, 'O cadastro de novas contas está desativado no momento.'],
]
const translate = (msg: string) => {
  for (const [re, pt] of TRANSLATIONS) {
    const m = msg.match(re)
    if (m) return pt.replace('$1', m[1] ?? '')
  }
  return msg
}

const OFFLINE = 'Sem conexão com o servidor. Confira sua internet e tente de novo.'

/* ---------- sessão ---------- */
let refreshing: Promise<void> | null = null

async function refreshSession() {
  if (!session) return
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
          method: 'POST',
          headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: session!.refresh_token }),
        })
        if (res.ok) setSession(toSession(await res.json()))
        else if (res.status >= 400 && res.status < 500) setSession(null)
      } catch {
        /* sem rede: mantém a sessão e tenta depois */
      } finally {
        refreshing = null
      }
    })()
  }
  return refreshing
}

const toSession = (d: { access_token: string; refresh_token: string; expires_in?: number; expires_at?: number; user: AuthUser }): Session => ({
  access_token: d.access_token,
  refresh_token: d.refresh_token,
  expires_at: d.expires_at ?? Math.floor(Date.now() / 1000) + (d.expires_in ?? 3600),
  user: d.user,
})

async function bearer() {
  if (session && session.expires_at - Date.now() / 1000 < 60) await refreshSession()
  return session?.access_token ?? SUPABASE_ANON_KEY
}

/* ---------- requisição base ---------- */
interface ReqOptions extends RequestInit {
  noAuth?: boolean
}

async function request<T>(path: string, init: ReqOptions = {}): Promise<{ data: T; res: Response }> {
  const headers: Record<string, string> = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${init.noAuth ? SUPABASE_ANON_KEY : await bearer()}`,
    ...(init.body && !(init.body instanceof Blob) ? { 'Content-Type': 'application/json' } : {}),
    ...((init.headers as Record<string, string>) ?? {}),
  }
  let res: Response
  try {
    res = await fetch(SUPABASE_URL + path, { ...init, headers })
  } catch {
    throw new ApiError(OFFLINE, 0)
  }
  if (res.status === 401 && session && !init.noAuth) {
    await refreshSession()
    if (session) return request<T>(path, { ...init, headers: init.headers })
  }
  const text = await res.text()
  let data: unknown = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = text
  }
  if (!res.ok) {
    const d = (data ?? {}) as Record<string, string>
    const raw = d.message || d.msg || d.error_description || d.error || `Erro ${res.status}`
    throw new ApiError(translate(String(raw)), res.status, d.code || d.error_code)
  }
  return { data: data as T, res }
}

/* ---------- RPC e tabelas ---------- */
export async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data } = await request<T>(`/rest/v1/rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) })
  return data
}

export interface SelectResult<T> {
  rows: T[]
  count: number | null
}

export const db = {
  async select<T = Record<string, unknown>>(table: string, query = '', opts: { count?: boolean; range?: [number, number] } = {}) {
    const headers: Record<string, string> = {}
    if (opts.count) headers.Prefer = 'count=exact'
    if (opts.range) {
      headers['Range-Unit'] = 'items'
      headers.Range = `${opts.range[0]}-${opts.range[1]}`
    }
    const { data, res } = await request<T[]>(`/rest/v1/${table}${query ? `?${query}` : ''}`, { headers })
    const cr = res.headers.get('content-range')
    const count = cr && cr.includes('/') && cr.split('/')[1] !== '*' ? Number(cr.split('/')[1]) : null
    return { rows: data ?? [], count } as SelectResult<T>
  },
  async insert<T = Record<string, unknown>>(table: string, rows: object | object[], opts: { upsert?: boolean; onConflict?: string } = {}) {
    const prefer = ['return=representation']
    if (opts.upsert) prefer.push('resolution=merge-duplicates')
    const q = opts.onConflict ? `?on_conflict=${opts.onConflict}` : ''
    const { data } = await request<T[]>(`/rest/v1/${table}${q}`, {
      method: 'POST',
      headers: { Prefer: prefer.join(',') },
      body: JSON.stringify(rows),
    })
    return data ?? []
  },
  async update<T = Record<string, unknown>>(table: string, filter: string, patch: object) {
    const { data } = await request<T[]>(`/rest/v1/${table}?${filter}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(patch),
    })
    return data ?? []
  },
  async remove(table: string, filter: string) {
    await request(`/rest/v1/${table}?${filter}`, { method: 'DELETE' })
  },
}

/** Monta filtros PostgREST com valores escapados */
export const eq = (col: string, v: string | number | boolean) => `${col}=eq.${encodeURIComponent(String(v))}`
export const ilike = (col: string, v: string) => `${col}=ilike.${encodeURIComponent(`*${v.replace(/[*,()]/g, ' ')}*`)}`

/* ---------- autenticação ---------- */
const authRedirect = (path = '/conta') => {
  if (location.protocol === 'file:') return undefined
  return `${location.origin}${path}`
}

export const auth = {
  async signIn(email: string, password: string) {
    const { data } = await request<Parameters<typeof toSession>[0]>(`/auth/v1/token?grant_type=password`, {
      method: 'POST',
      noAuth: true,
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    })
    setSession(toSession(data))
    return data.user
  },
  /** Devolve true se a conta já está ativa, false se precisa confirmar o e-mail */
  async signUp(input: { email: string; password: string; name: string; phone: string; marketing: boolean }) {
    const redirect = authRedirect('/conta')
    const { data } = await request<Record<string, unknown>>(
      `/auth/v1/signup${redirect ? `?redirect_to=${encodeURIComponent(redirect)}` : ''}`,
      {
        method: 'POST',
        noAuth: true,
        body: JSON.stringify({
          email: input.email.trim().toLowerCase(),
          password: input.password,
          data: { full_name: input.name.trim(), phone: input.phone.replace(/\D/g, ''), marketing_opt_in: input.marketing },
        }),
      },
    )
    if (data && typeof data.access_token === 'string') {
      setSession(toSession(data as unknown as Parameters<typeof toSession>[0]))
      return true
    }
    return false
  },
  async recover(email: string) {
    const redirect = authRedirect('/conta/nova-senha')
    await request(`/auth/v1/recover${redirect ? `?redirect_to=${encodeURIComponent(redirect)}` : ''}`, {
      method: 'POST',
      noAuth: true,
      body: JSON.stringify({ email: email.trim().toLowerCase() }),
    })
  },
  async updatePassword(password: string) {
    const { data } = await request<AuthUser>(`/auth/v1/user`, { method: 'PUT', body: JSON.stringify({ password }) })
    if (session) setSession({ ...session, user: data })
  },
  async signOut() {
    try {
      if (session) await request(`/auth/v1/logout`, { method: 'POST' })
    } catch {
      /* encerra localmente mesmo sem rede */
    }
    setSession(null)
  },
  /**
   * Links de confirmação e de nova senha voltam com #access_token=...
   * Lê o token, guarda a sessão e devolve o tipo do link.
   */
  async consumeRedirect(): Promise<{ type: string | null; error: string | null }> {
    const h = location.hash.startsWith('#') ? location.hash.slice(1) : ''
    if (!/access_token=|error_description=/.test(h)) return { type: null, error: null }
    const p = new URLSearchParams(h.replace(/^\//, ''))
    history.replaceState(null, '', location.pathname + location.search)
    if (p.get('error_description')) {
      const err = p.get('error_description')!.replace(/\+/g, ' ')
      return { type: 'error', error: /expired|invalid/i.test(err) ? 'Este link expirou ou já foi usado. Peça um novo.' : err }
    }
    const access = p.get('access_token')!
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${access}` } })
      const user = (await res.json()) as AuthUser
      setSession({
        access_token: access,
        refresh_token: p.get('refresh_token') ?? '',
        expires_at: Number(p.get('expires_at')) || Math.floor(Date.now() / 1000) + Number(p.get('expires_in') || 3600),
        user,
      })
      return { type: p.get('type'), error: null }
    } catch {
      return { type: 'error', error: OFFLINE }
    }
  },
}

/* ---------- arquivos (fotos de produtos, banners e avaliações) ---------- */
export const storage = {
  publicUrl: (path: string) => `${SUPABASE_URL}/storage/v1/object/public/${MEDIA_BUCKET}/${path}`,
  async upload(folder: string, file: File) {
    if (file.size > 5 * 1024 * 1024) throw new ApiError('A imagem passa de 5 MB. Reduza o tamanho e envie de novo.', 413)
    if (!/^image\/(jpeg|png|webp|avif)$|^video\/mp4$/.test(file.type)) throw new ApiError('Envie JPG, PNG, WebP, AVIF ou MP4.', 415)
    const ext = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
    const path = `${folder}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`
    await request(`/storage/v1/object/${MEDIA_BUCKET}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': file.type, 'x-upsert': 'true', 'cache-control': '31536000' },
      body: file,
    })
    return storage.publicUrl(path)
  },
}

export const isOnlineError = (e: unknown) => e instanceof ApiError && e.status === 0
export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Algo deu errado. Tente de novo.')
