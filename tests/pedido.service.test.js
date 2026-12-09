import test from "node:test";
import assert from "node:assert/strict";
import { Op } from "sequelize";

import {
  ErroPedido,
  criarServicoBuscarPedido,
  criarServicoCancelarPedido,
  criarServicoConfirmarPedido,
  criarServicoCriarPedido,
} from "../src/services/pedido.service.js";
import { criarRepositorioPedido } from "../src/repositories/pedido.repository.js";
import { criarRepositorioEstoque } from "../src/repositories/estoque.repository.js";
import { Cliente } from "../src/models/Cliente.js";

function criarAmbienteTeste({ estoqueInicial = {}, cuponsIniciais = [] } = {}) {
  const pedidos = new Map();
  const itensPedido = [];
  const pedidoCupons = [];
  const clientes = new Map();
  const cupons = new Map(cuponsIniciais.map((c) => [c.id, { ...c }]));
  const estoques = new Map(
    Object.entries(estoqueInicial).map(([id, qtd]) => [Number(id), qtd])
  );

  let seqPedido = 1;
  let seqItem = 1;
  let seqPedidoCupom = 1;

  const sequelize = {
    async transaction(operacao) {
      const tx = {
        LOCK: { UPDATE: "UPDATE" },
        reverter: [],
      };

      try {
        return await operacao(tx);
      } catch (erro) {
        for (const desfazer of tx.reverter.reverse()) {
          desfazer();
        }
        throw erro;
      }
    },
  };

  const PedidoModel = {
    async findOne({ where, include }) {
      const registro = pedidos.get(where.id);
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
            cupom: cupons.get(pc.cupomId) ? { ...cupons.get(pc.cupomId) } : null,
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
      const registro = pedidos.get(where.id);
      if (!registro) return [0];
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
        .filter((i) => i.pedidoId === where.pedidoId)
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
    async findAll({ where }) {
      const ids = Array.isArray(where.produtoId)
        ? where.produtoId
        : [where.produtoId];
      return ids
        .filter((id) => estoques.has(id))
        .map((id) => ({
          get: ({ plain }) =>
            plain ? { produtoId: id, quantidade: estoques.get(id) } : { produtoId: id },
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
  };

  const repositorioPedido = criarRepositorioPedido({
    sequelize,
    PedidoModel,
    ItemPedidoModel,
    PedidoCupomModel,
    CupomModel,
    EstoqueModel,
  });

  const repositorioEstoque = criarRepositorioEstoque({
    sequelize,
    EstoqueModel,
  });

  return {
    pedidos,
    estoques,
    clientes,
    criarPedido: criarServicoCriarPedido({
      repositorioPedido,
      repositorioEstoque,
      sequelize,
    }),
    confirmarPedido: criarServicoConfirmarPedido({
      repositorioPedido,
      repositorioEstoque,
      sequelize,
    }),
    cancelarPedido: criarServicoCancelarPedido({
      repositorioPedido,
      sequelize,
    }),
    buscarPedido: criarServicoBuscarPedido({ repositorioPedido }),
  };
}

test("fluxo completo: criar (aceite R$ 193,00) -> confirmar -> confirmar de novo (409) -> cancelar -> cancelar de novo (idempotente)", async () => {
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

  const env = criarAmbienteTeste({
    estoqueInicial: { 10: 5, 20: 10 },
    cuponsIniciais: cuponsSeed,
  });

  const cliente = new Cliente({
    nome: "Ana Souza",
    email: "ana.souza@exemplo.com",
    cpf: "52998224725",
    uf: "BA",
  });
  cliente.id = 1;
  env.clientes.set(1, { id: 1, nome: cliente.nome, uf: cliente.uf, regiao: cliente.regiao });

  // 1. Criar pedido (aceite R$ 193,00)
  const criado = await env.criarPedido({
    cliente: { id: 1, nome: cliente.nome, uf: cliente.uf, regiao: cliente.regiao },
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
  });

  assert.equal(criado.status, "aberto");
  assert.equal(criado.valores.total, 193);
  assert.equal(criado.valores.frete.cobrado, 28);
  assert.equal(criado.valores.tributos, 14.4);

  // 2. Confirmar pedido -> baixa atômica no estoque
  const confirmado = await env.confirmarPedido(criado.id);
  assert.equal(confirmado.status, "confirmado");
  assert.equal(confirmado.valores.total, 193);
  assert.equal(env.estoques.get(10), 4);
  assert.equal(env.estoques.get(20), 9);

  // 3. Tentar confirmar de novo -> erro 409 e estoque inalterado
  await assert.rejects(
    () => env.confirmarPedido(criado.id),
    (erro) => erro instanceof ErroPedido && erro.status === 409
  );
  assert.equal(env.estoques.get(10), 4);
  assert.equal(env.estoques.get(20), 9);

  // 4. Cancelar pedido -> devolve estoque 1 vez
  const cancelado1 = await env.cancelarPedido(criado.id);
  assert.deepEqual(cancelado1, {
    id: criado.id,
    status: "cancelado",
    estoqueDevolvido: true,
  });
  assert.equal(env.estoques.get(10), 5);
  assert.equal(env.estoques.get(20), 10);

  // 5. Cancelar de novo -> idempotente, sem erro e sem duplicar devolução
  const cancelado2 = await env.cancelarPedido(criado.id);
  assert.deepEqual(cancelado2, {
    id: criado.id,
    status: "cancelado",
    estoqueDevolvido: false,
  });
  assert.equal(env.estoques.get(10), 5);
  assert.equal(env.estoques.get(20), 10);
});

test("confirmarPedido retorna 409 com TODOS os itens em falta e faz rollback sem alterar estoque", async () => {
  const env = criarAmbienteTeste({
    estoqueInicial: { 10: 5, 20: 1, 30: 0 },
  });

  env.clientes.set(2, { id: 2, nome: "Bruno", uf: "SP", regiao: "Sudeste" });

  const criado = await env.criarPedido({
    cliente: { id: 2, nome: "Bruno", uf: "SP" },
    itens: [
      {
        produto: {
          id: 10,
          nome: "Mouse",
          preco: 120,
          categoria: "eletronicos",
          vendedor: { cnpj: "11222333000181", nomeLoja: "TechBahia" },
        },
        quantidade: 2,
      },
      {
        produto: {
          id: 20,
          nome: "Teclado",
          preco: 250,
          categoria: "eletronicos",
          vendedor: { cnpj: "11222333000181", nomeLoja: "TechBahia" },
        },
        quantidade: 3,
      },
      {
        produto: {
          id: 30,
          nome: "Monitor",
          preco: 900,
          categoria: "eletronicos",
          vendedor: { cnpj: "11222333000181", nomeLoja: "TechBahia" },
        },
        quantidade: 1,
      },
    ],
  });

  await assert.rejects(
    () => env.confirmarPedido(criado.id),
    (erro) =>
      erro instanceof ErroPedido &&
      erro.status === 409 &&
      erro.erros.length === 2 &&
      erro.erros.some((m) => m.includes("Teclado")) &&
      erro.erros.some((m) => m.includes("Monitor"))
  );

  // Estoque do item 10 deve permanecer intacto e status aberto
  assert.equal(env.estoques.get(10), 5);
  assert.equal(env.pedidos.get(criado.id).status, "aberto");
});

test("confirmarPedido, cancelarPedido e buscarPedido retornam 404 para pedido inexistente", async () => {
  const env = criarAmbienteTeste();

  await assert.rejects(
    () => env.confirmarPedido(999),
    (erro) => erro instanceof ErroPedido && erro.status === 404
  );

  await assert.rejects(
    () => env.cancelarPedido(999),
    (erro) => erro instanceof ErroPedido && erro.status === 404
  );

  await assert.rejects(
    () => env.buscarPedido(999),
    (erro) => erro instanceof ErroPedido && erro.status === 404
  );
});
