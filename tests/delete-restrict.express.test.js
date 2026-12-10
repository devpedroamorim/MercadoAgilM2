import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import express from "express";
import Sequelize from "sequelize";
import { criarAplicacao } from "../src/app.js";
import { criarModuloProduto } from "../src/factories/produto.factory.js";
import { criarRouterCupons } from "../src/factories/cupom.express.js";
import { gerarTokenAcesso } from "../src/services/token.service.js";

const { DatabaseError, DataTypes, ForeignKeyConstraintError } = Sequelize;

function configurarJwt(t) {
  const anterior = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "a1".repeat(32);
  t.after(() => {
    if (anterior === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = anterior;
  });
}

async function iniciar(t, rotasPorRecurso) {
  const app = criarAplicacao({ rotasPorRecurso, logger() {} });
  const servidor = app.listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve) => servidor.close(resolve)));
  await once(servidor, "listening");
  return `http://127.0.0.1:${servidor.address().port}`;
}

function routerProdutos(Product, OrderItem) {
  const router = express.Router();
  return criarModuloProduto({
    Product,
    OrderItem,
    Seller: { findOne: async () => ({ id: 10 }) },
    Category: { findByPk: async () => ({ id: 1 }) }
  }).configurarRotas(router);
}

function erroBanco(code, constraint) {
  return Object.assign(new Error("Erro simulado do PostgreSQL"), { code, constraint });
}

async function excluir(base, rota, token, status, mensagem) {
  const resposta = await fetch(base + rota, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(resposta.status, status);
  assert.deepEqual(await resposta.json(), { erros: [mensagem] });
}

test("DELETE de produtos e cupons: SQLSTATE de integridade vira 409 sem mascarar outros erros", async (t) => {
  configurarJwt(t);
  let falhaProduto;
  let falhaCupom;
  const produtos = routerProdutos({
    findAll: async () => [],
    findByPk: async () => ({ id: 1, seller_id: 10, name: "Mouse", price: 120, stock: 1, category_id: 1 }),
    create: async () => null,
    update: async () => [0, []],
    destroy: async () => { throw falhaProduto; }
  }, { count: async () => 0 });

  const transacao = { LOCK: { UPDATE: "UPDATE" } };
  const cupons = criarRouterCupons({
    sequelize: { transaction: (executar) => executar(transacao) },
    Coupon: {
      findByPk: async () => ({
        destroy: async () => { throw falhaCupom; }
      })
    },
    OrderCoupon: { findOne: async () => null }
  });

  const base = await iniciar(t, { produtos, cupons });
  const vendedor = gerarTokenAcesso({ id: 1, papel: "vendedor" });
  const admin = gerarTokenAcesso({ id: 2, papel: "admin" });

  for (const codigo of ["23001", "23503"]) {
    falhaProduto = new DatabaseError(erroBanco(codigo, "order_items_product_id_fkey"));
    falhaCupom = new DatabaseError(erroBanco(codigo, "order_coupons_coupon_id_fkey"));
    await excluir(base, "/produtos/1", vendedor, 409, "Produto associado a um pedido.");
    await excluir(base, "/cupons/1", admin, 409, "Cupom associado a um pedido.");
  }

  falhaProduto = new ForeignKeyConstraintError({
    parent: erroBanco("23503", "order_items_product_id_fkey"),
    index: "order_items_product_id_fkey"
  });
  falhaCupom = new ForeignKeyConstraintError({
    parent: erroBanco("23503", "order_coupons_coupon_id_fkey"),
    index: "order_coupons_coupon_id_fkey"
  });
  await excluir(base, "/produtos/1", vendedor, 409, "Produto associado a um pedido.");
  await excluir(base, "/cupons/1", admin, 409, "Cupom associado a um pedido.");

  // Uma restrição diferente ou uma falha de conexão não deve virar conflito de pedido.
  for (const [codigo, restricao] of [["23001", "outra_restricao"], ["08006", undefined]]) {
    falhaProduto = new DatabaseError(erroBanco(codigo, restricao));
    falhaCupom = new DatabaseError(erroBanco(codigo, restricao));
    await excluir(base, "/produtos/1", vendedor, 500, "Erro interno do servidor.");
    await excluir(base, "/cupons/1", admin, 500, "Erro interno do servidor.");
  }
});

// Teste opt-in: usa um banco de desenvolvimento descartável e um schema isolado.
// Não usa DATABASE_URL nem altera as tabelas da aplicação.
test("PostgreSQL real: vínculo criado após a consulta impede DELETE e retorna HTTP 409", {
  skip: !process.env.TEST_DATABASE_URL && "Configure TEST_DATABASE_URL para um banco exclusivo de testes."
}, async (t) => {
  configurarJwt(t);
  const sequelize = new Sequelize(process.env.TEST_DATABASE_URL, {
    dialect: "postgres", logging: false
  });
  const schema = "teste_delete_" + randomUUID().replaceAll("-", "");
  const nomeSchema = '"' + schema + '"';
  let criado = false;

  t.after(async () => {
    try {
      if (criado) await sequelize.query(`DROP SCHEMA ${nomeSchema} CASCADE`);
    } finally {
      await sequelize.close();
    }
  });

  await sequelize.query(`CREATE SCHEMA ${nomeSchema}`);
  criado = true;
  await sequelize.query(`
    CREATE TABLE ${nomeSchema}.products (
      id INTEGER PRIMARY KEY, seller_id INTEGER NOT NULL, category_id INTEGER NOT NULL,
      name VARCHAR(255) NOT NULL, price DECIMAL(12,2) NOT NULL, stock INTEGER NOT NULL
    );
    CREATE TABLE ${nomeSchema}.order_items (
      id INTEGER PRIMARY KEY,
      product_id INTEGER NOT NULL CONSTRAINT order_items_product_id_fkey
        REFERENCES ${nomeSchema}.products(id) ON DELETE RESTRICT
    );
    INSERT INTO ${nomeSchema}.products VALUES (1, 10, 1, 'Mouse', 120, 1);
  `);

  const Product = sequelize.define("ProdutoTesteRestrict", {
    id: { type: DataTypes.INTEGER, primaryKey: true },
    seller_id: DataTypes.INTEGER,
    category_id: DataTypes.INTEGER,
    name: DataTypes.STRING,
    price: DataTypes.DECIMAL(12, 2),
    stock: DataTypes.INTEGER
  }, { schema, tableName: "products", timestamps: false });
  const OrderItem = sequelize.define("ItemTesteRestrict", {
    id: { type: DataTypes.INTEGER, primaryKey: true },
    product_id: DataTypes.INTEGER
  }, { schema, tableName: "order_items", timestamps: false });

  let codigoReal;
  let nomeErroReal;
  const produtos = routerProdutos({
    findAll: (...args) => Product.findAll(...args),
    findByPk: (...args) => Product.findByPk(...args),
    create: (...args) => Product.create(...args),
    update: (...args) => Product.update(...args),
    async destroy(...args) {
      try {
        return await Product.destroy(...args);
      } catch (erro) {
        codigoReal = erro.original?.code ?? erro.parent?.code ?? erro.code;
        nomeErroReal = erro.name;
        throw erro;
      }
    }
  }, {
    async count(opcoes) {
      const total = await OrderItem.count(opcoes);
      assert.equal(total, 0);
      // Reproduz deterministicamente a janela de concorrência: outro comando
      // confirma o vínculo depois da consulta e antes da exclusão.
      await OrderItem.create({ id: 1, product_id: 1 });
      return total;
    }
  });

  const base = await iniciar(t, { produtos });
  const token = gerarTokenAcesso({ id: 1, papel: "vendedor" });
  await excluir(base, "/produtos/1", token, 409, "Produto associado a um pedido.");
  assert.ok(["23001", "23503"].includes(codigoReal), "SQLSTATE inesperado: " + codigoReal);
  assert.ok(await Product.findByPk(1));
  assert.equal(await OrderItem.count({ where: { product_id: 1 } }), 1);
  t.diagnostic(`PostgreSQL retornou ${codigoReal} (${nomeErroReal}); produto e vínculo preservados.`);
});
