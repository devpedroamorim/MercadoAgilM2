import { useEffect, useState, useRef } from 'react'
export const money = (n: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n)
export const number = (n: number) => new Intl.NumberFormat('pt-BR').format(n)
export const dateTime = (value: string) => new Date(value).toLocaleString('pt-BR')
export const errorText = (e: unknown) => e instanceof Error ? e.message : 'Ocorreu um erro inesperado.'
export function useResource<T>(loader: () => Promise<T>) {
  const [revision, setRevision] = useState(0)
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let current = true
    setLoading(true); setError(''); setData(null)
    loader().then(value => { if (current) setData(value) }).catch(e => { if (current) setError(errorText(e)) }).finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [loader, revision])
  return { data, error, loading, setData, reload: () => { setLoading(true); setRevision(n => n + 1) } }
}
export function useAction() {
  const [busy, setBusy] = useState(false)
  const locked = useRef(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  async function run<T>(action: () => Promise<T>, message = ''): Promise<T | undefined> {
    if (locked.current) return undefined
    locked.current = true
    setBusy(true); setError(''); setNotice('')
    try { const result = await action(); setNotice(message); return result } catch (e) { setError(errorText(e)); return undefined } finally { locked.current = false; setBusy(false) }
  }
  return { busy, error, notice, run, clear: () => { setError(''); setNotice('') } }
}
