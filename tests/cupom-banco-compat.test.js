import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { Sequelize } from "sequelize";
import { definirCupomModel } from "../src/models/CupomModel.js";
import {
  criarCriarCupomController,
  criarListarCuponsController,
} from "../src/controllers/cupom.controller.js";

const require = createRequire(import.meta.url);
const migration = require("../migrations/20261204154500-create-cupons.js");

test("Cupom usa a tabela coupons e as colunas do DER da PR #24", () => {
  // Nenhuma conexao com o PostgreSQL e aberta neste teste.
  const sequelize = new Sequelize(
    "postgres://teste:teste@127.0.0.1:5432/teste",
    { dialect: "postgres", logging: false }
  );
  const Cupom = definirCupomModel(sequelize);
  const campos = Cupom.getAttributes();

  assert.equal(Cupom.getTableName(), "coupons");
  for (const [atributo, coluna] of Object.entries({
    codigo: "code",
    tipo: "type",
    valor: "value",
    validade: "expires_at",
    valorMinimo: "minimum_value",
    cumulativo: "cumulative",
  })) {
    assert.equal(campos[atributo].field, coluna);
  }
  assert.equal(Cupom.options.paranoid, true);
  assert.equal(Cupom.options.deletedAt, "deleted_at");
});

test("migration reaproveita coupons e cria somente a coluna deleted_at", async () => {
  const chamadas = [];
  const queryInterface = {
    async describeTable(nome) {
      assert.equal(nome, "coupons");
      return { id: {}, code: {} };
    },
    async addColumn(nome, coluna, options) {
      chamadas.push({ nome, coluna, nullable: options.allowNull });
    },
  };
  await migration.up(queryInterface, { DATE: "DATE" });
  assert.deepEqual(chamadas, [
    { nome: "coupons", coluna: "deleted_at", nullable: true },
  ]);
});

test("POST /cupons adapta o contrato HTTP para o servico e devolve campos em ingles", async () => {
  let recebidos;
  const controller = criarCriarCupomController(async (dados) => {
    recebidos = dados;
    return {
      id: 8,
      codigo: dados.codigo,
      tipo: dados.tipo,
      valor: dados.valor,
      validade: dados.validade,
      valorMinimo: dados.valorMinimo,
      cumulativo: dados.cumulativo,
    };
  });
  const req = {
    body: {
      code: "BEMVINDO10",
      type: "percentual",
      value: 10,
      expires_at: "2027-06-30T23:59:59-03:00",
      minimum_value: 50,
      cumulative: true,
    },
  };
  let status;
  let saida;
  const res = {
    status(codigo) { status = codigo; return this; },
    json(dados) { saida = dados; return this; },
  };
  await controller(req, res, (erro) => { throw erro; });
  assert.equal(status, 201);
  assert.equal(recebidos.codigo, "BEMVINDO10");
  assert.equal(recebidos.tipo, "percentual");
  assert.equal(recebidos.valorMinimo, 50);
  assert.deepEqual(saida, { id: 8, ...req.body });
});

test("GET /cupons retorna formato ingles mesmo com servico em portugues", async () => {
  const controller = criarListarCuponsController(async () => [{
    id: 3, codigo: "PDA15", tipo: "fixo", valor: "15.00",
    validade: "2027-06-30", valorMinimo: "100.00", cumulativo: false,
  }]);
  let saida;
  const res = {
    status(codigo) { assert.equal(codigo, 200); return this; },
    json(dados) { saida = dados; return this; },
  };
  await controller({}, res, (erro) => { throw erro; });
  assert.deepEqual(saida, [{
    id: 3, code: "PDA15", type: "fixo", value: 15,
    expires_at: "2027-06-30", minimum_value: 100, cumulative: false,
  }]);
});
