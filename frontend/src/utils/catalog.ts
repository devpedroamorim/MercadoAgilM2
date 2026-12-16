// Rótulos exclusivamente do banco de demonstração (seeder oficial, commit 299bbea).
// Não são dados de autorização. Em outra base, desative/ajuste este mapa.
import type { Product } from '../types/market'
const demo = import.meta.env.VITE_DEMO_CATALOG === 'true'
const categories: Record<number,string> = {1:'Eletrônicos',2:'Livros',3:'Alimentos',4:'Vestuário',5:'Casa'}
const sellers: Record<number,string> = {1:'TechBahia',2:'Livraria Sol',3:'Empório Nordestino'}
const illustrations: Record<string,string> = {'mouse':'mouse','teclado mecânico':'keyboard','fone bluetooth':'headphones','livro de javascript':'javascript','livro de node.js':'node','café torrado 500g':'coffee','camiseta básica':'shirt','jarra térmica':'jug'}
export const categoryName = (id:number) => (demo ? categories[id] : undefined) || `Categoria ${id}`
export const sellerName = (id:number) => (demo ? sellers[id] : undefined) || `Loja ${id}`
export const productArt = (p:Product) => illustrations[p.name.trim().toLocaleLowerCase('pt-BR')] || 'package'
