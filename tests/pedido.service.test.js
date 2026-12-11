import { test } from "node:test";
import assert from "node:assert/strict";
import { criarServicoPedido, ErroPedido } from "../src/services/pedido.service.js";

const futuro = new Date("2030-01-01T00:00:00-03:00");
const passado = new Date("2020-01-01T00:00:00-03:00");

const CUPONS = {
  BEMVINDO10: { id: 1, code: "BEMVINDO10", type: "percentual", value: 10, expires_at: futuro, minimum_value: 50, cumulative: true },
  PDA15: { id: 2, code: "PDA15", type: "fixo", value: 15, expires_at: futuro, minimum_value: 100, cumulative: true },
  FRETEZERO: { id: 3, code: "FRETEZERO", type: "frete", value: 0, expires_at: futuro, minimum_value: 150, cumulative: false },
  VELHO: { id: 4, code: "VELHO", type: "fixo", value: 5, expires_at: passado, minimum_value: 500, cumulative: true }
};

const PRODUTOS = [
  { id: 1, price: 120, category_id: 1, tax_rate: 0.12, commission_rate: 0.08 },
  { id: 2, price: 80, category_id: 2, tax_rate: 0, commission_rate: 0.15 }
];

// Usuário 1 = cliente 1 (BA); usuário 2 = cliente 2 (SP); os demais não têm perfil.
const CLIENTES = { 1: { id: 1, state: "BA" }, 2: { id: 2, state: "SP" } };

// Banco de mentira, com registro das chamadas importantes.
function montarServico({ falhas = {} } = {}) {
  const pedidos = new Map();
  const chamadas = { criarPedido: [], buscarComTrava: [], cupomComTrava: [], transacoes: 0 };

  const servico = criarServicoPedido({
    executarTransacao: async (operacao) => {
      chamadas.transacoes += 1;
      return operacao("transacao");
    },
    buscarClientePorUsuarioId: async (usuarioId) => CLIENTES[usuarioId] ?? null,
    buscarProdutosPorIds: async (ids) => PRODUTOS.filter((p) => ids.includes(p.id)),
    criarPedido: async (dados) => {
      if (falhas.criarPedido) throw falhas.criarPedido;
      chamadas.criarPedido.push(dados);
      const pedido = { id: pedidos.size + 1, coupons: [], ...dados };
      pedidos.set(pedido.id, pedido);
      return pedido;
    },
    listarPedidos: async () => [...pedidos.values()],
    listarPedidosDoCliente: async (clienteId) =>
      [...pedidos.values()].filter((p) => p.customer_id === clienteId),
    buscarPedidoPorId: async (id, opcoes = {}) => {
      if (opcoes.travar) chamadas.buscarComTrava.push(id);
      return pedidos.get(id) ?? null;
    },
    buscarCupomPorCodigo: async (codigo, opcoes = {}) => {
      if (opcoes.travar) chamadas.cupomComTrava.push(codigo);
      return CUPONS[codigo] ?? null;
    },
    adicionarCupomAoPedido: async ({ pedidoId, cupomId, valores }) => {
      if (falhas.adicionarCupomAoPedido) throw falhas.adicionarCupomAoPedido;
      const pedido = pedidos.get(pedidoId);
      pedido.coupons.push(Object.values(CUPONS).find((c) => c.id === cupomId));
      Object.assign(pedido, {
        discount: valores.discount,
        shipping: valores.shipping,
        total: valores.total
      });
      return pedido;
    }
  });

  return { servico, pedidos, chamadas };
}

const recusa = (promessa, status) =>
  assert.rejects(promessa, (erro) => {
    assert.ok(erro instanceof ErroPedido);
    assert.equal(erro.status, status);
    return true;
  });

const corpo = { items: [{ product_id: 1, quantity: 1 }, { product_id: 2, quantity: 1 }] };
const ana = { id: "1", papel: "cliente" };
const bruno = { id: "2", papel: "cliente" };
const admin = { id: "99", papel: "admin" };

test("exige todas as dependências", () => {
  assert.throws(() => criarServicoPedido({}));
  assert.throws(() => criarServicoPedido());
});

test("criar: grava o pedido aberto com os valores do contrato", async () => {
  const { servico } = montarServico();
  const pedido = await servico.criar(corpo, "1");

  assert.deepEqual(pedido, {
    id: 1,
    customer_id: 1,
    status: "aberto",
    items: [
      { product_id: 1, quantity: 1, unit_price: 120 },
      { product_id: 2, quantity: 1, unit_price: 80 }
    ],
    coupons: [],
    subtotal: 200,
    discount: 0,
    shipping: 28,
    total: 228,
    taxes: 14.4
  });
});

test("criar: usa preço, categoria, tributo e comissão do banco", async () => {
  const { servico, chamadas } = montarServico();
  await servico.criar(corpo, "1");

  const gravado = chamadas.criarPedido[0];
  assert.equal(gravado.customer_id, 1);
  assert.equal(gravado.status, "aberto");
  assert.deepEqual(gravado.items[0], {
    product_id: 1, category_id: 1, quantity: 1, unit_price: 120,
    tax_amount: 14.4, commission_amount: 9.6
  });
  assert.equal(gravado.items[1].commission_amount, 12);
});

test("criar: o frete usa o estado do cliente do token", async () => {
  const { servico } = montarServico();
  assert.equal((await servico.criar(corpo, "2")).shipping, 23); // SP: 20 + 2 × 1,50
});

test("criar: recusa preço, cliente ou campos extras enviados no corpo (400)", async () => {
  const { servico, chamadas } = montarServico();

  await recusa(servico.criar({ items: [{ product_id: 1, quantity: 1, unit_price: 1 }] }, "1"), 400);
  await recusa(servico.criar({ ...corpo, customer_id: 2 }, "1"), 400);
  await recusa(servico.criar({ ...corpo, total: 1 }, "1"), 400);
  assert.equal(chamadas.criarPedido.length, 0);
});

test("criar: pedido vazio, quantidade inválida e produto repetido dão 400", async () => {
  const { servico } = montarServico();

  await recusa(servico.criar({ items: [] }, "1"), 400);
  await recusa(servico.criar({ items: [{ product_id: 1, quantity: 0 }] }, "1"), 400);
  await recusa(servico.criar({ items: [{ product_id: 1, quantity: 1.5 }] }, "1"), 400);
  await recusa(
    servico.criar({ items: [{ product_id: 1, quantity: 1 }, { product_id: 1, quantity: 2 }] }, "1"),
    400
  );
});

test("criar: subtotal fora do limite monetário dá 400 sem tentar gravar", async () => {
  const { servico, chamadas } = montarServico();
  await recusa(servico.criar({ items: [{ product_id: 1, quantity: 100_000_000 }] }, "1"), 400);
  assert.equal(chamadas.transacoes, 0);
  assert.equal(chamadas.criarPedido.length, 0);
});

test("criar: produto inexistente dá 404 e nada é gravado", async () => {
  const { servico, chamadas } = montarServico();
  await recusa(servico.criar({ items: [{ product_id: 99, quantity: 1 }] }, "1"), 404);
  assert.equal(chamadas.criarPedido.length, 0);
});

test("criar: usuário sem perfil de cliente dá 403", async () => {
  const { servico } = montarServico();
  await recusa(servico.criar(corpo, "50"), 403);
});

test("listar: o cliente vê só os próprios pedidos", async () => {
  const { servico } = montarServico();
  await servico.criar(corpo, "1");
  await servico.criar(corpo, "2");
  await servico.criar(corpo, "2");

  assert.equal((await servico.listar(ana)).length, 1);
  assert.equal((await servico.listar(bruno)).length, 2);
});

test("listar: o admin vê todos e o resumo não traz itens", async () => {
  const { servico } = montarServico();
  await servico.criar(corpo, "1");
  await servico.criar(corpo, "2");

  const todos = await servico.listar(admin);
  assert.equal(todos.length, 2);
  assert.equal("items" in todos[0], false);
  assert.equal(todos[0].taxes, 14.4);
});

test("listar: vendedor recebe 403", async () => {
  const { servico } = montarServico();
  await recusa(servico.listar({ id: "5", papel: "vendedor" }), 403);
});

test("buscar: o dono e o admin conseguem", async () => {
  const { servico } = montarServico();
  await servico.criar(corpo, "1");

  assert.equal((await servico.buscar("1", ana)).total, 228);
  assert.equal((await servico.buscar(1, admin)).id, 1);
});

test("buscar: pedido de outro cliente dá 403", async () => {
  const { servico } = montarServico();
  await servico.criar(corpo, "1");
  await recusa(servico.buscar("1", bruno), 403);
});

test("buscar: inexistente dá 404 e ID inválido dá 400", async () => {
  const { servico } = montarServico();
  await recusa(servico.buscar("99", ana), 404);
  await recusa(servico.buscar("abc", ana), 400);
  await recusa(servico.buscar("0", ana), 400);
});

test("aplicarCupom: reproduz o pedido de exemplo (total de R$ 193,00)", async () => {
  const { servico } = montarServico();
  await servico.criar(corpo, "1");

  const comUm = await servico.aplicarCupom("1", { code: "bemvindo10" }, "1");
  assert.equal(comUm.total, 208);

  const comDois = await servico.aplicarCupom("1", { code: "PDA15" }, "1");
  assert.deepEqual(
    [comDois.discount, comDois.shipping, comDois.total, comDois.coupons],
    [35, 28, 193, ["BEMVINDO10", "PDA15"]]
  );
});

test("aplicarCupom: usa transação e trava a linha do pedido", async () => {
  const { servico, chamadas } = montarServico();
  await servico.criar(corpo, "1");
  const antes = chamadas.transacoes;

  await servico.aplicarCupom("1", { code: "BEMVINDO10" }, "1");

  assert.equal(chamadas.transacoes, antes + 1);
  assert.deepEqual(chamadas.buscarComTrava, [1]);
});

test("aplicarCupom: trava a linha do cupom dentro da transação", async () => {
  const { servico, chamadas } = montarServico();
  await servico.criar(corpo, "1");

  await servico.aplicarCupom("1", { code: "BEMVINDO10" }, "1");

  assert.deepEqual(chamadas.cupomComTrava, ["BEMVINDO10"]);
});

test("aplicarCupom: cupom repetido dá 409", async () => {
  const { servico } = montarServico();
  await servico.criar(corpo, "1");
  await servico.aplicarCupom("1", { code: "PDA15" }, "1");

  await recusa(servico.aplicarCupom("1", { code: "PDA15" }, "1"), 409);
});

test("aplicarCupom: o terceiro cupom e o não cumulativo dão 409 com lista de erros", async () => {
  const { servico } = montarServico();
  await servico.criar(corpo, "1");
  await servico.aplicarCupom("1", { code: "BEMVINDO10" }, "1");
  await servico.aplicarCupom("1", { code: "PDA15" }, "1");

  await assert.rejects(servico.aplicarCupom("1", { code: "FRETEZERO" }, "1"), (erro) => {
    assert.equal(erro.status, 409);
    assert.ok(Array.isArray(erro.erros));
    assert.ok(erro.erros.length >= 1);
    return true;
  });
});

test("aplicarCupom: vencido e abaixo do mínimo devolvem todos os problemas", async () => {
  const { servico } = montarServico();
  await servico.criar(corpo, "1");

  await assert.rejects(servico.aplicarCupom("1", { code: "VELHO" }, "1"), (erro) => {
    assert.equal(erro.status, 409);
    assert.equal(erro.erros.length, 2);
    return true;
  });
});

test("aplicarCupom: cupom recusado não altera o pedido", async () => {
  const { servico, pedidos } = montarServico();
  await servico.criar(corpo, "1");

  await recusa(servico.aplicarCupom("1", { code: "VELHO" }, "1"), 409);
  assert.equal(pedidos.get(1).total, 228);
  assert.equal(pedidos.get(1).coupons.length, 0);
});

test("aplicarCupom: cupom inexistente dá 404", async () => {
  const { servico } = montarServico();
  await servico.criar(corpo, "1");
  await recusa(servico.aplicarCupom("1", { code: "NAOEXISTE" }, "1"), 404);
});

test("aplicarCupom: pedido de outro cliente dá 403", async () => {
  const { servico } = montarServico();
  await servico.criar(corpo, "1");
  await recusa(servico.aplicarCupom("1", { code: "PDA15" }, "2"), 403);
});

test("aplicarCupom: pedido inexistente dá 404 e ID inválido dá 400", async () => {
  const { servico } = montarServico();
  await recusa(servico.aplicarCupom("99", { code: "PDA15" }, "1"), 404);
  await recusa(servico.aplicarCupom("abc", { code: "PDA15" }, "1"), 400);
});

test("aplicarCupom: pedido que não está aberto dá 409", async () => {
  const { servico, pedidos } = montarServico();
  await servico.criar(corpo, "1");
  pedidos.get(1).status = "confirmado";

  await recusa(servico.aplicarCupom("1", { code: "BEMVINDO10" }, "1"), 409);
});

test("aplicarCupom: corpo inválido dá 400", async () => {
  const { servico } = montarServico();
  await servico.criar(corpo, "1");

  await recusa(servico.aplicarCupom("1", {}, "1"), 400);
  await recusa(servico.aplicarCupom("1", { code: "PDA15", extra: 1 }, "1"), 400);
});

test("as respostas não expõem dados privados", async () => {
  const { servico } = montarServico();
  await servico.criar(corpo, "1");

  const resposta = JSON.stringify([
    await servico.buscar("1", ana),
    await servico.listar(admin)
  ]);

  for (const privado of ["cpf", "password", "email", "tax_amount", "commission_amount"]) {
    assert.equal(resposta.includes(privado), false, privado);
  }
});

// Erro parecido com o que o Sequelize lança quando o PostgreSQL recusa a FK.
const erroDeChaveEstrangeira = () => {
  const erro = new Error("violates foreign key constraint");
  erro.name = "SequelizeForeignKeyConstraintError";
  return erro;
};

test("criar: chave estrangeira violada (produto removido na hora) dá 409, não 500", async () => {
  const { servico } = montarServico({ falhas: { criarPedido: erroDeChaveEstrangeira() } });
  await recusa(servico.criar(corpo, "1"), 409);
});

test("aplicarCupom: chave estrangeira violada (cupom removido na hora) dá 409, não 500", async () => {
  const { servico } = montarServico({ falhas: { adicionarCupomAoPedido: erroDeChaveEstrangeira() } });
  await servico.criar(corpo, "1");
  await recusa(servico.aplicarCupom("1", { code: "PDA15" }, "1"), 409);
});

test("erros inesperados do banco continuam subindo (viram 500)", async () => {
  const { servico } = montarServico({ falhas: { criarPedido: new Error("falha qualquer") } });
  await assert.rejects(servico.criar(corpo, "1"), (erro) => {
    assert.equal(erro instanceof ErroPedido, false);
    return true;
  });
});
