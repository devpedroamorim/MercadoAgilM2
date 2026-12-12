import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { criarAplicacao } from "../src/app.js";
import { criarRouterCupons } from "../src/factories/cupom.express.js";
import { gerarTokenAcesso } from "../src/services/token.service.js";

test("cupons exigem administrador e preservam vínculos de pedidos", async (t) => {
  const segredoAnterior = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "a1".repeat(32);
  t.after(() => {
    if (segredoAnterior === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = segredoAnterior;
  });

  const cupons = new Map();
  const cuponsVinculados = new Set();
  const transacao = { LOCK: { UPDATE: "UPDATE" } };
  let proximoId = 1;
  const router = criarRouterCupons({
    sequelize: { transaction: (executar) => executar(transacao) },
    Coupon: {
      async create(dados, { transaction }) {
        assert.equal(transaction, transacao);
        if ([...cupons.values()].some(({ code }) => code === dados.code)) {
          throw Object.assign(new Error(), { name: "SequelizeUniqueConstraintError" });
        }
        const id = proximoId++;
        const registro = {
          ...dados,
          id,
          value: String(dados.value),
          minimum_value: String(dados.minimum_value),
          async destroy({ transaction }) {
            assert.equal(transaction, transacao);
            cupons.delete(id);
          },
        };
        cupons.set(id, registro);
        return registro;
      },
      async findAll() {
        return [...cupons.values()];
      },
      async findByPk(id, { transaction, lock }) {
        assert.equal(transaction, transacao);
        assert.equal(lock, transacao.LOCK.UPDATE);
        return cupons.get(id);
      },
    },
    OrderCoupon: {
      async findOne({ where: { coupon_id }, transaction }) {
        assert.equal(transaction, transacao);
        return cuponsVinculados.has(coupon_id) ? { coupon_id, order_id: 1 } : null;
      },
    },
  });
  const app = criarAplicacao({ rotasPorRecurso: { cupons: router }, logger() {} });
  const servidor = app.listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve) => servidor.close(resolve)));
  await once(servidor, "listening");

  const base = `http://127.0.0.1:${servidor.address().port}/cupons`;
  const admin = gerarTokenAcesso({ id: 1, papel: "admin" });
  const cliente = gerarTokenAcesso({ id: 2, papel: "cliente" });
  const vendedor = gerarTokenAcesso({ id: 3, papel: "vendedor" });

  async function chamar(method, sufixo, status, token, dados) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const resposta = await fetch(base + sufixo, { method, headers, body: JSON.stringify(dados) });
    const corpo = await resposta.json();
    assert.equal(resposta.status, status, JSON.stringify(corpo));
    if (status >= 400) assert.ok(Array.isArray(corpo.erros));
    return corpo;
  }

  const dados = {
    code: "BEMVINDO10", type: "percentual", value: 10,
    expires_at: "2099-12-31T23:59:59-03:00", minimum_value: 50, cumulative: true,
  };

  await chamar("GET", "", 401);
  await chamar("GET", "", 403, cliente);
  await chamar("POST", "", 403, cliente, dados);
  await chamar("DELETE", "/1", 403, cliente);
  await chamar("GET", "", 403, vendedor);
  await chamar("POST", "", 403, vendedor, dados);
  await chamar("DELETE", "/1", 403, vendedor);
  assert.deepEqual(await chamar("GET", "", 200, admin), []);
  await chamar("POST", "", 400, admin, { codigo: "LEGADO" });
  await chamar("POST", "", 400, admin, { ...dados, type: "frete" });
  const cadastrado = await chamar("POST", "", 201, admin, dados);
  assert.deepEqual(cadastrado, { ...dados, id: 1, expires_at: new Date(dados.expires_at).toISOString() });
  await chamar("POST", "", 409, admin, { ...dados, code: "bemvindo10" });

  await chamar("DELETE", "/BEMVINDO10", 400, admin);
  await chamar("DELETE", "/0", 400, admin);
  await chamar("DELETE", "/999", 404, admin);

  const vinculado = await chamar("POST", "", 201, admin, { ...dados, code: "VINCULADO" });
  cuponsVinculados.add(vinculado.id);
  await chamar("DELETE", `/${vinculado.id}`, 409, admin);
  assert.deepEqual(await chamar("DELETE", `/${cadastrado.id}`, 200, admin), {
    message: "Cupom excluído com sucesso.",
  });
  assert.equal(cupons.has(cadastrado.id), false);
  assert.deepEqual(await chamar("GET", "", 200, admin), [vinculado]);
  await chamar("DELETE", `/${cadastrado.id}`, 404, admin);
  const recadastrado = await chamar("POST", "", 201, admin, { ...dados, code: " bemvindo10 " });
  assert.equal(recadastrado.code, cadastrado.code);
  assert.notEqual(recadastrado.id, cadastrado.id);

  await t.test("cadastro limita o código após converter para maiúsculas", async () => {
    const limite = await chamar("POST", "", 201, admin, { ...dados, code: "ß".repeat(127) + "a" });
    assert.equal(limite.code, "S".repeat(254) + "A");

    const quantidadeAntes = cupons.size;
    await chamar("POST", "", 400, admin, { ...dados, code: "ß".repeat(128) });
    assert.equal(cupons.size, quantidadeAntes);
  });
});
