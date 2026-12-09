import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { Op } from "sequelize";

import { montarPedidosExpress } from "../src/factories/pedido.express.js";
import { gerarTokenAcesso } from "../src/services/token.service.js";

function criarDependenciasSimuladas({
  estoqueInicial = { 10: 5, 20: 10 },
  cuponsIniciais = [],
} = {}) {
  const pedidos = new Map();
  const itensPedido = [];
  const pedidoCupons = [];
  const clientes = new Map([
    [1, { id: 1, nome: "Ana Souza", uf: "BA", regiao: "Nordeste" }],
  ]);
  const cupons = new Map(cuponsIniciais.map((c) => [c.id, { ...c }]));
  const estoques = new Map(
    Object.entries(estoqueInicial).map(([id, qtd]) => [Number(id), qtd])
  );

  let seqPedido = 1;
  let seqItem = 1;
  let seqPedidoCupom = 1;

  return {
    pedidos,
    estoques,

    sequelize: {
      async transaction(operacao) {
        const tx = { LOCK: { UPDATE: "UPDATE" }, reverter: [] };
        try {
          return await operacao(tx);
        } catch (erro) {
          for (const desfazer of tx.reverter.reverse()) {
            desfazer();
          }
          throw erro;
        }
      },
    },

    PedidoModel: {
      async findOne({ where, include }) {
        const registro = pedidos.get(Number(where.id));
        if (!registro) return null;

        const resultado = { ...registro };
        if (Array.isArray(include)) {
          resultado.itens = itensPedido
            .filter((i) => i.pedidoId === registro.id)
            .map((i) => ({ ...i }));
          resultado.pedidoCupons = pedidoCupons
            .filter((pc) => pc.pedidoId === registro.id)
            .map((pc) => ({
              ...pc,
              cupom: cupons.get(pc.cupomId)
                ? { ...cupons.get(pc.cupomId) }
                : null,
            }));
          resultado.cliente = clientes.get(registro.clienteId) ?? null;
        }

        return {
          get({ plain }) {
            return plain ? { ...resultado } : resultado;
          },
        };
      },

      async create(dados, { transaction } = {}) {
        const id = dados.id ?? seqPedido++;
        const registro = { ...dados, id };
        pedidos.set(id, registro);
        transaction?.reverter.push(() => pedidos.delete(id));
        return {
          get({ plain }) {
            return plain ? { ...registro } : registro;
          },
        };
      },

      async update(valores, { where, transaction } = {}) {
        const id = Number(where.id);
        const registro = pedidos.get(id);
        if (!registro) return [0];
        if (where.status !== undefined && registro.status !== where.status) {
          return [0];
        }
        const anterior = { ...registro };
        Object.assign(registro, valores);
        transaction?.reverter.push(() => pedidos.set(id, anterior));
        return [1];
      },
    },

    ItemPedidoModel: {
      async findAll({ where }) {
        const pedidoId = Number(where.pedidoId);
        return itensPedido
          .filter((i) => i.pedidoId === pedidoId)
          .map((i) => ({ get: ({ plain }) => (plain ? { ...i } : i) }));
      },

      async bulkCreate(lista, { transaction } = {}) {
        const inseridos = lista.map((item) => ({ id: seqItem++, ...item }));
        itensPedido.push(...inseridos);
        transaction?.reverter.push(() => {
          for (const item of inseridos) {
            const idx = itensPedido.indexOf(item);
            if (idx >= 0) itensPedido.splice(idx, 1);
          }
        });
        return inseridos;
      },
    },

    PedidoCupomModel: {
      async bulkCreate(lista, { transaction } = {}) {
        const inseridos = lista.map((pc) => ({
          id: seqPedidoCupom++,
          ...pc,
        }));
        pedidoCupons.push(...inseridos);
        transaction?.reverter.push(() => {
          for (const pc of inseridos) {
            const idx = pedidoCupons.indexOf(pc);
            if (idx >= 0) pedidoCupons.splice(idx, 1);
          }
        });
        return inseridos;
      },
    },

    CupomModel: {},

    EstoqueModel: {
      async findAll({ where }) {
        const ids = Array.isArray(where.produtoId)
          ? where.produtoId
          : [where.produtoId];
        return ids
          .filter((id) => estoques.has(id))
          .map((id) => ({
            get: ({ plain }) =>
              plain
                ? { produtoId: id, quantidade: estoques.get(id) }
                : { produtoId: id },
          }));
      },

      async decrement(_campo, { by, where, transaction }) {
        const atual = estoques.get(where.produtoId) ?? 0;
        const min = where.quantidade?.[Op.gte] ?? 0;
        if (atual < min || atual - by < 0) return [[], 0];
        estoques.set(where.produtoId, atual - by);
        transaction?.reverter.push(() => estoques.set(where.produtoId, atual));
        return [[{ produtoId: where.produtoId, quantidade: atual - by }], 1];
      },

      async increment(_campo, { by, where, transaction }) {
        const atual = estoques.get(where.produtoId) ?? 0;
        estoques.set(where.produtoId, atual + by);
        transaction?.reverter.push(() => estoques.set(where.produtoId, atual));
        return [[{ produtoId: where.produtoId, quantidade: atual + by }], 1];
      },
    },
  };
}

test("integra rotas de pedidos ao Express em /pedidos com autenticação", async () => {
  const segredoAnterior = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "a1".repeat(32);

  const cuponsSeed = [
    {
      id: 1,
      codigo: "BEMVINDO10",
      tipo: "percentual",
      valor: 10,
      validade: "2027-06-30",
      valorMinimo: 50,
      cumulativo: true,
    },
    {
      id: 2,
      codigo: "PDA15",
      tipo: "fixo",
      valor: 15,
      validade: "2027-06-30",
      valorMinimo: 100,
      cumulativo: true,
    },
  ];

  const dependencias = criarDependenciasSimuladas({
    estoqueInicial: { 10: 5, 20: 10 },
    cuponsIniciais: cuponsSeed,
  });

  const app = express();
  app.use(express.json());
  montarPedidosExpress(app, dependencias);

  const servidor = app.listen(0, "127.0.0.1");

  try {
    await once(servidor, "listening");
    const base = `http://127.0.0.1:${servidor.address().port}`;
    const token = gerarTokenAcesso({ id: 1, papel: "cliente" });

    // 1. Sem token -> 401
    const semToken = await fetch(`${base}/pedidos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(semToken.status, 401);

    // 2. Criar pedido autenticado -> 201 (aceite R$ 193,00)
    const criar = await fetch(`${base}/pedidos`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        cliente: { nome: "Ana Souza", uf: "BA" },
        itens: [
          {
            produto: {
              id: 10,
              nome: "Mouse",
              preco: 120,
              categoria: "eletronicos",
              vendedor: { cnpj: "11222333000181", nomeLoja: "TechBahia" },
            },
            quantidade: 1,
          },
          {
            produto: {
              id: 20,
              nome: "Livro de JavaScript",
              preco: 80,
              categoria: "livros",
              vendedor: { cnpj: "11444777000161", nomeLoja: "Livraria Sol" },
            },
            quantidade: 1,
          },
        ],
        cupons: cuponsSeed,
      }),
    });
    assert.equal(criar.status, 201);
    const pedidoCriado = await criar.json();
    assert.equal(pedidoCriado.status, "aberto");
    assert.equal(pedidoCriado.valores.total, 193);
    assert.equal(pedidoCriado.valores.frete.cobrado, 28);
    assert.equal(pedidoCriado.valores.tributos, 14.4);

    // 3. Buscar pedido -> 200 (e 404 para inexistente)
    const buscar = await fetch(`${base}/pedidos/${pedidoCriado.id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(buscar.status, 200);
    const pedidoBuscado = await buscar.json();
    assert.equal(pedidoBuscado.id, pedidoCriado.id);

    const naoEncontrado = await fetch(`${base}/pedidos/999`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(naoEncontrado.status, 404);

    // 4. Confirmar pedido -> 200 (e reconfirmar -> 409)
    const confirmar = await fetch(
      `${base}/pedidos/${pedidoCriado.id}/confirmar`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    assert.equal(confirmar.status, 200);
    const confirmado = await confirmar.json();
    assert.equal(confirmado.status, "confirmado");
    assert.equal(dependencias.estoques.get(10), 4);
    assert.equal(dependencias.estoques.get(20), 9);

    const reconfirmar = await fetch(
      `${base}/pedidos/${pedidoCriado.id}/confirmar`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    assert.equal(reconfirmar.status, 409);

    // 5. Cancelar pedido -> 200 (e recancelar -> 200 idempotente)
    const cancelar1 = await fetch(
      `${base}/pedidos/${pedidoCriado.id}/cancelar`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    assert.equal(cancelar1.status, 200);
    assert.equal((await cancelar1.json()).estoqueDevolvido, true);
    assert.equal(dependencias.estoques.get(10), 5);
    assert.equal(dependencias.estoques.get(20), 10);

    const cancelar2 = await fetch(
      `${base}/pedidos/${pedidoCriado.id}/cancelar`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    assert.equal(cancelar2.status, 200);
    assert.equal((await cancelar2.json()).estoqueDevolvido, false);
    assert.equal(dependencias.estoques.get(10), 5);
    assert.equal(dependencias.estoques.get(20), 10);
  } finally {
    await new Promise((resolve, reject) => {
      servidor.close((erro) => (erro ? reject(erro) : resolve()));
    });

    if (segredoAnterior === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = segredoAnterior;
    }
  }
});
