import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { z } from "zod";

import { criarAplicacao } from "../src/app.js";
import { montarRotas } from "../src/routes/index.js";
import { registrarRequisicoes } from "../src/middlewares/registrar-requisicoes.js";
import { tratarErroHttp } from "../src/middlewares/tratar-erro-http.js";
import { validarRequisicao } from "../src/middlewares/validar-requisicao.js";

async function comServidor(app, executar) {
  const servidor = app.listen(0, "127.0.0.1");

  try {
    await once(servidor, "listening");
    const baseUrl = `http://127.0.0.1:${servidor.address().port}`;
    return await executar(baseUrl);
  } finally {
    await new Promise((resolve, reject) => {
      servidor.close((erro) => erro ? reject(erro) : resolve());
    });
  }
}

test("monta os routers por recurso no prefixo correspondente", async () => {
  const produtos = express.Router();
  produtos.get("/", (req, res) => res.json({ recurso: "produtos" }));

  const app = criarAplicacao({
    logger: () => {},
    rotasPorRecurso: { produtos }
  });

  await comServidor(app, async (baseUrl) => {
    const resposta = await fetch(`${baseUrl}/produtos`);

    assert.equal(resposta.status, 200);
    assert.deepEqual(await resposta.json(), { recurso: "produtos" });
  });
});

test("expõe a especificação OpenAPI e a interface Swagger", async () => {
  const app = criarAplicacao({ logger: () => {} });

  await comServidor(app, async (baseUrl) => {
    const especificacao = await fetch(`${baseUrl}/openapi.json`);
    assert.equal(especificacao.status, 200);

    const documento = await especificacao.json();
    assert.equal(documento.openapi, "3.1.0");
    assert.ok(documento.paths["/auth/login"]);
    assert.ok(documento.components.securitySchemes.BearerAuth);

    const swagger = await fetch(`${baseUrl}/docs/`);
    assert.equal(swagger.status, 200);
    assert.match(swagger.headers.get("content-type"), /text\/html/);
  });
});

test("valida o corpo e os parâmetros com o middleware Zod", async () => {
  const produtos = express.Router();
  const validarProduto = validarRequisicao({
    body: z.object({ nome: z.string().trim().min(2) }),
    params: z.object({ id: z.coerce.number().int().positive() })
  });

  produtos.post("/:id", validarProduto, (req, res) => {
    return res.status(201).json({
      id: req.params.id,
      nome: req.body.nome
    });
  });

  const app = criarAplicacao({
    logger: () => {},
    rotasPorRecurso: { produtos }
  });

  await comServidor(app, async (baseUrl) => {
    const invalida = await fetch(`${baseUrl}/produtos/0`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: "x" })
    });

    assert.equal(invalida.status, 400);
    assert.ok(Array.isArray((await invalida.json()).erros));

    const valida = await fetch(`${baseUrl}/produtos/12`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: "  Café  " })
    });

    assert.equal(valida.status, 201);
    assert.deepEqual(await valida.json(), { id: 12, nome: "Café" });
  });
});

test("retorna JSON inválido no formato padrão sem derrubar o servidor", async () => {
  const produtos = express.Router();
  produtos.post("/", (req, res) => res.status(201).json(req.body));

  const app = criarAplicacao({
    logger: () => {},
    rotasPorRecurso: { produtos }
  });

  await comServidor(app, async (baseUrl) => {
    const invalida = await fetch(`${baseUrl}/produtos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{"
    });

    assert.equal(invalida.status, 400);
    assert.deepEqual(await invalida.json(), { erros: ["JSON inválido."] });

    const inexistente = await fetch(`${baseUrl}/produtos`);
    assert.equal(inexistente.status, 404);
    assert.deepEqual(await inexistente.json(), {
      erros: ["Rota não encontrada."]
    });
  });
});

test("registra método, rota e status sem registrar query string", async () => {
  const registros = [];
  const app = criarAplicacao({ logger: (linha) => registros.push(linha) });

  await comServidor(app, async (baseUrl) => {
    const resposta = await fetch(`${baseUrl}/nao-existe?token=privado`);
    assert.equal(resposta.status, 404);
    await resposta.json();
  });

  assert.deepEqual(registros, ["GET /nao-existe 404"]);
});

test("padroniza erros enviados ao middleware HTTP", async () => {
  const app = express();
  app.get("/erro-cliente", (req, res, next) => {
    const erro = new Error("Recurso não encontrado.");
    erro.status = 404;
    next(erro);
  });
  app.get("/erro-interno", (req, res, next) => {
    next(new Error("detalhe interno"));
  });
  app.use(tratarErroHttp);

  await comServidor(app, async (baseUrl) => {
    const naoEncontrado = await fetch(`${baseUrl}/erro-cliente`);
    assert.equal(naoEncontrado.status, 404);
    assert.deepEqual(await naoEncontrado.json(), {
      erros: ["Recurso não encontrado."]
    });

    const interno = await fetch(`${baseUrl}/erro-interno`);
    assert.equal(interno.status, 500);
    assert.deepEqual(await interno.json(), {
      erros: ["Erro interno do servidor."]
    });
  });
});

test("rejeita configurações inválidas de routers e schemas", () => {
  assert.throws(
    () => montarRotas({ use() {} }, { produtos: {} }),
    /Router inválido para o recurso produtos/
  );

  assert.throws(
    () => validarRequisicao({ query: z.object({}) }),
    /Fonte de validação não suportada: query/
  );

  assert.throws(
    () => validarRequisicao({ body: {} }),
    /Schema Zod inválido para body/
  );

  assert.throws(
    () => registrarRequisicoes("não é uma função"),
    /precisa ser uma função/
  );
});
