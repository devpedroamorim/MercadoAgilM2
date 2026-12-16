import { NavLink, Link, Outlet, useNavigate } from 'react-router-dom'
import { useAuth, homeFor } from '../contexts/AuthContext'
import { useCart } from '../contexts/CartContext'
import { Brand } from './UI'
export function Layout() {
  const { session, signOut } = useAuth();const cart=useCart();const navigate=useNavigate()
  const customer=!session||session.role==='cliente';const role=session?.role==='admin'?'Administrador':session?.role==='vendedor'?'Vendedor':'Cliente'
  const logout=()=>{cart.clear();signOut();navigate('/login',{replace:true})}
  const links=session?.role==='vendedor'?[['/vendedor','Meus produtos'],['/repasses','Meus repasses'],['/catalogo','Catálogo']]:[['/admin','Visão geral'],['/cupons','Cupons'],['/pedidos','Pedidos'],['/catalogo','Catálogo']]
  if(customer)return <div className="shop-shell"><header className="shop-header"><div className="shop-header-inner"><Link to="/catalogo"><Brand/></Link><nav aria-label="Menu da loja"><NavLink to="/catalogo">Catálogo</NavLink>{session&&<><NavLink to="/pedidos">Minhas compras</NavLink><NavLink className="shop-cart-link" to="/carrinho">Carrinho <span>{cart.count}</span></NavLink></>}</nav><div className="top-actions">{session?<button className="btn secondary small" onClick={logout}>Sair</button>:<Link className="btn primary small" to="/login">Entrar</Link>}</div></div></header><main className="content shop-content"><Outlet/></main><footer className="footer shop-footer"><Brand/><span>MercadoÁgil · Projeto acadêmico PdA</span></footer></div>
  if (!session) return null
  return <div className="app-shell"><aside className="sidebar"><Link to={homeFor(session.role)}><Brand/></Link><span className="side-label">{session.role==='admin'?'PORTAL ADMINISTRATIVO':'PORTAL DO VENDEDOR'}</span><nav aria-label="Menu principal">{links.map(([to,label])=><NavLink key={to} to={to} end={to==='/admin'}>{label}<span aria-hidden="true">›</span></NavLink>)}</nav><div className="sidebar-bottom"><small>MercadoÁgil M2</small><small>Projeto PdA</small></div></aside><div className="main-area"><header className="topbar"><span className="topbar-title">{session.role==='admin'?'Gestão do marketplace':'Gestão da loja'}</span><div className="top-actions"><span className="role-pill">{role}</span><button className="btn secondary small" onClick={logout}>Sair</button></div></header><main className="content"><Outlet/></main><footer className="footer">MercadoÁgil M2 · Projeto PdA</footer></div></div>
}
