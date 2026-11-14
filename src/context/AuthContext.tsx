import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { auth, currentUser, db, eq, onAuthChange, type AuthUser } from '../lib/api'

export type Role = 'customer' | 'atendente' | 'gerente' | 'admin'

export interface Profile {
  id: string
  email: string | null
  full_name: string | null
  phone: string | null
  cpf: string | null
  role: Role
  marketing_opt_in: boolean
  created_at: string
}

export interface AppNotification {
  id: number
  title: string
  body: string | null
  link: string | null
  read_at: string | null
  created_at: string
}

interface AuthValue {
  user: AuthUser | null
  profile: Profile | null
  loading: boolean
  isStaff: boolean
  isManager: boolean
  isAdmin: boolean
  notifications: AppNotification[]
  unread: number
  refreshProfile: () => Promise<void>
  refreshNotifications: () => Promise<void>
  markAllRead: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

export const ROLE_LABEL: Record<Role, string> = {
  customer: 'Cliente',
  atendente: 'Atendente',
  gerente: 'Gerente',
  admin: 'Administrador',
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(currentUser)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(!!currentUser())
  const [notifications, setNotifications] = useState<AppNotification[]>([])

  useEffect(() => onAuthChange(setUser), [])

  const refreshProfile = useCallback(async () => {
    const u = currentUser()
    if (!u) {
      setProfile(null)
      return
    }
    try {
      const { rows } = await db.select<Profile>('profiles', `select=*&${eq('id', u.id)}`)
      setProfile(rows[0] ?? null)
    } catch {
      /* sem rede: mantém o que tinha */
    }
  }, [])

  const refreshNotifications = useCallback(async () => {
    if (!currentUser()) {
      setNotifications([])
      return
    }
    try {
      const { rows } = await db.select<AppNotification>('notifications', 'select=*&order=created_at.desc&limit=30')
      setNotifications(rows)
    } catch {
      /* ignore */
    }
  }, [])

  const markAllRead = useCallback(async () => {
    if (!currentUser()) return
    const now = new Date().toISOString()
    setNotifications((list) => list.map((n) => (n.read_at ? n : { ...n, read_at: now })))
    try {
      await db.update('notifications', 'read_at=is.null', { read_at: now })
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    let alive = true
    if (!user) {
      setProfile(null)
      setNotifications([])
      setLoading(false)
      return
    }
    setLoading(true)
    Promise.all([refreshProfile(), refreshNotifications()]).finally(() => alive && setLoading(false))
    const t = window.setInterval(refreshNotifications, 90_000)
    return () => {
      alive = false
      window.clearInterval(t)
    }
  }, [user?.id, refreshProfile, refreshNotifications])

  const role = profile?.role ?? 'customer'
  const value = useMemo<AuthValue>(
    () => ({
      user,
      profile,
      loading,
      isStaff: role !== 'customer',
      isManager: role === 'gerente' || role === 'admin',
      isAdmin: role === 'admin',
      notifications,
      unread: notifications.filter((n) => !n.read_at).length,
      refreshProfile,
      refreshNotifications,
      markAllRead,
      signOut: auth.signOut,
    }),
    [user, profile, loading, role, notifications, refreshProfile, refreshNotifications, markAllRead],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => {
  const v = useContext(AuthContext)
  if (!v) throw new Error('AuthProvider ausente')
  return v
}
