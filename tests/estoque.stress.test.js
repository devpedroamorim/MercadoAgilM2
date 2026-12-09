import test from "node:test";
import assert from "node:assert/strict";
import { Op } from "sequelize";

import { criarRepositorioEstoque } from "../src/repositories/estoque.repository.js";
import { Pedido } from "../src/models/Pedido.js";
import { Cliente } from "../src/models/Cliente.js";
import { Produto } from "../src/models/Produto.js";
import { Vendedor } from "../src/models/Vendedor.js";

function criarBancoSimuladoComLocks(saldosIniciais) {
  const banco = new Map(Object.entries(saldosIniciais).map(([id, qtd]) => [Number(id), qtd]));
  const locks = new Map();
  const consultas = [];
  let seqTx = 1;

  async function adquirirLock(produtoId, txId) {
    while (locks.has(produtoId) && locks.get(produtoId) !== txId) {
      await locks.get(produtoId + ":promise");
    }

    if (!locks.has(produtoId)) {
      let liberar;
      const promessa = new Promise((resolve) => {
        liberar = resolve;
      });
      locks.set(produtoId, txId);
      locks.set(produtoId + ":promise", promessa);
      locks.set(produtoId + ":release", liberar);
    }
  }

  function liberarLocksDaTransacao(tx) {
    for (const produtoId of tx.lockedIds) {
      if (locks.get(produtoId) === tx.id) {
        const liberar = locks.get(produtoId + ":release");
        locks.delete(produtoId);
        locks.delete(produtoId + ":promise");
        locks.delete(produtoId + ":release");
        liberar();
      }
    }
  }

  const sequelize = {
    async transaction(operacao) {
      const tx = {
        id: `tx-${seqTx++}`,
        LOCK: { UPDATE: "UPDATE" },
        lockedIds: new Set(),
        reverter: [],
      };

      try {
        return await operacao(tx);
      } catch (erro) {
        // Rollback apenas das escritas desta transação
        for (const desfazer of tx.reverter.reverse()) {
          desfazer();
        }
        throw erro;
      } finally {
        liberarLocksDaTransacao(tx);
      }
    },
  };

  const EstoqueModel = {
    async findAll({ where, order, transaction, lock }) {
      consultas.push({ where, order, lock });
      const ids = Array.isArray(where.produtoId) ? where.produtoId : [where.produtoId];

      // Simula SELECT ... FOR UPDATE por linha respeitando a ordem pedida
      const ordenados = [...ids];
      if (lock === "UPDATE" && transaction) {
        for (const id of ordenados) {
          await adquirirLock(id, transaction.id);
          transaction.lockedIds.add(id);
        }
      }

      return ordenados
        .filter((id) => banco.has(id))
        .map((id) => ({
          get({ plain }) {
            return plain ? { produtoId: id, quantidade: banco.get(id) } : { produtoId: id };
          },
        }));
    },

    async decrement(campo, { by, where, transaction }) {
      assert.equal(campo, "quantidade");
      const { produtoId, quantidade } = where;
      const minimo = quantidade?.[Op.gte] ?? 0;
      const atual = banco.get(produtoId) ?? 0;

      if (atual < minimo || atual - by < 0) {
        return [[], 0];
      }

      const novo = atual - by;
      banco.set(produtoId, novo);
      transaction?.reverter.push(() => banco.set(produtoId, atual));
      return [[{ produtoId, quantidade: novo }], 1];
    },

    async increment(campo, { by, where, transaction }) {
      assert.equal(campo, "quantidade");
      const atual = banco.get(where.produtoId) ?? 0;
      const novo = atual + by;
      banco.set(where.produtoId, novo);
      transaction?.reverter.push(() => banco.set(where.produtoId, atual));
      return [[{ produtoId: where.produtoId, quantidade: novo }], 1];
    },
  };

  return { banco, consultas, sequelize, EstoqueModel };
}

function criarPedidoTeste(id, itensConfig) {
  const cliente = new Cliente({
    nome: `Cliente ${id}`,
    email: `c${id}@exemplo.com`,
    cpf: "52998224725",
    uf: "BA",
  });
  const vendedor = new Vendedor({
    nomeLoja: "TechBahia",
    cnpj: "11222333000181",
    email: "loja@tech.com",
  });

  const pedido = new Pedido(id, cliente);
  for (const { id: prodId, nome, preco, quantidade } of itensConfig) {
    const produto = new Produto({
      id: prodId,
      nome,
      preco,
      categoria: "eletronicos",
      vendedor,
    });
    pedido.adicionarItem(produto, quantidade);
  }
  return pedido;
}

test("estresse: duas transações simultâneas disputando a última unidade (quantidade = 1)", async () => {
  const { banco, sequelize, EstoqueModel } = criarBancoSimuladoComLocks({ 10: 1 });
  const repositorio = criarRepositorioEstoque({ sequelize, EstoqueModel });

  const pedido1 = criarPedidoTeste(1, [{ id: 10, nome: "Mouse", preco: 120, quantidade: 1 }]);
  const pedido2 = criarPedidoTeste(2, [{ id: 10, nome: "Mouse", preco: 120, quantidade: 1 }]);

  async function confirmarPedidoTransacional(pedido) {
    return repositorio.executarTransacao(async (transacao) => {
      const saldos = await repositorio.buscarEBloquearEstoque(pedido.itens, transacao);
      const adaptador = repositorio.criarAdaptadorSincrono(saldos);

      // Pausa assíncrona proposital para forçar janela de concorrência antes da baixa
      await new Promise((resolve) => setTimeout(resolve, 20));

      const confirmacao = pedido.confirmar(adaptador);
      if (!confirmacao.ok) {
        const erro = new Error(confirmacao.erros.join("; "));
        erro.status = 409;
        throw erro;
      }

      await adaptador.salvarAlteracoes(transacao);
      return confirmacao.dados;
    });
  }

  const resultados = await Promise.allSettled([
    confirmarPedidoTransacional(pedido1),
    confirmarPedidoTransacional(pedido2),
  ]);

  const sucessos = resultados.filter((r) => r.status === "fulfilled");
  const falhas = resultados.filter((r) => r.status === "rejected");

  assert.equal(sucessos.length, 1, "Exatamente uma compra deve ser confirmada");
  assert.equal(falhas.length, 1, "A segunda compra deve falhar por falta de estoque");
  assert.equal(falhas[0].reason.status, 409);
  assert.match(falhas[0].reason.message, /Estoque insuficiente: Mouse/);
  assert.equal(banco.get(10), 0, "Saldo final jamais pode ficar negativo (-1)");
  assert.ok(banco.get(10) >= 0);
});

test("adaptador é estritamente síncrono e consulta bloqueio ordenada por produtoId ASC", async () => {
  const { banco, consultas, sequelize, EstoqueModel } = criarBancoSimuladoComLocks({
    5: 3,
    20: 1,
  });
  const repositorio = criarRepositorioEstoque({ sequelize, EstoqueModel });

  const pedido = criarPedidoTeste(3, [
    { id: 20, nome: "Teclado", preco: 250, quantidade: 1 },
    { id: 5, nome: "Cabo", preco: 30, quantidade: 2 },
  ]);

  await repositorio.executarTransacao(async (transacao) => {
    const saldos = await repositorio.buscarEBloquearEstoque(pedido.itens, transacao);
    const adaptador = repositorio.criarAdaptadorSincrono(saldos);

    assert.notEqual(adaptador.verificar.constructor.name, "AsyncFunction");
    assert.notEqual(adaptador.darBaixa.constructor.name, "AsyncFunction");
    assert.notEqual(adaptador.devolver.constructor.name, "AsyncFunction");

    const faltas = adaptador.verificar(pedido.itens);
    assert.equal(Array.isArray(faltas), true);
    assert.equal(faltas.length, 0);

    const resultado = pedido.confirmar(adaptador);
    assert.equal(resultado.ok, true);

    await adaptador.salvarAlteracoes(transacao);
  });

  assert.deepEqual(consultas[0].where.produtoId, [5, 20]);
  assert.deepEqual(consultas[0].order, [["produtoId", "ASC"]]);
  assert.equal(consultas[0].lock, "UPDATE");
  assert.equal(banco.get(5), 1);
  assert.equal(banco.get(20), 0);
});

test("condicional Op.gte impede saldo negativo mesmo sob falha de bloqueio no decrement", async () => {
  const { banco, sequelize, EstoqueModel } = criarBancoSimuladoComLocks({ 99: 1 });
  const repositorio = criarRepositorioEstoque({ sequelize, EstoqueModel });

  const adaptador = repositorio.criarAdaptadorSincrono([{ produtoId: 99, quantidade: 1 }]);
  adaptador.darBaixa([{ produto: { id: 99 }, quantidade: 1 }]);

  // Simula outro processo zerando o banco antes de salvarAlteracoes
  banco.set(99, 0);

  await assert.rejects(
    () =>
      repositorio.executarTransacao((transacao) =>
        adaptador.salvarAlteracoes(transacao)
      ),
    /Estoque insuficiente para baixar o produto 99/
  );

  assert.equal(banco.get(99), 0);
});
