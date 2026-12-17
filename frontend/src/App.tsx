import { BrowserRouter, Navigate, Route, Routes, Outlet } from 'react-router-dom'
import { AuthProvider } from './contexts/Auth'
import { useAuth, homeFor } from './contexts/AuthContext'
import { CartProvider } from './contexts/Cart'
import { Layout } from './components/Layout'
import { AuthPage } from './pages/AuthPages'
import { Catalog, CartPage, ProductPage } from './pages/Customer'
import { Orders, OrderPage } from './pages/Orders'
import { SellerProducts, SellerPayouts } from './pages/Seller'
import { Dashboard, Coupons } from './pages/Admin'
import type { Role } from './types/market'
function Guard({ roles }: { roles: Role[] }) {
  const { session }=useAuth()
  if (!session) return <Navigate to="/login" replace/>
  if (!roles.includes(session.role)) return <Navigate to={homeFor(session.role)} replace/>
  return <Outlet/>
}
function Home() { const { session }=useAuth();return <Navigate to={session?homeFor(session.role):'/login'} replace/> }
function AppRoutes() {
  const { session }=useAuth()
  return <CartProvider key={session ? `${session.role}:${session.userId}` : 'guest'}><Routes><Route path="/" element={<Home/>}/><Route path="/login" element={<AuthPage key="login"/>}/><Route path="/cadastro" element={<AuthPage key="registration" registration/>}/><Route element={<Layout/>}><Route path="/catalogo" element={<Catalog/>}/><Route path="/produtos/:id" element={<ProductPage/>}/><Route element={<Guard roles={['cliente']}/>}><Route path="/carrinho" element={<CartPage/>}/></Route><Route element={<Guard roles={['cliente','admin']}/>}><Route path="/pedidos" element={<Orders/>}/><Route path="/pedidos/:id" element={<OrderPage/>}/></Route><Route element={<Guard roles={['vendedor']}/>}><Route path="/vendedor" element={<SellerProducts/>}/><Route path="/repasses" element={<SellerPayouts/>}/></Route><Route element={<Guard roles={['admin']}/>}><Route path="/admin" element={<Dashboard/>}/><Route path="/cupons" element={<Coupons/>}/></Route></Route><Route path="*" element={<Home/>}/></Routes></CartProvider>
}
export default function App() { return <BrowserRouter><AuthProvider><AppRoutes/></AuthProvider></BrowserRouter> }
