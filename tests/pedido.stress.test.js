import test from "node:test";
import assert from "node:assert/strict";
import { Op } from "sequelize";

import { criarRepositorioPedido } from "../src/repositories/pedido.repository.js";
import { Pedido } from "../src/models/Pedido.js";
import { Cliente } from "../src/models/Cliente.js";
import { Produto } from "../src/models/Produto.js";
import { Vendedor } from "../src/models/Vendedor.js";

function criarAmbienteSimulado({ estoqueInicial = {}, cuponsIniciais = [] } = {}) {
  const pedidos = new Map();
  const itensPedido = [];
  const pedidoCupons = [];
  const cupons = new Map(cuponsIniciais.map((c) => [c.id, { ...c }]));
  const estoques = new Map(
    Object.entries(estoqueInicial).map(([id, qtd]) => [Number(id), qtd])
  );

  const locks = new Map();
  const historicoLocksPedido = [];
  let seqTx = 1;
  let seqPedido = 1;
  let seqItem = 1;
  let seqPedidoCupom = 1;

  async function adquirirLock(chave, tx) {
    while (locks.has(chave) && locks.get(chave) !== tx.id) {
      await locks.get(`${chave}:promise`);
    }

    if (!locks.has(chave)) {
      let liberar;
      const promise = new Promise((resolve) => {
        liberar = resolve;
      });
      locks.set(chave, tx.id);
      locks.set(`${chave}:promise`, promise);
      locks.set(`${chave}:release`, liberar);
      tx.lockedKeys.add(chave);
    }
  }

  function liberarLocks(tx) {
    for (const chave of tx.lockedKeys) {
      if (locks.get(chave) === tx.id) {
        const liberar = locks.get(`${chave}:release`);
        locks.delete(chave);
        locks.delete(`${chave}:promise`);
        locks.delete(`${chave}:release`);
        liberar();
      }
    }
  }

  const sequelize = {
    async transaction(operacao) {
      const tx = {
        id: `tx-${seqTx++}`,
        LOCK: { UPDATE: "UPDATE" },
        lockedKeys: new Set(),
        reverter: [],
      };

      try {
        return await operacao(tx);
      } catch (erro) {
        for (const desfazer of tx.reverter.reverse()) {
          desfazer();
        }
        throw erro;
      } finally {
        liberarLocks(tx);
      }
    },
  };

  const PedidoModel = {
    async findOne({ where, include, transaction, lock }) {
      if (lock === "UPDATE" && transaction && where?.id !== undefined) {
        historicoLocksPedido.push({ id: where.id, lock, txId: transaction.id });
        await adquirirLock(`pedido:${where.id}`, transaction);
      }

      const registro = pedidos.get(where.id);
      if (!registro) {
        return null;
      }

      const resultado = { ...registro };
      if (Array.isArray(include)) {
        resultado.itens = itensPedido
          .filter((i) => i.pedidoId === registro.id)
          .map((i) => ({ ...i }));
        resultado.pedidoCupons = pedidoCupons
          .filter((pc) => pc.pedidoId === registro.id)
          .map((pc) => ({
            ...pc,
            cupom: cupons.get(pc.cupomId) ? { ...cupons.get(pc.cupomId) } : null,
          }));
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
      const registro = pedidos.get(where.id);
      if (!registro) {
        return [0];
      }

      if (where.status !== undefined && registro.status !== where.status) {
        return [0];
      }

      const anterior = { ...registro };
      Object.assign(registro, valores);
      transaction?.reverter.push(() => pedidos.set(where.id, anterior));
      return [1];
    },
  };

  const ItemPedidoModel = {
    async findAll({ where }) {
      return itensPedido
        .filter((item) => item.pedidoId === where.pedidoId)
        .map((item) => ({
          get({ plain }) {
            return plain ? { ...item } : item;
          },
        }));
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
  };

  const PedidoCupomModel = {
    async bulkCreate(lista, { transaction } = {}) {
      const inseridos = lista.map((pc) => ({ id: seqPedidoCupom++, ...pc }));
      pedidoCupons.push(...inseridos);
      transaction?.reverter.push(() => {
        for (const pc of inseridos) {
          const idx = pedidoCupons.indexOf(pc);
          if (idx >= 0) pedidoCupons.splice(idx, 1);
        }
      });
      return inseridos;
    },
  };

  const CupomModel = {};

  const EstoqueModel = {
    async findAll({ where, transaction, lock }) {
      const ids = Array.isArray(where.produtoId)
        ? where.produtoId
        : [where.produtoId];

      if (lock === "UPDATE" && transaction) {
        for (const id of ids) {
          await adquirirLock(`estoque:${id}`, transaction);
        }
      }

      return ids
        .filter((id) => estoques.has(id))
        .map((id) => ({
          get({ plain }) {
            return plain ? { produtoId: id, quantidade: estoques.get(id) } : { produtoId: id };
          },
        }));
    },

    async decrement(campo, { by, where, transaction }) {
      assert.equal(campo, "quantidade");
      const atual = estoques.get(where.produtoId) ?? 0;
      const minimo = where.quantidade?.[Op.gte] ?? 0;
      if (atual < minimo || atual - by < 0) {
        return [[], 0];
      }
      estoques.set(where.produtoId, atual - by);
      transaction?.reverter.push(() => estoques.set(where.produtoId, atual));
      return [[{ produtoId: where.produtoId, quantidade: atual - by }], 1];
    },

    async increment(campo, { by, where, transaction }) {
      assert.equal(campo, "quantidade");
      const atual = estoques.get(where.produtoId) ?? 0;
      const novo = atual + by;
      estoques.set(where.produtoId, novo);
      transaction?.reverter.push(() => estoques.set(where.produtoId, atual));
      return [[{ produtoId: where.produtoId, quantidade: novo }], 1];
    },
  };

  return {
    pedidos,
    estoques,
    historicoLocksPedido,
    repositorio: criarRepositorioPedido({
      sequelize,
      PedidoModel,
      ItemPedidoModel,
      PedidoCupomModel,
      CupomModel,
      EstoqueModel,
    }),
  };
}

test("estresse: dois cancelamentos simultâneos (Promise.all) devolvem o estoque exatamente uma vez", async () => {
  const { pedidos, estoques, historicoLocksPedido, repositorio } =
    criarAmbienteSimulado({
      estoqueInicial: { 10: 3, 20: 8 },
    });

  const cliente = new Cliente({
    nome: "Ana",
    email: "ana@exemplo.com",
    cpf: "52998224725",
    uf: "BA",
  });
  cliente.id = 1;

  const tech = new Vendedor({
    nomeLoja: "TechBahia",
    cnpj: "11222333000181",
    email: "tech@exemplo.com",
  });
  const mouse = new Produto({
    id: 10,
    nome: "Mouse",
    preco: 120,
    categoria: "eletronicos",
    vendedor: tech,
  });
  const livro = new Produto({
    id: 20,
    nome: "Livro JS",
    preco: 80,
    categoria: "livros",
    vendedor: tech,
  });

  const pedidoConfirmado = Pedido.reidratar({
    id: 1,
    cliente,
    status: "confirmado",
    itens: [
      { produto: mouse, quantidade: 2 },
      { produto: livro, quantidade: 1 },
    ],
  });

  await repositorio.salvar(pedidoConfirmado);

  // Dispara dois cancelamentos concorrentes no mesmo pedido confirmado
  const [res1, res2] = await Promise.all([
    repositorio.cancelarPedido(1),
    repositorio.cancelarPedido(1),
  ]);

  assert.deepEqual([res1, res2].sort(), [false, true]);
  assert.equal(pedidos.get(1).status, "cancelado");
  assert.equal(estoques.get(10), 5, "Produto 10 deve voltar de 3 para 5 apenas 1 vez");
  assert.equal(estoques.get(20), 9, "Produto 20 deve voltar de 8 para 9 apenas 1 vez");
  assert.equal(historicoLocksPedido.length, 2);
  assert.ok(historicoLocksPedido.every((h) => h.lock === "UPDATE"));
});

test("salvar e buscarPorId reidratam pedido com itens e cupons sem revalidar cupom vencido", async () => {
  const { repositorio } = criarAmbienteSimulado({
    estoqueInicial: { 10: 5 },
    cuponsIniciais: [
      {
        id: 7,
        codigo: "ANTIGO10",
        tipo: "percentual",
        valor: 10,
        validade: "2020-01-01T00:00:00.000Z",
        valorMinimo: 50,
        cumulativo: true,
      },
    ],
  });

  const cliente = new Cliente({
    nome: "Ana",
    email: "ana@exemplo.com",
    cpf: "52998224725",
    uf: "BA",
  });
  cliente.id = 1;

  const tech = new Vendedor({
    nomeLoja: "TechBahia",
    cnpj: "11222333000181",
    email: "tech@exemplo.com",
  });
  const mouse = new Produto({
    id: 10,
    nome: "Mouse",
    preco: 120,
    categoria: "eletronicos",
    vendedor: tech,
  });

  const pedido = Pedido.reidratar({
    id: 42,
    cliente,
    status: "confirmado",
    itens: [{ produto: mouse, quantidade: 1 }],
    cupons: [
      {
        id: 7,
        codigo: "ANTIGO10",
        tipo: "percentual",
        valor: 10,
        validade: "2020-01-01T00:00:00.000Z",
        valorMinimo: 50,
        cumulativo: true,
      },
    ],
  });

  await repositorio.salvar(pedido);

  const carregado = await repositorio.buscarPorId(42, undefined, { cliente });
  assert.equal(carregado.id, 42);
  assert.equal(carregado.status, "confirmado");
  assert.equal(carregado.itens.length, 1);
  assert.equal(carregado.cupons.length, 1);
  assert.equal(carregado.cupons[0].codigo, "ANTIGO10");
  assert.equal(carregado.calcular().descontos.total, 12);
});

test("cancelarPedido retorna false para pedido aberto e não altera o estoque", async () => {
  const { pedidos, estoques, repositorio } = criarAmbienteSimulado({
    estoqueInicial: { 10: 5 },
  });

  const cliente = new Cliente({
    nome: "Ana",
    email: "ana@exemplo.com",
    cpf: "52998224725",
    uf: "BA",
  });
  cliente.id = 1;
  const tech = new Vendedor({
    nomeLoja: "TechBahia",
    cnpj: "11222333000181",
    email: "tech@exemplo.com",
  });
  const mouse = new Produto({
    id: 10,
    nome: "Mouse",
    preco: 120,
    categoria: "eletronicos",
    vendedor: tech,
  });

  const pedidoAberto = new Pedido(2, cliente);
  pedidoAberto.adicionarItem(mouse, 2);
  await repositorio.salvar(pedidoAberto);

  const cancelou = await repositorio.cancelarPedido(2);
  assert.equal(cancelou, false);
  assert.equal(pedidos.get(2).status, "aberto");
  assert.equal(estoques.get(10), 5);
});
