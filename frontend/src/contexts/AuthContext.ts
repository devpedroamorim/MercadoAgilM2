import { createContext, useContext } from 'react'
import type { Session } from '../types/market'
type Auth = {
  session: Session | null
  signIn: (email: string, password: string) => Promise<Session>
  signOut: () => void
}
export const Context = createContext<Auth | null>(null)
export function useAuth() {
  const value = useContext(Context)
  if (!value) throw new Error('AuthProvider ausente')
  return value
}
export const homeFor = (role: Session['role']) =>
  role === 'admin' ? '/admin' : role === 'vendedor' ? '/vendedor' : '/catalogo'
