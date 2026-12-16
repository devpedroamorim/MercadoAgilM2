import type { Session } from '../types/market'
export const SESSION_KEY = 'mercadoagil.session.v1'
export const SESSION_END = 'mercadoagil:session-end'
export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) { super(message); this.name = 'ApiError'; this.status = status }
}
export function readToken(token: string): Session | null {
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const part = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const data = JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, '='))) as Record<string, unknown>
    if (typeof data.sub !== 'string' || !data.sub.trim() || typeof data.exp !== 'number' || !Number.isInteger(data.exp) || data.exp * 1000 <= Date.now()) return null
    if (data.papel !== 'cliente' && data.papel !== 'vendedor' && data.papel !== 'admin') return null
    return { token, userId: data.sub, role: data.papel, exp: data.exp }
  } catch { return null }
}
export function readSession(): Session | null {
  try { return readToken(sessionStorage.getItem(SESSION_KEY) || '') } catch { return null }
}
export function endSession() {
  sessionStorage.removeItem(SESSION_KEY)
  window.dispatchEvent(new Event(SESSION_END))
}
export async function request<T>(path: string, method = 'GET', body?: unknown, authenticated = false): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const session = authenticated ? readSession() : null
  if (authenticated && !session) { endSession(); throw new ApiError('Sua sessão expirou. Entre novamente.', 401) }
  if (session) headers.Authorization = `Bearer ${session.token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  let response: Response
  try {
    response = await fetch(`${(import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '')}${path}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000),
    })
  } catch { throw new ApiError('Não foi possível conectar. Verifique sua conexão e consulte o estado da operação antes de tentar novamente.', 0) }
  let data: unknown
  try { data = await response.json() } catch { data = null }
  if (!response.ok) {
    if (response.status === 401 && authenticated && readSession()?.token === session?.token) endSession()
    const errors = data && typeof data === 'object' && 'erros' in data ? data.erros : null
    throw new ApiError(Array.isArray(errors) && errors.length ? errors.map(String).join(' · ') : `A API retornou HTTP ${response.status}.`, response.status)
  }
  if (data === null) throw new ApiError('Resposta inesperada da API. Verifique o endereço configurado.', response.status)
  return data as T
}
