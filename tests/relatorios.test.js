import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import { once } from "node:events";

import { criarServicoRelatorios } from "../src/services/relatorios.js";
import { criarRelatorioController } from "../src/controllers/relatorio.controller.js";
import { configurarRotasRelatorio } from "../src/routes/relatorio.routes.js";
import { criarAplicacao } from "../src/app.js";

const segredoTeste = "b2".repeat(32);
const segredoOriginal = process.env.JWT_SECRET;

process.env.JWT_SECRET = segredoTeste;

test.after(() => {
  if (segredoOriginal === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = segredoOriginal;
  }
});

function criarSequelize(respostas) {
  return {
    async query(sql, opcoes = {}) {
      const resposta = respostas.shift();
      if (typeof resposta === "function") return resposta(sql, opcoes);
      return resposta ?? [];
    },
  };
}

async function comServidor(app, executar) {
  const servidor = app.listen(0, "127.0.0.1");
  try {
    await once(servidor, "listening");
    const baseUrl = `http://127.0.0.1:${servidor.address().port}`;
    await executar(baseUrl);
  } finally {
    await new Promise((resolve, reject) => {
      servidor.close((erro) => erro ? reject(erro) : resolve());
    });
  }
}

function criarToken(papel) {
  return jwt.sign(
    { papel },
    segredoTeste,
    { algorithm: "HS256", subject: "123", expiresIn: "1h" },
  );
}

test("relatórios usam os nomes oficiais das tabelas e valores históricos", async () => {
  const consultas = [];
  const sequelize = {
    async query(sql, opcoes) {
      consultas.push({ sql, opcoes });
      if (sql.includes("COALESCE(SUM(o.total)")) {
        return [{ revenue: "193.00", order_count: "1", average_ticket: "193.00" }];
      }
      if (sql.includes("FROM order_items oi") && sql.includes("JOIN categories")) {
        return [{ category_id: "1", category_name: "eletronicos", revenue: "120.00" }];
      }
      if (sql.includes("FROM sellers WHERE user_id")) {
        return [{ id: "7" }];
      }
      if (sql.includes("SUM(oi.commission_amount)") && sql.includes("s.store_name")) {
        return [{
          seller_id: "7",
          store_name: "Loja",
          gross_value: "120.00",
          commission: "9.60",
          net_value: "110.40",
        }];
      }
      if (sql.includes("SUM(oi.quantity)") && sql.includes("LIMIT 3")) {
        return [{ product_id: "1", name: "Mouse", quantity_sold: "2" }];
      }
      return [];
    },
  };

  const servico = criarServicoRelatorios({ sequelize });

  assert.deepEqual(await servico.faturamento(), {
    revenue: 193,
    order_count: 1,
    average_ticket: 193,
  });
  assert.deepEqual(await servico.porCategoria(), [{
    category_id: 1,
    category_name: "eletronicos",
    revenue: 120,
  }]);
  assert.deepEqual(await servico.repasse({ id: "123", papel: "vendedor" }), [{
    seller_id: 7,
    store_name: "Loja",
    gross_value: 120,
    commission: 9.6,
    net_value: 110.4,
  }]);
  assert.deepEqual(await servico.topProdutos(), [{
    product_id: 1,
    name: "Mouse",
    quantity_sold: 2,
  }]);

  assert.ok(consultas.every(({ sql }) => !sql.includes("FROM pedidos")));
  assert.ok(consultas.some(({ sql }) => sql.includes("oi.unit_price")));
  assert.ok(consultas.some(({ sql }) => sql.includes("oi.category_id")));
  assert.ok(consultas.some(({ sql }) => sql.includes("oi.commission_amount")));

  const repasseVendedor = consultas.find(({ sql }) =>
    sql.includes("s.store_name") && sql.includes("FROM order_items"));
  assert.match(repasseVendedor.sql, /SUM\(oi\.quantity \* oi\.unit_price\) - SUM\(oi\.commission_amount\)/);
});

test("vendedor é filtrado pelo seller.id ligado ao usuário do token", async () => {
  const replacements = [];
  const sequelize = criarSequelize([
    [{ id: "7" }],
    (sql, opcoes) => {
      replacements.push(opcoes.replacements);
      assert.match(sql, /AND s\.id = :sellerId/);
      return [{ seller_id: "7", store_name: "Loja", gross_value: "120", commission: "9.6", net_value: "110.4" }];
    },
  ]);

  const servico = criarServicoRelatorios({ sequelize });
  const resultado = await servico.repasse({ id: "123", papel: "vendedor" });

  assert.equal(replacements[0].sellerId, 7);
  assert.equal(resultado[0].seller_id, 7);
});

test("rotas exigem autenticação e aplicam os papéis oficiais", async () => {
  const sequelize = criarSequelize([
    [{ revenue: "193", order_count: "1", average_ticket: "193" }],
  ]);
  const servico = criarServicoRelatorios({ sequelize });
  const controller = criarRelatorioController(servico);
  const router = express.Router();
  configurarRotasRelatorio(router, controller);
  const app = criarAplicacao({ logger: () => {}, rotasPorRecurso: { relatorios: router } });

  await comServidor(app, async (baseUrl) => {
    const semToken = await fetch(`${baseUrl}/relatorios/faturamento`);
    assert.equal(semToken.status, 401);
    assert.ok(Array.isArray((await semToken.json()).erros));

    const cliente = await fetch(`${baseUrl}/relatorios/faturamento`, {
      headers: { authorization: `Bearer ${criarToken("cliente")}` },
    });
    assert.equal(cliente.status, 403);

    const admin = await fetch(`${baseUrl}/relatorios/faturamento`, {
      headers: { authorization: `Bearer ${criarToken("admin")}` },
    });
    assert.equal(admin.status, 200);
    assert.deepEqual(await admin.json(), {
      revenue: 193,
      order_count: 1,
      average_ticket: 193,
    });
  });
});
