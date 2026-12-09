import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { criarAplicacao } from "../src/app.js";
import { criarRouterCupons } from "../src/factories/cupom.express.js";
import { criarRouterPedidos } from "../src/factories/pedido-oficial.express.js";
import { gerarTokenAcesso } from "../src/services/token.service.js";

test("cupons oficiais integram pedidos e protegem a exclusão pelo ID", async (t) => {
  const segredo = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "a1".repeat(32);
  t.after(() => {
    if (segredo === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = segredo;
  });

  const cupons = new Map();
  const vinculos = [];
  const pedidos = new Map();
  const itens = [];
  const cliente = { id: 11, name: "Maria", state: "BA" };
  const outroCliente = { id: 22, name: "João", state: "SP" };
  const clientes = new Map([["2", cliente], ["3", outroCliente]]);
  const produtos = [
    { id: 1, name: "Mouse", price: "120.00", stock: 2, category_id: 1,
      category: { name: "eletronicos", tax_rate: "0.12", commission_rate: "0.08" } },
    { id: 2, name: "Livro", price: "80.00", stock: 2, category_id: 2,
      category: { name: "livros", tax_rate: "0", commission_rate: "0.15" } },
  ];
  let idCupom = 0;
  const dependencias = {
    sequelize: { transaction: (fn) => fn({ LOCK: { UPDATE: "UPDATE", KEY_SHARE: "KEY SHARE" } }) },
    Coupon: {
      async create(dados) {
        if ([...cupons.values()].some(({ code }) => code === dados.code)) {
          throw Object.assign(new Error(), { name: "SequelizeUniqueConstraintError" });
        }
        const id = ++idCupom;
        const registro = { ...dados, id, value: String(dados.value),
          minimum_value: String(dados.minimum_value), destroy: async () => cupons.delete(id) };
        cupons.set(id, registro);
        return registro;
      },
      findAll: async () => [...cupons.values()],
      findOne: async ({ where: { code } }) => [...cupons.values()].find((cupom) => cupom.code === code),
      findByPk: async (id) => cupons.get(id),
    },
    OrderCoupon: {
      findOne: async ({ where: { coupon_id } }) => vinculos.find((v) => v.coupon_id === coupon_id),
      create: async (vinculo) => vinculos.push(vinculo),
    },
    Order: {
      findByPk: async (id) => pedidos.get(id),
      async findAll({ where }) {
        return [...pedidos.values()]
          .filter(({ customer_id }) => where.customer_id === undefined || customer_id === where.customer_id)
          .map((pedido) => ({
            ...pedido,
            items: itens.filter(({ order_id }) => order_id === pedido.id),
          }));
      },
      async create(dados) {
        const id = pedidos.size + 1;
        const pedido = {
          ...dados, id, status: "aberto",
          async update(alteracoes) { Object.assign(this, alteracoes); },
          async getCoupons() {
            return vinculos.filter((v) => v.order_id === id).map((v) => cupons.get(v.coupon_id));
          },
        };
        pedidos.set(id, pedido);
        return pedido;
      },
    },
    OrderItem: {
      bulkCreate: async (dados) => itens.push(...dados),
      findAll: async ({ where: { order_id } }) => itens.filter((item) => item.order_id === order_id)
        .map((item) => {
          const product = produtos.find(({ id }) => id === item.product_id);
          return { ...item, product, category: product.category };
        }),
    },
    Customer: {
      findOne: async ({ where }) => clientes.get(String(where.user_id)),
      findByPk: async (id) => [...clientes.values()].find((perfil) => perfil.id === id),
    },
    Category: {},
    Product: {
      findAll: async ({ where }) => produtos.filter(({ id }) => where.id.includes(id)),
      async decrement(_campo, { by, where }) {
        produtos.find(({ id }) => where.id === id).stock -= by;
        return [[], 1];
      },
      async increment(_campo, { by, where }) {
        produtos.find(({ id }) => where.id === id).stock += by;
      },
    },
  };
  const app = criarAplicacao({
    rotasPorRecurso: {
      cupons: criarRouterCupons(dependencias),
      pedidos: criarRouterPedidos(dependencias),
    },
    logger() {},
  });
  const servidor = app.listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve) => servidor.close(resolve)));
  await once(servidor, "listening");

  const admin = gerarTokenAcesso({ id: 1, papel: "admin" });
  const comprador = gerarTokenAcesso({ id: 2, papel: "cliente" });
  const outroComprador = gerarTokenAcesso({ id: 3, papel: "cliente" });
  const vendedor = gerarTokenAcesso({ id: 4, papel: "vendedor" });
  const base = `http://127.0.0.1:${servidor.address().port}`;
  async function chamar(method, path, status, token, dados) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const resposta = await fetch(base + path, { method, headers, body: JSON.stringify(dados) });
    const corpo = await resposta.json();
    assert.equal(resposta.status, status, JSON.stringify(corpo));
    return corpo;
  }

  const payload = {
    code: "BEMVINDO10", type: "percentual", value: 10,
    expires_at: "2099-12-31T23:59:59-03:00", minimum_value: 50, cumulative: true,
  };
  await chamar("GET", "/cupons", 401);
  await chamar("GET", "/cupons", 403, comprador);
  await chamar("GET", "/cupons", 403, vendedor);
  await chamar("POST", "/cupons", 403, vendedor, payload);
  await chamar("DELETE", "/cupons/1", 403, vendedor);
  await chamar("POST", "/cupons", 400, admin, { codigo: "LEGADO" });
  await chamar("POST", "/cupons", 400, admin, { ...payload, type: "frete" });
  const percentual = await chamar("POST", "/cupons", 201, admin, payload);
  assert.deepEqual(percentual, { ...payload, id: 1, expires_at: new Date(payload.expires_at).toISOString() });
  await chamar("POST", "/cupons", 409, admin, payload);
  await chamar("POST", "/cupons", 201, admin, { ...payload, code: "PDA15", type: "fixo", value: 15 });
  const livre = await chamar("POST", "/cupons", 201, admin, { ...payload, code: "LIVRE" });

  await chamar("DELETE", "/cupons/BEMVINDO10", 400, admin);
  assert.deepEqual(await chamar("DELETE", `/cupons/${livre.id}`, 200, admin), {
    message: "Cupom excluído com sucesso.",
  });
  await chamar("DELETE", `/cupons/${livre.id}`, 404, admin);
  const recadastrado = await chamar("POST", "/cupons", 201, admin, { ...payload, code: " livre " });
  assert.equal(recadastrado.code, "LIVRE");
  assert.notEqual(recadastrado.id, livre.id);
  await chamar("DELETE", `/cupons/${recadastrado.id}`, 200, admin);
  assert.equal((await chamar("GET", "/cupons", 200, admin)).length, 2);

  const pedido = await chamar("POST", "/pedidos", 201, comprador, {
    items: [{ product_id: 1, quantity: 1 }, { product_id: 2, quantity: 1 }],
  });
  assert.equal(pedido.customer_id, 11);
  assert.equal(pedido.total, 228);
  assert.deepEqual(await chamar("GET", "/pedidos", 200, outroComprador), []);
  assert.deepEqual((await chamar("GET", "/pedidos", 200, comprador)).map(({ id }) => id), [pedido.id]);
  assert.deepEqual((await chamar("GET", "/pedidos", 200, admin)).map(({ id }) => id), [pedido.id]);
  assert.equal((await chamar("GET", `/pedidos/${pedido.id}`, 200, admin)).customer_id, cliente.id);
  await chamar("GET", `/pedidos/${pedido.id}`, 403, outroComprador);
  await chamar("POST", `/pedidos/${pedido.id}/confirmar`, 403, outroComprador);
  await chamar("POST", `/pedidos/${pedido.id}/cupons`, 403, outroComprador, { code: "BEMVINDO10" });
  for (const code of ["BEMVINDO10", "PDA15"]) {
    await chamar("POST", `/pedidos/${pedido.id}/cupons`, 200, comprador, { code });
  }
  await chamar("DELETE", `/cupons/${percentual.id}`, 409, admin);
  const confirmado = await chamar("POST", `/pedidos/${pedido.id}/confirmar`, 200, comprador);
  assert.equal(confirmado.total, 193);
  assert.equal(confirmado.shipping, 28);
  assert.equal(confirmado.taxes, 14.4);
  assert.deepEqual(produtos.map(({ stock }) => stock), [1, 1]);
  await chamar("POST", `/pedidos/${pedido.id}/cancelar`, 200, comprador);
  await chamar("POST", `/pedidos/${pedido.id}/cancelar`, 409, comprador);
  assert.deepEqual(produtos.map(({ stock }) => stock), [2, 2]);
  await chamar("DELETE", `/cupons/${percentual.id}`, 409, admin);

  const semEstoque = await chamar("POST", "/pedidos", 201, comprador, {
    items: [{ product_id: 1, quantity: 3 }, { product_id: 2, quantity: 4 }],
  });
  const conflito = await chamar("POST", `/pedidos/${semEstoque.id}/confirmar`, 409, comprador);
  assert.deepEqual(conflito.erros, [
    "Estoque insuficiente: Mouse (pedido 3, disponível 2)",
    "Estoque insuficiente: Livro (pedido 4, disponível 2)",
  ]);
  assert.deepEqual(produtos.map(({ stock }) => stock), [2, 2]);
});
