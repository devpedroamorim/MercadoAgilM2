import { test } from "node:test";
import assert from "node:assert/strict";
import { criarServicoProduto, ErroProduto } from "../src/services/produto.service.js";
import { criarRepositorioProduto } from "../src/repositories/produto.repository.js";

function montarServico(substituicoes = {}) {
    const chamadas = { criar: [], atualizar: [], excluir: [] };

  const servico = criarServicoProduto({
    listarProdutos: async () => [{ id: 1 }, { id: 2 }],
    buscarProdutoPorId: async (id) =>
      [1, 2].includes(id) ? { id, seller_id: 10, version: 3 } : null,
    buscarVendedorPorUsuarioId: async (usuarioId) =>
      ({ 1: { id: 10 }, 2: { id: 20 } })[usuarioId] ?? null,
    categoriaExiste: async (id) => id === 1,
    produtoTemPedidos: async (id) => id === 2,
    criarProduto: async (dados) => {
      chamadas.criar.push(dados);
      return { id: 3, ...dados };
    },
    atualizarProduto: async (id, dados) => {
      chamadas.atualizar.push({ id, dados });
      return { id, ...dados, version: dados.version + 1 };
    },
    excluirProduto: async (id) => {
      chamadas.excluir.push(id);
      return 1;
    },
    ...substituicoes
  });

  return { servico, chamadas };
}

const dadosValidos = { name: "Mouse", price: 120, stock: 20, category_id: 1 };
const edicaoValida = { ...dadosValidos, version: 3 };

const recusa = (promessa, status) =>
  assert.rejects(promessa, (erro) => {
    assert.ok(erro instanceof ErroProduto);
    assert.equal(erro.status, status);
    return true;
  });

test("exige todas as dependências", () => {
  assert.throws(() => criarServicoProduto({}));
  assert.throws(() => criarServicoProduto());
});

test("listar e buscar são públicos", async () => {
  const { servico } = montarServico();
  assert.equal((await servico.listar()).length, 2);
  assert.equal((await servico.buscar("1")).id, 1);
});

test("buscar: ID inválido dá 400 e inexistente dá 404", async () => {
  const { servico } = montarServico();
  await recusa(servico.buscar("abc"), 400);
  await recusa(servico.buscar("0"), 400);
  await recusa(servico.buscar("99"), 404);
});

test("criar: usa o seller_id do vendedor autenticado", async () => {
  const { servico, chamadas } = montarServico();
  const criado = await servico.criar(dadosValidos, "1");
  assert.equal(criado.seller_id, 10);
  assert.equal(chamadas.criar[0].seller_id, 10);
});

test("criar: recusa seller_id enviado pelo cliente (400)", async () => {
  const { servico, chamadas } = montarServico();
  await recusa(servico.criar({ ...dadosValidos, seller_id: 20 }, "1"), 400);
  assert.equal(chamadas.criar.length, 0);
});

test("criar: dados inválidos dão 400", async () => {
  const { servico } = montarServico();
  await recusa(servico.criar({ name: "Mouse" }, "1"), 400);
  await recusa(servico.criar({ ...dadosValidos, price: "120" }, "1"), 400);
});

test("criar: categoria inexistente dá 404", async () => {
  const { servico } = montarServico();
  await recusa(servico.criar({ ...dadosValidos, category_id: 9 }, "1"), 404);
});

test("criar: usuário sem perfil de vendedor dá 403", async () => {
  const { servico } = montarServico();
  await recusa(servico.criar(dadosValidos, "3"), 403);
});

test("atualizar: o dono consegue", async () => {
  const { servico, chamadas } = montarServico();
  const atual = await servico.buscar("1");
  const atualizado = await servico.atualizar("1", { ...dadosValidos, version: atual.version }, "1");
  assert.equal(atualizado.id, 1);
  assert.equal(atualizado.version, 4);
  assert.deepEqual(chamadas.atualizar, [{ id: 1, dados: edicaoValida }]);
});

test("atualizar: versão ausente ou inválida dá 400 antes da gravação", async () => {
  const { servico, chamadas } = montarServico();
  await recusa(servico.atualizar("1", dadosValidos, "1"), 400);
  for (const version of [0, -1, 1.5, "3", null]) {
    await recusa(servico.atualizar("1", { ...dadosValidos, version }, "1"), 400);
  }
  assert.equal(chamadas.atualizar.length, 0);
});

test("atualizar: outro vendedor recebe 403 e nada é alterado", async () => {
  const { servico, chamadas } = montarServico();
  await recusa(servico.atualizar("1", edicaoValida, "2"), 403);
  assert.equal(chamadas.atualizar.length, 0);
});

test("atualizar: produto inexistente dá 404 e categoria inexistente dá 404", async () => {
  const { servico } = montarServico();
  await recusa(servico.atualizar("99", edicaoValida, "1"), 404);
  await recusa(servico.atualizar("1", { ...edicaoValida, category_id: 9 }, "1"), 404);
});

test("excluir: o dono exclui produto sem pedidos", async () => {
  const { servico, chamadas } = montarServico();
  await servico.excluir("1", "1");
  assert.deepEqual(chamadas.excluir, [1]);
});

test("excluir: outro vendedor recebe 403 e nada é excluído", async () => {
  const { servico, chamadas } = montarServico();
  await recusa(servico.excluir("1", "2"), 403);
  assert.equal(chamadas.excluir.length, 0);
});

test("excluir: produto em pedido dá 409 e é preservado", async () => {
  const { servico, chamadas } = montarServico();
  await recusa(servico.excluir("2", "1"), 409);
  assert.equal(chamadas.excluir.length, 0);
});

test("excluir: produto inexistente dá 404", async () => {
  const { servico } = montarServico();
  await recusa(servico.excluir("99", "1"), 404);
});

test("excluir: erro de chave estrangeira do banco vira 409", async () => {
  const servico = criarServicoProduto({
    listarProdutos: async () => [],
    buscarProdutoPorId: async (id) => ({ id, seller_id: 10 }),
    buscarVendedorPorUsuarioId: async () => ({ id: 10 }),
    categoriaExiste: async () => true,
    produtoTemPedidos: async () => false,
    criarProduto: async (d) => d,
    atualizarProduto: async (id, d) => d,
    excluirProduto: async () => {
      const erro = new Error("violação de chave estrangeira");
      erro.name = "SequelizeForeignKeyConstraintError";
      throw erro;
    }
  });

  await recusa(servico.excluir("1", "1"), 409);
});

test("atualizar: produto removido durante a operação dá 404", async () => {
  let existe = true;
  const { servico } = montarServico({
    buscarProdutoPorId: async (id) => existe ? { id, seller_id: 10, version: 3 } : null,
    atualizarProduto: async () => {
      existe = false;
      return null;
    },
  });
  await recusa(servico.atualizar("1", edicaoValida, "1"), 404);
  assert.equal(existe, false);
});

test("atualizar: se o produto mudou durante a gravação, retorna 409 sem repetir o PUT", async () => {
  let version = 3;
  const { servico } = montarServico({
    buscarProdutoPorId: async (id) => ({ id, seller_id: 10, version }),
    atualizarProduto: async () => {
      version++;
      return null;
    },
  });
  await recusa(servico.atualizar("1", edicaoValida, "1"), 409);
  assert.equal(version, 4);
});

test("excluir: nenhuma linha removida durante a operação dá 404", async () => {
  const { servico } = montarServico({
    excluirProduto: async () => 0
  });
  await recusa(servico.excluir("1", "1"), 404);
});

function montarRepositorio(atualizar) {
  return criarRepositorioProduto({
    Product: {
      findAll: async () => [],
      findByPk: async () => { throw new Error("Consulta redundante"); },
      create: async () => null,
      update: atualizar,
      destroy: async () => 0
    },
    Seller: { findOne: async () => null },
    Category: { findByPk: async () => null },
    OrderItem: { count: async () => 0 }
  });
}

test("repositório: atualização retorna o produto atualizado sem nova consulta", async () => {
  const registro = { id: 1, seller_id: 10, ...dadosValidos, price: "120.00", version: 4 };
  const repositorio = montarRepositorio(async (dados, opcoes) => {
    assert.deepEqual(dados, { ...dadosValidos, version: 4 });
    assert.deepEqual(opcoes, { where: { id: 1, version: 3 }, returning: true });
    return [1, [registro]];
  });

  assert.deepEqual(await repositorio.atualizarProduto(1, edicaoValida), {
    ...registro, price: 120
  });
});

test("repositório: atualização sem registros afetados retorna null", async () => {
  const repositorio = montarRepositorio(async () => [0, []]);
  assert.equal(await repositorio.atualizarProduto(1, edicaoValida), null);
});
