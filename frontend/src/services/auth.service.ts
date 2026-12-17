import { request } from './api'
import type { Registration, Role } from '../types/market'
export function login(dados: { email: string; password: string }) { return request<{ token: string }>('/auth/login', 'POST', dados) }
export function register(dados: Registration) { return request<{ id: number; email: string; role: Role }>('/auth/registro', 'POST', dados) }
