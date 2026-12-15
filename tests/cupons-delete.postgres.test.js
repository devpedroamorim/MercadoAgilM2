import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { setTimeout as aguardar } from "node:timers/promises";
import { test } from "node:test";
import { Sequelize, QueryTypes } from "sequelize";
import { criarAplicacao } from "../src/app.js";
import { criarRouterCupons } from "../src/factories/cupom.express.js";
import { initModels } from "../src/models/db/index.js";
import { gerarTokenAcesso } from "../src/services/token.service.js";

const urlTeste = process.env.TEST_DATABASE_URL;

// Banco exclusivo de testes e schema aleatório. Não usa DATABASE_URL,
// não roda migrations nem altera registros existentes da aplicação.
test("PostgreSQL real: DELETE de cupons preserva vínculos, bloqueios e contrato HTTP", {
  skip: !urlTeste && "Configure TEST_DATABASE_URL para um banco exclusivo de testes.",
  timeout: 60000,
}, async (t) => {
  const anterior = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "a1".repeat(32);
  const schema = "teste_cupons_" + randomUUID().replaceAll("-", "");
  const nomeSchema = '"' + schema + '"';
  const sequelize = new Sequelize(urlTeste, {
    dialect: "postgres",
    logging: false,
    define: { schema },
    dialectOptions: { statement_timeout: 10000 },
    pool: { max: 5, min: 0, acquire: 10000 },
  });
  let criado = false;
  let servidor;

  t.after(async () => {
    if (anterior === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = anterior;
    try {
      if (servidor) await new Promise((resolve) => servidor.close(resolve));
      if (criado) await sequelize.query(`DROP SCHEMA ${nomeSchema} CASCADE`);
    } finally {
      await sequelize.close();
    }
  });

  await sequelize.query(`CREATE SCHEMA ${nomeSchema}`);
  criado = true;
  // Estrutura mínima fiel aos campos dos cupons e à FK RESTRICT das migrations.
  // O pedido só precisa de ID nesta prova isolada, sem fluxo de criação de pedido.
  await sequelize.query(`
    CREATE TABLE ${nomeSchema}.coupons (
      id SERIAL PRIMARY KEY,
      code VARCHAR(255) NOT NULL UNIQUE,
      type VARCHAR(255) NOT NULL,
      value DECIMAL(12,2) NOT NULL CHECK (value >= 0),
      expires_at TIMESTAMPTZ NOT NULL,
      minimum_value DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (minimum_value >= 0),
      cumulative BOOLEAN NOT NULL DEFAULT FALSE
    );
    CREATE TABLE ${nomeSchema}.orders (id INTEGER PRIMARY KEY);
    CREATE TABLE ${nomeSchema}.order_coupons (
      order_id INTEGER NOT NULL REFERENCES ${nomeSchema}.orders(id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
      coupon_id INTEGER NOT NULL CONSTRAINT order_coupons_coupon_id_fkey
        REFERENCES ${nomeSchema}.coupons(id) ON UPDATE CASCADE ON DELETE RESTRICT,
      PRIMARY KEY (order_id, coupon_id)
    );
    CREATE INDEX ON ${nomeSchema}.order_coupons(coupon_id);
    INSERT INTO ${nomeSchema}.orders(id) VALUES (1);
    INSERT INTO ${nomeSchema}.coupons(code, type, value, expires_at) VALUES
      ('VINCULADO', 'fixo', 10, '2099-12-31T23:59:59Z'),
      ('LIVRE', 'fixo', 10, '2099-12-31T23:59:59Z'),
      ('FALLBACK', 'fixo', 10, '2099-12-31T23:59:59Z'),
      ('CONCORRENTE', 'fixo', 10, '2099-12-31T23:59:59Z');
    INSERT INTO ${nomeSchema}.order_coupons(order_id, coupon_id) VALUES (1, 1), (1, 3);
  `);

  const { Coupon, OrderCoupon } = initModels(sequelize);
  assert.equal(Coupon.getTableName().schema, schema);
  assert.equal(OrderCoupon.getTableName().schema, schema);

  let falhaReal;
  let ignorarConsulta = false;

  // O serviço, a transação, o modelo e o DELETE são reais.
  // Apenas no cenário de fallback, oculta-se a resposta da consulta preventiva
  // para exercitar o erro real da FK. Não é a corrida normal de cupons.
  const router = criarRouterCupons({
    sequelize,
    Coupon: {
      async findByPk(...args) {
        const cupom = await Coupon.findByPk(...args);
        if (cupom && ignorarConsulta) {
          const destruir = cupom.destroy.bind(cupom);
          cupom.destroy = async (...opcoes) => {
            try {
              return await destruir(...opcoes);
            } catch (erro) {
              falhaReal = erro;
              throw erro;
            }
          };
        }
        return cupom;
      },
      create: (...args) => Coupon.create(...args),
      findAll: (...args) => Coupon.findAll(...args),
    },
    OrderCoupon: {
      findOne: (opcoes) => ignorarConsulta
        ? Promise.resolve(null)
        : OrderCoupon.findOne(opcoes),
    },
  });

  const app = criarAplicacao({ rotasPorRecurso: { cupons: router }, logger() {} });
  servidor = app.listen(0, "127.0.0.1");
  await once(servidor, "listening");
  const base = `http://127.0.0.1:${servidor.address().port}/cupons`;
  const admin = gerarTokenAcesso({ id: 1, papel: "admin" });
  const cliente = gerarTokenAcesso({ id: 2, papel: "cliente" });
  const vendedor = gerarTokenAcesso({ id: 3, papel: "vendedor" });

  async function excluir(id, token, status, corpo) {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const resposta = await fetch(`${base}/${id}`, {
      method: "DELETE", headers, signal: AbortSignal.timeout(15000),
    });
    const dados = await resposta.json();
    assert.equal(resposta.status, status, JSON.stringify(dados));
    if (corpo) assert.deepEqual(dados, corpo);
  }

  async function preservado(id) {
    assert.ok(await Coupon.findByPk(id));
    assert.equal(await OrderCoupon.count({ where: { coupon_id: id } }), 1);
  }
  const conflito = { erros: ["Cupom associado a um pedido."] };

  await excluir(2, undefined, 401);
  await excluir(2, cliente, 403);
  await excluir(2, vendedor, 403);
  assert.ok(await Coupon.findByPk(2));
  await excluir(0, admin, 400);
  await excluir(999, admin, 404, { erros: ["Cupom não encontrado."] });
  await excluir(1, admin, 409, conflito);
  await preservado(1);
  await excluir(2, admin, 200, { message: "Cupom excluído com sucesso." });
  assert.equal(await Coupon.findByPk(2), null);
  await excluir(2, admin, 404, { erros: ["Cupom não encontrado."] });

  ignorarConsulta = true;
  try {
    await excluir(3, admin, 409, conflito);
  } finally {
    ignorarConsulta = false;
  }
  assert.ok(falhaReal, "O erro da FK precisa vir do PostgreSQL.");
  const codigo = falhaReal.original?.code ?? falhaReal.parent?.code ?? falhaReal.code;
  const restricao = falhaReal.original?.constraint ?? falhaReal.parent?.constraint;
  assert.ok(["23001", "23503"].includes(codigo), "SQLSTATE inesperado: " + codigo);
  assert.equal(restricao, "order_coupons_coupon_id_fkey");
  await preservado(3);
  t.diagnostic(`FK real: ${codigo} (${falhaReal.name}); cupom e vínculo preservados.`);

  // Concorrência real: uma segunda transação vincula o cupom e mantém
  // KEY SHARE. A exclusão precisa aguardar FOR UPDATE e, após o commit,
  // encontrar o vínculo e responder 409 pela consulta normal.
  const transacao = await sequelize.transaction();
  let pendente;
  try {
    const [{ pid }] = await sequelize.query("SELECT pg_backend_pid() AS pid", {
      transaction: transacao, type: QueryTypes.SELECT,
    });
    await Coupon.findByPk(4, { transaction: transacao, lock: transacao.LOCK.KEY_SHARE });
    await OrderCoupon.create({ order_id: 1, coupon_id: 4 }, { transaction: transacao });
    pendente = excluir(4, admin, 409, conflito).then(
      () => ({ ok: true }),
      (erro) => ({ ok: false, erro }),
    );

    let bloqueado = false;
    for (let tentativa = 0; tentativa < 160; tentativa++) {
      const [linha] = await sequelize.query(
        "SELECT EXISTS (SELECT 1 FROM pg_stat_activity a WHERE a.datname = current_database() AND :pid = ANY(pg_blocking_pids(a.pid))) AS bloqueado",
        { replacements: { pid }, type: QueryTypes.SELECT },
      );
      if (linha.bloqueado) {
        bloqueado = true;
        break;
      }
      await aguardar(25);
    }
    assert.ok(bloqueado, "DELETE não aguardou o bloqueio da transação de vínculo.");
    await transacao.commit();
    const resultado = await pendente;
    if (!resultado.ok) throw resultado.erro;
  } finally {
    if (!transacao.finished) await transacao.rollback();
    if (pendente) await pendente;
  }
  await preservado(4);
  t.diagnostic("Concorrência real: DELETE aguardou KEY SHARE, retornou 409 e preservou o vínculo.");
});
