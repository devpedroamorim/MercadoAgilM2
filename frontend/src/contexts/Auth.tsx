import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '../types/market'
import { readSession, readToken, SESSION_KEY, SESSION_END, endSession } from '../services/api'
import { login } from '../services/auth.service'
type Auth = { session: Session | null; signIn: (email: string, password: string) => Promise<Session>; signOut: () => void }
const Context = createContext<Auth | null>(null)
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(readSession)
  useEffect(() => {
    const clear = () => setSession(null)
    window.addEventListener(SESSION_END, clear)
    return () => window.removeEventListener(SESSION_END, clear)
  }, [])
  useEffect(() => {
    if (!session) return
    const timer = window.setTimeout(endSession, Math.max(0, session.exp * 1000 - Date.now()))
    return () => window.clearTimeout(timer)
  }, [session])
  async function signIn(email: string, password: string) {
    const result = await login({ email, password })
    const next = readToken(result.token)
    if (!next) throw new Error('O servidor retornou um token inválido ou expirado.')
    sessionStorage.setItem(SESSION_KEY, next.token)
    setSession(next)
    return next
  }
  return <Context.Provider value={{ session, signIn, signOut: endSession }}>{children}</Context.Provider>
}
export function useAuth() { const value = useContext(Context); if (!value) throw new Error('AuthProvider ausente'); return value }
export const homeFor = (role: Session['role']) => role === 'admin' ? '/admin' : role === 'vendedor' ? '/vendedor' : '/catalogo'
