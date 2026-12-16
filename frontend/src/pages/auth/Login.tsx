import { useState } from 'react'
import type { FormEvent } from 'react'
import { isAxiosError } from 'axios'
import {
  ShoppingBag,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowRight,
  CheckCircle,
} from 'lucide-react'
import { login } from '../../services/auth.service'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mostrarSenha, setMostrarSenha] = useState(false)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState('')
  const [sucesso, setSucesso] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setErro('')
    setSucesso(false)
    setCarregando(true)

    try {
      const resposta = await login({
        email: email.trim(),
        password,
      })

      if (!resposta.token) {
        throw new Error('Token não recebido.')
      }

      setSucesso(true)
      setPassword('')
    } catch (error) {
      if (isAxiosError(error)) {
        const mensagens = error.response?.data?.erros

        setErro(
          Array.isArray(mensagens)
            ? mensagens.join(' ')
            : 'Não foi possível conectar à API.',
        )
      } else {
        setErro('Não foi possível realizar o login.')
      }
    } finally {
      setCarregando(false)
    }
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-2">

      <section className="hidden flex-col justify-between bg-slate-950 p-12 text-white lg:flex">

        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-emerald-500 p-3">
            <ShoppingBag size={28} />
          </div>

          <h1 className="text-2xl font-bold">
            MercadoÁgil
          </h1>
        </div>

        <div className="max-w-lg">
          <span className="text-sm font-semibold tracking-widest text-emerald-400">
            MARKETPLACE INTELIGENTE
          </span>

          <h2 className="mt-5 text-5xl font-bold leading-tight">
            Conectando pessoas e negócios.
          </h2>

          <p className="mt-6 text-lg text-slate-400">
            Uma plataforma integrada para clientes,
            vendedores e administradores.
          </p>

          <div className="mt-10 space-y-5">
            {[
              'Compras simplificadas',
              'Gestão inteligente de produtos',
              'Indicadores financeiros',
              'Segurança e controle de acesso',
            ].map((item) => (
              <div key={item} className="flex items-center gap-3">
                <CheckCircle
                  size={20}
                  className="text-emerald-400"
                />

                <span className="text-slate-200">
                  {item}
                </span>
              </div>
            ))}
          </div>
        </div>

        <p className="text-sm text-slate-500">
          MercadoÁgil — Módulo 2 | PdA
        </p>

      </section>

      <section className="flex items-center justify-center bg-white p-6 sm:p-12">

        <div className="w-full max-w-md">

          <div className="mb-10">
            <div className="mb-6 inline-flex rounded-xl bg-emerald-100 p-4 text-emerald-700">
              <ShoppingBag size={30} />
            </div>

            <h2 className="text-3xl font-bold text-slate-900">
              Bem-vindo!
            </h2>

            <p className="mt-2 text-slate-500">
              Acesse sua conta no MercadoÁgil.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">

            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-medium"
              >
                E-mail
              </label>

              <div className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 focus-within:border-emerald-500">
                <Mail size={20} className="text-slate-400" />

                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="seu@email.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  className="w-full bg-transparent py-4 outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-medium"
              >
                Senha
              </label>

              <div className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 focus-within:border-emerald-500">

                <Lock size={20} className="text-slate-400" />

                <input
                  id="password"
                  type={mostrarSenha ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Digite sua senha"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  className="w-full bg-transparent py-4 outline-none"
                />

                <button
                  type="button"
                  aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
                  onClick={() => setMostrarSenha(!mostrarSenha)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  {mostrarSenha
                    ? <EyeOff size={20} />
                    : <Eye size={20} />}
                </button>
              </div>
            </div>

            {erro && (
              <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
                {erro}
              </div>
            )}

            {sucesso && (
              <div role="status" className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700">
                Autenticação realizada com sucesso!
              </div>
            )}

            <button
              type="submit"
              disabled={carregando}
              className="flex w-full items-center justify-center gap-3 rounded-xl bg-emerald-600 py-4 font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {carregando ? 'Autenticando...' : 'Entrar na plataforma'}

              {!carregando && <ArrowRight size={20} />}
            </button>

          </form>

          <div className="mt-8 flex items-center justify-center gap-2 text-sm text-slate-500">
            <ShieldCheck size={18} />
            Acesso protegido
          </div>

        </div>

      </section>

    </main>
  )
}