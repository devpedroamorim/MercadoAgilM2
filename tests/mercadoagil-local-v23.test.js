import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { criarRepositorioProduto } from '../src/repositories/produto.repository.js';
import { criarServicoProduto } from '../src/services/produto.service.js';
import { criarProdutoController } from '../src/controllers/produto.controller.js';
import { configurarRotasProduto } from '../src/routes/produto.routes.js';
import { criarRepositorioPedido } from '../src/repositories/pedido.repository.js';
import { criarServicoPedido } from '../src/services/pedido.service.js';
import { criarPedidoController } from '../src/controllers/pedido.controller.js';
import { configurarRotasPedido } from '../src/routes/pedido.routes.js';
import { tratarErroHttp } from '../src/middlewares/tratar-erro-http.js';

test('Integração HTTP local: isolamento da loja e remoção de cupom', async (t) => {
  const secret = 'ab'.repeat(32);
  const oldSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = secret; // chave exclusivamente fictícia, neste processo de teste
  const products = [
    {id: 11, name: 'Mouse', price: 100, stock: 8, seller_id: 21, category_id: 1, version: 1},
    {id: 12, name: 'Livro', price: 70, stock: 5, seller_id: 22, category_id: 2, version: 1}
  ];
  const sellers = [
    {id:21, user_id:'seller-a', store_name:'Loja A'},
    {id:22, user_id:'seller-b', store_name:'Loja B'},
    {id:23, user_id:'seller-empty', store_name:'Loja vazia'}
  ];
  let whereSeen;
  const noop = async () => { throw new Error('Operação não esperada no teste'); };
  const Product = {
    async findAll({ where }={}) {
      whereSeen = where;
      return where ? products.filter(p=>p.seller_id === where.seller_id) : products;
    },
    async findByPk(id) { return products.find(p=>p.id===id); },
    create:noop, update:noop, destroy:noop
  };
  const sellerRepo=criarRepositorioProduto({
    Product, Seller:{findOne:async ({where})=>sellers.find(s=>s.user_id===where.user_id)}, Category:{findByPk:noop}, OrderItem:{count:noop}
  });
  const sellerRouter=express.Router();
  configurarRotasProduto(sellerRouter, criarProdutoController(criarServicoProduto(sellerRepo)));

  const officialCoupons = [
    {id:31, code:'BEMVINDO10', type:'percentual', value:10, expires_at:new Date('2099-01-01'), minimum_value:0, cumulative:true},
    {id:32, code:'FRETE', type:'frete', value:0, expires_at:new Date('2099-01-01'), minimum_value:0, cumulative:true}
  ];
  const order = {id:41, customer_id:51,status:'aberto', subtotal:200, discount:20, shipping:0,total:180,
    items:[{product_id:11,category_id:1,quantity:2,unit_price:100,tax_amount:24,commission_amount:16}]};
  const links = new Set([31,32]);
  const txn = {LOCK:{UPDATE:'UPDATE'}};
  let lockCount = 0;
  let destroyCount = 0;
  const Order = {
    async findByPk(id, options={}) {
      if(id!==order.id) return null;
      if(options.lock) {
        assert.equal(options.transaction,txn);
        lockCount++;
        return {id};
      }
      return {...order, coupons:officialCoupons.filter(c=>links.has(c.id))};
    },
    create:noop, findAll:noop,
    async update(values, opts) {
      assert.equal(opts.transaction,txn);
      assert.equal(opts.where.id,order.id);
      Object.assign(order,values);
    }
  };
  const OrderCoupon = {
    async create(data,opts) {
      assert.equal(opts.transaction,txn);
      assert.equal(data.order_id,order.id);
      links.add(data.coupon_id);
    },
    async destroy(opts) {
      assert.equal(opts.transaction,txn);
      assert.equal(opts.where.order_id,order.id);
      destroyCount++;
      return links.delete(opts.where.coupon_id) ? 1 : 0;
    }
  };
  const customerRepo=criarRepositorioPedido({
    sequelize:{transaction:async fn=>fn(txn)}, Customer:{findOne:async({where})=>
      where.user_id==='client-a'?{id:51,state:'BA'}:where.user_id==='client-b'?{id:52,state:'SP'}:null},
    Product, Category:{findAll:noop}, Order, OrderItem:{bulkCreate:noop},
    Coupon:{findOne:async({where})=>officialCoupons.find(c=>c.code===where.code)}, OrderCoupon
  });
  const orderRouter=express.Router();
  configurarRotasPedido(orderRouter, criarPedidoController(criarServicoPedido(customerRepo)));
  const app=express();
  app.use(express.json());
  app.use('/produtos',sellerRouter);
  app.use('/pedidos',orderRouter);
  app.use(tratarErroHttp);
  const server=await new Promise((resolve,reject) => {
    const s=app.listen(0,'127.0.0.1',()=>resolve(s));
    s.once('error',reject);
  });
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve));
    if(oldSecret===undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET=oldSecret;
  });
  const port=server.address().port;
  const token=(id,papel)=>jwt.sign({sub:id,papel},secret,{algorithm:'HS256',expiresIn:'15m'});
  const a=token('seller-a','vendedor'), b=token('seller-b','vendedor'), empty=token('seller-empty','vendedor');
  const ca=token('client-a','cliente'), cb=token('client-b','cliente'), admin=token('admin','admin');
  async function request(path, auth, method='GET', body) {
    const r=await fetch('http://127.0.0.1:'+port+path,{
      method,headers:{...(auth?{Authorization:'Bearer '+auth}:{}),...(body?{'Content-Type':'application/json'}:{})},
      body:body?JSON.stringify(body):undefined
    });
    return {status:r.status, data:await r.json()};
  }
  await t.test('Catálogo público preservado; gestão exige vendedor',async()=>{
    const publicCatalog=await request('/produtos');
    assert.equal(publicCatalog.status,200);
    assert.equal(publicCatalog.data.length,2);
    assert.equal((await request('/produtos/meus')).status,401);
    assert.equal((await request('/produtos/meus',ca)).status,403);
    assert.equal((await request('/produtos/meus',admin)).status,403);
  });
  await t.test('Cada vendedor recebe só seus produtos; loja sem produtos não vaza catálogo',async()=>{
    const ra=await request('/produtos/meus',a);
    assert.equal(ra.status,200);
    assert.equal(ra.data.store_name,'Loja A');
    assert.deepEqual(ra.data.products.map(p=>p.id),[11]);
    assert.deepEqual(whereSeen,{seller_id:21});
    const rb=await request('/produtos/meus',b);
    assert.deepEqual(rb.data.products.map(p=>p.id),[12]);
    assert.deepEqual(whereSeen,{seller_id:22});
    const re=await request('/produtos/meus',empty);
    assert.equal(re.status,200);
    assert.equal(re.data.store_name,'Loja vazia');
    assert.deepEqual(re.data.products,[]);
    assert.equal((await request('/produtos/meus/11',b)).status,403);
    assert.equal((await request('/produtos/meus/11',a)).status,200);
  });
  await t.test('Cupons: sem login, vendedor, admin, outro cliente e cupom inexistente são bloqueados',async()=>{
    const path='/pedidos/41/cupons/BEMVINDO10';
    assert.equal((await request(path,null,'DELETE')).status,401);
    assert.equal((await request(path,a,'DELETE')).status,403);
    assert.equal((await request(path,admin,'DELETE')).status,403);
    assert.equal((await request(path,cb,'DELETE')).status,403);
    assert.equal((await request('/pedidos/41/cupons/NAOEXISTE',ca,'DELETE')).status,404);
    assert.equal(destroyCount,0);
  });
  await t.test('Remover descontos e frete recalcula o total e preserva cupom oficial',async()=>{
    const r=await request('/pedidos/41/cupons/bemvindo10',ca,'DELETE');
    assert.equal(r.status,200); assert.deepEqual(r.data.coupons,['FRETE']);
    assert.equal(r.data.discount,0); assert.equal(r.data.shipping,0); assert.equal(r.data.total,200);
    const f=await request('/pedidos/41/cupons/FRETE',ca,'DELETE');
    assert.equal(f.status,200); assert.deepEqual(f.data.coupons,[]);
    assert.equal(f.data.shipping,28); assert.equal(f.data.total,228);
    assert.equal(officialCoupons.length,2);
    assert.equal(destroyCount,2);
    assert.ok(lockCount>=3);
    assert.equal((await request('/pedidos/41/cupons/FRETE',ca,'DELETE')).status,404);
  });
  await t.test('Cupom pode ser aplicado novamente; pedido confirmado não aceita remoção',async()=>{
    const r=await request('/pedidos/41/cupons',ca,'POST',{code:'BEMVINDO10'});
    assert.equal(r.status,200); assert.deepEqual(r.data.coupons,['BEMVINDO10']);
    assert.equal(r.data.discount,20); assert.equal(r.data.total,208);
    order.status='confirmado';
    assert.equal((await request('/pedidos/41/cupons/BEMVINDO10',ca,'DELETE')).status,409);
    assert.equal(links.has(31),true);
  });
});
