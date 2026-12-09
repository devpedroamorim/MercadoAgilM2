import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";
import { setTimeout as aguardar } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import pg from "pg";
import { Sequelize } from "sequelize";
import { criarAplicacao } from "../src/app.js";
import { criarRouterCupons } from "../src/factories/cupom.express.js";
import { criarRouterPedidos } from "../src/factories/pedido-oficial.express.js";
import { initModels } from "../src/models/db/index.js";
import { gerarTokenAcesso } from "../src/services/token.service.js";

const executar = promisify(execFile);
const raiz = fileURLToPath(new URL("../", import.meta.url));
const cli = fileURLToPath(new URL("../node_modules/sequelize-cli/lib/sequelize", import.meta.url));
const urlTeste = process.env.PEDIDOS_TEST_DATABASE_URL;

test("Cupons e Pedidos preservam vínculos e fazem rollback em PostgreSQL", {
  skip: !urlTeste && "Configure PEDIDOS_TEST_DATABASE_URL para habilitar o teste com banco real.",
  timeout: 60000,
}, async () => {
  const nomeBanco = "teste_pedidos_" + randomBytes(8).toString("hex");
  const url = new URL(urlTeste);
  assert.ok(["postgres:", "postgresql:"].includes(url.protocol));
  const controle = new pg.Client({ connectionString: url.href });
  url.pathname = "/" + nomeBanco;
  const dados = new pg.Client({ connectionString: url.href });
  const sequelize = new Sequelize(url.href, {
    logging: false,
    dialectOptions: { statement_timeout: 10000 },
  });
  const segredoAnterior = process.env.JWT_SECRET;
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  let bancoCriado = false;
  let servidor;

  try {
    await controle.connect();
    await controle.query(`CREATE DATABASE "${nomeBanco}"`);
    bancoCriado = true;
    await dados.connect();
    const env = { ...process.env, DATABASE_URL: url.href, NODE_ENV: "development" };
    for (const comando of ["db:migrate", "db:seed:all"]) {
      await executar(process.execPath, [cli, comando, "--options-path", ".sequelizerc.cjs"], {
        cwd: raiz, env, timeout: 15000,
      });
    }

    const dependencias = { sequelize, ...initModels(sequelize) };
    const app = criarAplicacao({
      rotasPorRecurso: {
        cupons: criarRouterCupons(dependencias),
        pedidos: criarRouterPedidos(dependencias),
      },
      logger() {},
    });
    servidor = app.listen(0, "127.0.0.1");
    await once(servidor, "listening");
    const base = `http://127.0.0.1:${servidor.address().port}`;
    const usuarios = (await dados.query("SELECT id, role FROM users ORDER BY id")).rows;
    const token = (papel) => gerarTokenAcesso({ id: usuarios.find(({ role }) => role === papel).id, papel });
    const cliente = token("cliente");
    const admin = token("admin");
    const vendedor = token("vendedor");

    async function chamar(method, path, token, body, status) {
      const headers = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;
      const resposta = await fetch(base + path, {
        method, headers, body: JSON.stringify(body), signal: AbortSignal.timeout(12000),
      });
      const data = await resposta.json();
      if (Number.isInteger(status)) assert.equal(resposta.status, status, JSON.stringify(data));
      return { status: resposta.status, data };
    }

    const cadastrar = async (code, status = 201) => chamar("POST", "/cupons", admin, {
      code, type: "fixo", value: 15, expires_at: "2099-12-31T23:59:59Z", cumulative: true,
    }, status);
    const excluir = (id, status) => chamar("DELETE", `/cupons/${id}`, admin, undefined, status);
    const ids = (await dados.query("SELECT id FROM products WHERE name IN ('Mouse', 'Livro de JavaScript')")).rows;
    const criarPedido = async () => (await chamar("POST", "/pedidos", cliente, {
      items: ids.map(({ id }) => ({ product_id: id, quantity: 1 })),
    }, 201)).data;
    const aplicar = (pedido, cupom, status) => chamar(
      "POST", `/pedidos/${pedido.id}/cupons`, cliente, { code: cupom.code }, status,
    );
    const vinculos = (pedido, cupom) => dados.query(
      "SELECT 1 FROM order_coupons WHERE order_id = $1 AND coupon_id = $2", [pedido.id, cupom.id],
    );

    await chamar("GET", "/cupons", undefined, undefined, 401);
    await chamar("GET", "/cupons", cliente, undefined, 403);
    await chamar("GET", "/cupons", vendedor, undefined, 403);
    const aceite = await criarPedido();
    for (const code of ["BEMVINDO10", "PDA15"]) {
      await aplicar(aceite, { code }, 200);
    }
    const { data: confirmado } = await chamar(
      "POST", `/pedidos/${aceite.id}/confirmar`, cliente, undefined, 200,
    );
    assert.deepEqual([confirmado.total, confirmado.shipping, confirmado.taxes], [193, 28, 14.4]);

    const primeiro = (await cadastrar("TESTE-RECADASTRO")).data;
    await excluir(primeiro.id, 200);
    const novo = (await cadastrar(" teste-recadastro ")).data;
    assert.equal(novo.code, primeiro.code);
    assert.notEqual(novo.id, primeiro.id);

    const cadastros = await Promise.all([
      cadastrar("TESTE-UNIQUE", null),
      cadastrar("TESTE-UNIQUE", null),
    ]);
    assert.deepEqual(cadastros.map(({ status }) => status).sort(), [201, 409]);

    const apagado = (await cadastrar("TESTE-EXCLUIDO")).data;
    const pedidoSemCupom = await criarPedido();
    await excluir(apagado.id, 200);
    await aplicar(pedidoSemCupom, apagado, 404);

    const pedido = await criarPedido();
    const vinculado = (await cadastrar("TESTE-VINCULADO")).data;
    const trava = 8137029;
    await dados.query(`
      CREATE FUNCTION teste_esperar_pedido() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN PERFORM pg_advisory_xact_lock(${trava}); RETURN NEW; END $$`);
    await dados.query(`
      CREATE TRIGGER teste_esperar_pedido BEFORE UPDATE ON orders FOR EACH ROW
      WHEN (OLD.id = ${pedido.id}) EXECUTE FUNCTION teste_esperar_pedido()`);
    const esperarLock = async (condicao) => {
      for (let tentativa = 0; tentativa < 200; tentativa++) {
        const { rows: [{ pendente }] } = await dados.query(`SELECT EXISTS (${condicao}) AS pendente`);
        if (pendente) return;
        await aguardar(20);
      }
      assert.fail("A operação concorrente não chegou ao bloqueio esperado.");
    };

    await dados.query("SELECT pg_advisory_lock($1)", [trava]);
    const operacoes = [];
    try {
      operacoes.push(aplicar(pedido, vinculado, 200));
      await esperarLock(`SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND objid = ${trava} AND NOT granted`);
      operacoes.push(excluir(vinculado.id, 409));
      await esperarLock(`SELECT 1 FROM pg_stat_activity WHERE datname = current_database()
        AND wait_event_type = 'Lock' AND query LIKE '%coupons%FOR UPDATE%'`);
    } finally {
      await dados.query("SELECT pg_advisory_unlock($1)", [trava]);
      const resultados = await Promise.allSettled(operacoes);
      for (const resultado of resultados) {
        if (resultado.status === "rejected") throw resultado.reason;
      }
    }
    assert.equal((await vinculos(pedido, vinculado)).rowCount, 1);
    await assert.rejects(dados.query("DELETE FROM coupons WHERE id = $1", [vinculado.id]), { code: "23503" });

    const pedidoComFalha = await criarPedido();
    const cupomComFalha = (await cadastrar("TESTE-ROLLBACK")).data;
    await dados.query(`
      CREATE FUNCTION teste_falhar_pedido() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Falha simulada na atualização do pedido'; END $$`);
    await dados.query(`
      CREATE TRIGGER teste_falhar_pedido BEFORE UPDATE ON orders FOR EACH ROW
      WHEN (OLD.id = ${pedidoComFalha.id}) EXECUTE FUNCTION teste_falhar_pedido()`);
    await aplicar(pedidoComFalha, cupomComFalha, 500);
    assert.equal((await vinculos(pedidoComFalha, cupomComFalha)).rowCount, 0);
    assert.deepEqual((await dados.query("SELECT discount FROM orders WHERE id = $1", [pedidoComFalha.id])).rows,
      [{ discount: "0.00" }]);
    await excluir(cupomComFalha.id, 200);
  } finally {
    if (segredoAnterior === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = segredoAnterior;
    if (servidor) await new Promise((resolve) => servidor.close(resolve));
    await sequelize.close();
    await dados.end();
    try {
      if (bancoCriado) await controle.query(`DROP DATABASE "${nomeBanco}"`);
    } finally {
      await controle.end();
    }
  }
});
