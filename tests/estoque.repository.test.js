import assert from "node:assert/strict";
import { test } from "node:test";
import { criarRepositorioEstoque } from "../src/repositories/estoque.repository.js";

test("devolução acima do limite impede qualquer UPDATE, inclusive dos itens válidos", async () => {
  const update = () => assert.fail("O lote inteiro deve ser validado antes de gravar.");
  const produtos = [
    { id: 1, name: "Mouse", stock: 4, update },
    { id: 2, name: "Livro", stock: 2_147_483_647, update },
    { id: 3, name: "Fone", stock: 2_147_483_646, update },
  ];
  const repositorio = criarRepositorioEstoque({ Product: { findAll: async () => produtos } });
  const estoque = await repositorio.bloquearEstoque(
    produtos.map(({ id }) => ({ product_id: id })), { LOCK: { UPDATE: "UPDATE" } },
  );

  estoque.devolver([
    { produto: produtos[0], quantidade: 1 },
    { produto: produtos[1], quantidade: 1 },
    { produto: produtos[2], quantidade: 2 },
  ]);
  assert.deepEqual(await estoque.salvarAlteracoes(), [
    "A devolução de Livro ultrapassaria o limite de estoque de 2147483647 unidades.",
    "A devolução de Fone ultrapassaria o limite de estoque de 2147483647 unidades.",
  ]);
});
