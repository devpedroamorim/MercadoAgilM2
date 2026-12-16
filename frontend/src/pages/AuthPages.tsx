import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useNavigate, useLocation } from 'react-router-dom'
import { Brand, Field, Feedback } from '../components/UI'
import { useAuth, homeFor } from '../contexts/AuthContext'
import { register } from '../services/auth.service'
import { useAction } from '../utils/ui'
const states = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ')
export function AuthPage({ registration = false }: { registration?: boolean }) {
  const auth = useAuth(); const navigate = useNavigate(); const location = useLocation(); const action = useAction()
  const [role, setRole] = useState<'cliente' | 'vendedor'>('cliente')
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [show, setShow] = useState(false)
  const [name, setName] = useState(''); const [doc, setDoc] = useState(''); const [state, setState] = useState('BA')
  if (auth.session) return <Navigate to={homeFor(auth.session.role)} replace />
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    await action.run(async () => {
      if (registration) {
        const common = { email: email.trim(), password }
        await register(role === 'cliente' ? { ...common, role, name: name.trim(), cpf: doc.replace(/\D/g, ''), state } : { ...common, role, store_name: name.trim(), cnpj: doc.replace(/\D/g, '') })
        setPassword(''); navigate('/login', { replace: true, state: { registered: true } })
      } else {
        const session = await auth.signIn(email.trim(), password)
        setPassword(''); navigate(homeFor(session.role), { replace: true })
      }
      return true
    })
  }
  return <main className="auth-screen"><section className="auth-story"><Brand/><div className="auth-copy"><span className="eyebrow">MARKETPLACE INTELIGENTE</span><h1>Conectando pessoas <em>e negócios.</em></h1><p>Compre, venda e acompanhe resultados em uma plataforma integrada.</p><div className="feature-list"><span>✓ Compras simplificadas</span><span>✓ Controle de estoque</span><span>✓ Indicadores financeiros</span><span>✓ Acesso por perfil</span></div></div><small>MercadoÁgil · Projeto acadêmico M2 · PdA</small></section><section className="auth-form"><div className="auth-card"><Brand/><span className="eyebrow">{registration ? 'NOVA CONTA' : 'ACESSO À PLATAFORMA'}</span><h2>{registration ? 'Crie sua conta' : 'Bem-vindo de volta.'}</h2><p>{registration ? 'Escolha como você quer usar o marketplace.' : 'Entre com sua conta do MercadoÁgil.'}</p><form onSubmit={submit} className="form-stack">
  {registration && <><Field label="Perfil"><select value={role} onChange={e => { setRole(e.target.value as 'cliente' | 'vendedor'); setDoc(''); setName('') }}><option value="cliente">Cliente</option><option value="vendedor">Vendedor</option></select></Field><Field label={role === 'cliente' ? 'Nome completo' : 'Nome da loja'}><input value={name} onChange={e => setName(e.target.value)} required minLength={role === 'cliente' ? 3 : 2}/></Field><Field label={role === 'cliente' ? 'CPF' : 'CNPJ'}><input value={doc} onChange={e => setDoc(e.target.value)} required inputMode="numeric" placeholder={role === 'cliente' ? '11 dígitos' : '14 dígitos'}/></Field>{role === 'cliente' && <Field label="Estado de entrega"><select value={state} onChange={e => setState(e.target.value)}>{states.map(uf => <option key={uf}>{uf}</option>)}</select></Field>}</>}
  <Field label="E-mail"><input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="seu@email.com" required/></Field>
  <Field label="Senha"><div className="password-field"><input type={show ? 'text' : 'password'} autoComplete={registration ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} required minLength={registration ? 8 : 1}/><button type="button" className="text-button" onClick={() => setShow(s => !s)}>{show ? 'Ocultar' : 'Mostrar'}</button></div></Field>
  <Feedback error={action.error} notice={!registration && location.state?.registered ? "Conta criada. Entre com seu e-mail e senha." : undefined}/><button className="btn primary" disabled={action.busy}>{action.busy ? 'Aguarde…' : registration ? 'Criar conta' : 'Entrar na plataforma →'}</button></form><div className="auth-links">{registration ? <Link to="/login">Já tenho conta</Link> : <Link to="/cadastro">Criar uma conta</Link>}<Link to="/catalogo">Ver catálogo público</Link></div><small className="muted">Acesso protegido por JWT. Administradores são cadastrados no servidor.</small></div></section></main>
}
