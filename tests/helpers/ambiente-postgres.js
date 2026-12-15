import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { setTimeout as aguardar } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import pg from "pg";
import { Sequelize } from "sequelize";
import { criarAplicacao } from "../../src/app.js";
import { initModels } from "../../src/models/db/index.js";
import { gerarTokenAcesso } from "../../src/services/token.service.js";

const executar = promisify(execFile);
const raiz = fileURLToPath(new URL("../../", import.meta.url));
const cli = fileURLToPath(new URL("../../node_modules/sequelize-cli/lib/sequelize", import.meta.url));

export const urlTeste = process.env.PEDIDOS_TEST_DATABASE_URL;

export async function prepararAmbientePostgres(t, criarRotas) {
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

  t.after(async () => {
    if (segredoAnterior === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = segredoAnterior;
    try {
      if (servidor) await new Promise((resolve) => servidor.close(resolve));
      await sequelize.close();
      await dados.end();
      if (bancoCriado) await controle.query(`DROP DATABASE "${nomeBanco}"`);
    } finally {
      await controle.end();
    }
  });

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
  const app = criarAplicacao({ rotasPorRecurso: criarRotas(dependencias), logger() {} });
  servidor = app.listen(0, "127.0.0.1");
  await once(servidor, "listening");
  const base = `http://127.0.0.1:${servidor.address().port}`;
  const usuarios = (await dados.query("SELECT id, role FROM users ORDER BY id")).rows;
  const token = (papel) => gerarTokenAcesso({ id: usuarios.find(({ role }) => role === papel).id, papel });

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

  async function esperarLock(condicao) {
    for (let tentativa = 0; tentativa < 200; tentativa++) {
      const { rows: [{ pendente }] } = await dados.query(`SELECT EXISTS (${condicao}) AS pendente`);
      if (pendente) return;
      await aguardar(20);
    }
    assert.fail("A operação concorrente não chegou ao bloqueio esperado.");
  }

  return { chamar, dados, dependencias, esperarLock, token, usuarios };
}
