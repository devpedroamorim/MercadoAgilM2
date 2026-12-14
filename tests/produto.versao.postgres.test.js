import assert from "node:assert/strict";
import { test } from "node:test";
import { Router } from "express";
import { criarModuloPedido } from "../src/factories/pedido.factory.js";
import { criarModuloProduto } from "../src/factories/produto.factory.js";
import { gerarTokenAcesso } from "../src/services/token.service.js";
import { prepararAmbientePostgres, urlTeste } from "./helpers/ambiente-postgres.js";

function edicao({ name, price, stock, category_id, version }) {
  return { name, price: Number(price), stock, category_id, version };
}

function verificarConflito(resposta) {
  assert.equal(resposta.status, 409);
  assert.deepEqual(resposta.data, {
    erros: ["Produto alterado desde a consulta. Recarregue e revise os dados antes de salvar."],
  });
}

test("Produtos e Pedidos: controle de versão no PostgreSQL", {
  skip: !urlTeste && "Configure PEDIDOS_TEST_DATABASE_URL para habilitar PostgreSQL.",
  timeout: 60000,
}, async (t) => {
  const { chamar, dados, token, esperarLock, dependencias } = await prepararAmbientePostgres(t, (modelos) => {
    const pedidos = Router();
    const produtos = Router();
    criarModuloPedido(modelos).configurarRotas(pedidos);
    criarModuloProduto(modelos).configurarRotas(produtos);
    return { pedidos, produtos };
  });
  const { rows: [mouse] } = await dados.query(`
    SELECT p.id, s.user_id FROM products p JOIN sellers s ON s.id = p.seller_id
    WHERE p.name = 'Mouse'`);
  const vendedor = gerarTokenAcesso({ id: mouse.user_id, papel: "vendedor" });
  const cliente = token("cliente");
  const rota = `/produtos/${mouse.id}`;
  const ler = async () => (await chamar("GET", rota, null, undefined, 200)).data;
  const salvar = (body) => chamar("PUT", rota, vendedor, body);
  const produto = async () =>
    (await dados.query("SELECT * FROM products WHERE id = $1", [mouse.id])).rows[0];
  const estado = async (id) =>
    (await dados.query("SELECT status FROM orders WHERE id = $1", [id])).rows[0].status;
  const criarPedido = async () => (await chamar("POST", "/pedidos", cliente, {
    items: [{ product_id: mouse.id, quantity: 1 }],
  }, 201)).data.id;
  const movimentar = (id, acao, status = 200) =>
    chamar("POST", `/pedidos/${id}/${acao}`, cliente, undefined, status);

  await t.test("teste B: PUT do GET anterior à confirmação não desfaz a baixa", async (t) => {
    const original = await ler();
    const inicial = await produto();
    const { rows: [outra] } = await dados.query(
      "SELECT id FROM categories WHERE id <> $1 ORDER BY id LIMIT 1", [original.category_id],
    );
    const rascunho = {
      ...edicao(original), name: "Mouse editado", price: 149.90, category_id: outra.id,
    };
    const id = await criarPedido();
    const confirmacao = await movimentar(id, "confirmar");
    const confirmado = await produto();
    const resposta = await salvar(rascunho);
    const aposPut = await produto();
    const statusAposPut = await estado(id);
    const cancelamento = await movimentar(id, "cancelar");
    const cancelado = await produto();
    const repeticao = await movimentar(id, "cancelar", 409);
    const repetido = await produto();
    const statusFinal = await estado(id);
    const etapas = [inicial, confirmado, aposPut, cancelado, repetido];
    const saldos = etapas.map((p) => p.stock);
    t.diagnostic(JSON.stringify({
      saldos, versoes: etapas.map((p) => p.version ?? null), versaoGet: original.version ?? null,
      http: { confirmar: confirmacao.status, put: resposta.status, cancelar: cancelamento.status,
        repetir: repeticao.status },
      statusAposPut, statusFinal,
      produtoAposPut: { ...edicao(aposPut), version: aposPut.version ?? null, seller_id: aposPut.seller_id },
    }));

    assert.equal(original.stock, 5);
    assert.deepEqual({ saldos, put: resposta.status, statusAposPut, statusFinal },
      { saldos: [5, 4, 4, 5, 5], put: 409, statusAposPut: "confirmado", statusFinal: "cancelado" });
    verificarConflito(resposta);
    assert.ok(Number.isInteger(original.version) && original.version > 0);
    assert.equal(inicial.version, original.version);
    assert.deepEqual(confirmado, { ...inicial, stock: 4, version: original.version + 1 });
    assert.deepEqual(aposPut, confirmado);
    assert.deepEqual(cancelado, { ...inicial, version: original.version + 2 });
    assert.deepEqual(repetido, cancelado);
  });

  await t.test("saldo de volta a 5 não revalida o formulário antigo (ABA)", async () => {
    const original = await ler();
    assert.equal(original.stock, 5);
    const id = await criarPedido();
    await movimentar(id, "confirmar");
    assert.equal((await produto()).stock, 4);
    await movimentar(id, "cancelar");
    const atual = await produto();
    assert.equal(atual.stock, 5);
    assert.equal(atual.version, original.version + 2);
    verificarConflito(await salvar({ ...edicao(original), name: "Edição antiga" }));
    assert.deepEqual(await produto(), atual);
    assert.equal(await estado(id), "cancelado");
  });

  await t.test("novo GET após o conflito permite reposição deliberada", async () => {
    const original = await ler();
    const id = await criarPedido();
    await movimentar(id, "confirmar");
    const confirmado = await produto();
    verificarConflito(await salvar(edicao(original)));
    assert.deepEqual(await produto(), confirmado);
    const atual = await ler();
    assert.equal(atual.version, original.version + 1);
    assert.equal(atual.stock, original.stock - 1);
    const reposicao = await salvar({ ...edicao(atual), stock: atual.stock + 1 });
    assert.equal(reposicao.status, 200);
    assert.equal(reposicao.data.version, atual.version + 1);
    const reposto = await produto();
    assert.deepEqual(reposto, { ...confirmado, stock: original.stock, version: atual.version + 1 });
    await movimentar(id, "cancelar");
    assert.deepEqual(await produto(), { ...reposto, stock: original.stock + 1, version: reposto.version + 1 });
    assert.equal(await estado(id), "cancelado");
  });

  await t.test("duas edições da mesma versão disputam a linha e somente a primeira grava", async (t) => {
    const antes = await produto();
    const base = edicao(await ler());
    const primeira = { ...base, name: "Mouse vencedor", stock: base.stock + 2 };
    const segunda = { ...base, name: "Mouse obsoleto", stock: base.stock + 4 };
    const pendentes = [];
    // A conexão de observação é independente da transação que segura a linha.
    const aguardarEdicoes = (quantidade) => esperarLock(`
      SELECT 1 FROM pg_stat_activity WHERE datname = current_database()
      AND wait_event_type = 'Lock' AND query ILIKE '%UPDATE%products%'
      AND cardinality(pg_blocking_pids(pid)) > 0 HAVING COUNT(*) = ${quantidade}`);
    let respostas;
    try {
      await dependencias.sequelize.transaction(async (transaction) => {
        await dependencias.Product.findByPk(mouse.id, { transaction, lock: transaction.LOCK.UPDATE });
        pendentes.push(salvar(primeira));
        await aguardarEdicoes(1);
        pendentes.push(salvar(segunda));
        await aguardarEdicoes(2);
      });
    } finally {
      respostas = await Promise.all(pendentes);
    }
    const [vencedora, conflito] = respostas;
    const depois = await produto();
    t.diagnostic(JSON.stringify({ http: respostas.map((r) => r.status), stock: depois.stock, version: depois.version }));
    assert.equal(vencedora.status, 200);
    verificarConflito(conflito);
    assert.deepEqual(depois, { ...antes, name: primeira.name, stock: primeira.stock, version: base.version + 1 });
    assert.deepEqual(edicao(vencedora.data), { ...primeira, version: base.version + 1 });
  });

  await t.test("PUT sem versão ou com versão inválida não altera o produto", async () => {
    const antes = await produto();
    const base = edicao(await ler());
    for (const version of [undefined, null, 0, -1, 1.5, String(base.version), 2147483648]) {
      const resposta = await salvar({ ...base, stock: 99, version });
      assert.equal(resposta.status, 400, `version=${version}`);
      assert.ok(Array.isArray(resposta.data.erros) && resposta.data.erros.length > 0);
      assert.deepEqual(await produto(), antes);
    }
  });

  await t.test("PUT preserva autenticação, propriedade e produto inexistente", async () => {
    const antes = await produto();
    const corpo = { ...edicao(await ler()), stock: 99 };
    const { rows: [outro] } = await dados.query(
      "SELECT user_id FROM sellers WHERE user_id <> $1 LIMIT 1", [mouse.user_id],
    );
    const terceiro = gerarTokenAcesso({ id: outro.user_id, papel: "vendedor" });
    await chamar("PUT", rota, null, corpo, 401);
    await chamar("PUT", rota, cliente, corpo, 403);
    await chamar("PUT", rota, terceiro, corpo, 403);
    await chamar("PUT", "/produtos/2147483647", vendedor, corpo, 404);
    assert.deepEqual(await produto(), antes);
  });
});
