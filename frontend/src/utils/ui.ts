import { useEffect, useState, useRef } from 'react'
export const money = (n: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
    n,
  )
export const number = (n: number) => new Intl.NumberFormat('pt-BR').format(n)
export const dateTime = (value: string) =>
  new Date(value).toLocaleString('pt-BR')
export const errorText = (e: unknown) =>
  e instanceof Error ? e.message : 'Ocorreu um erro inesperado.'
export function useResource<T>(loader: () => Promise<T>) {
  const [revision, setRevision] = useState(0)
  type Result = {
    loader: typeof loader
    revision: number
    data: T | null
    error: string
  }
  const [result, setResult] = useState<Result | null>(null)
  const active =
    result?.loader === loader && result.revision === revision ? result : null
  useEffect(() => {
    let current = true
    async function load() {
      try {
        const data = await loader()
        if (current) setResult({ loader, revision, data, error: '' })
      } catch (error) {
        if (current)
          setResult({ loader, revision, data: null, error: errorText(error) })
      }
    }
    void load()
    return () => {
      current = false
    }
  }, [loader, revision])
  return {
    data: active?.data ?? null,
    error: active?.error ?? '',
    loading: !active,
    setData: (data: T) =>
      setResult((previous) =>
        previous?.loader === loader && previous.revision === revision
          ? { ...previous, data, error: '' }
          : previous,
      ),
    reload: () => setRevision((n) => n + 1),
  }
}
export function useAction() {
  const [busy, setBusy] = useState(false)
  const locked = useRef(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  async function run<T>(
    action: () => Promise<T>,
    message = '',
  ): Promise<T | undefined> {
    if (locked.current) return undefined
    locked.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await action()
      setNotice(message)
      return result
    } catch (e) {
      setError(errorText(e))
      return undefined
    } finally {
      locked.current = false
      setBusy(false)
    }
  }
  return {
    busy,
    error,
    notice,
    run,
    clear: () => {
      setError('')
      setNotice('')
    },
  }
}
