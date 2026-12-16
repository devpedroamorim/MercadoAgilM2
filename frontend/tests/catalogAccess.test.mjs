import assert from 'node:assert/strict'
import test from 'node:test'
import { createCatalogAccess } from '../src/services/catalogAccess.ts'

function fixture({ empty=false, error=false, mismatch=false }={}) {
  const a={id:11, seller_id:21, name:'Mouse', category_id:1, price:100, stock:3, version:1}
  const b={id:12, seller_id:22, name:'Livro', category_id:2, price:70, stock:5, version:1}
  const calls=[]
  const api={
    products: async()=>{calls.push('public-list');return [a,b]},
    product: async(id)=>{calls.push('public-detail');return id===11?a:b},
    myProducts: async()=>{
      calls.push('private-list')
      if(error)throw new Error('API indisponível')
      return {seller_id:21,store_name:'Loja A',products:empty?[]:mismatch?[a,b]:[a]}
    },
    myProduct: async(id)=>{calls.push('private-detail');if(id!==11)throw new Error('403');return a},
  }
  return { access:createCatalogAccess(api), calls, a,b }
}
test('Vendedor consulta somente o catálogo privado e o nome real da loja',async()=>{
  const {access,calls,a}=fixture()
  assert.deepEqual(await access.listFor('vendedor')(),{products:[a],storeName:'Loja A'})
  assert.deepEqual(calls,['private-list'])
})
test('Loja vazia não busca catálogo geral',async()=>{
  const {access,calls}=fixture({empty:true})
  assert.deepEqual((await access.listFor('vendedor')()).products,[])
  assert.deepEqual(calls,['private-list'])
})
test('Falha e inconsistência na rota privada não expõem catálogo geral',async()=>{
  for(const options of [{error:true},{mismatch:true}]){
    const {access,calls}=fixture(options)
    await assert.rejects(access.listFor('vendedor')())
    assert.deepEqual(calls,['private-list'])
  }
})
test('Detalhe de produto usa rota privada inclusive via link direto',async()=>{
  const {access,calls,a}=fixture()
  assert.equal(await access.detail('vendedor',11),a)
  await assert.rejects(access.detail('vendedor',12),/403/)
  assert.deepEqual(calls,['private-detail','private-detail'])
})
test('Cliente, administrador e visitante mantêm catálogo e detalhes públicos',async()=>{
  for(const role of ['cliente','admin',undefined]){
    const {access,calls,a,b}=fixture()
    assert.deepEqual((await access.listFor(role)()).products,[a,b])
    assert.equal(await access.detail(role,12),b)
    assert.deepEqual(calls,['public-list','public-detail'])
  }
})
