import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

import {
  obterSegredoJwt
} from "../src/config/jwt-secret.js";

const SEGREDO_TESTE = "a1".repeat(32);

test("rejeita JWT_SECRET ausente", () => {
  assert.throws(
    () => obterSegredoJwt(undefined ?? ""),
    /não configurado/
  );
});

test("rejeita JWT_SECRET fraco", () => {
  assert.throws(
    () => obterSegredoJwt("123456"),
    /JWT_SECRET inválido/
  );
});

test("rejeita chave com tamanho certo, mas formato incorreto", () => {
  assert.throws(
    () => obterSegredoJwt("z".repeat(64)),
    /JWT_SECRET inválido/
  );
});

test("aceita chave válida e permite assinar JWT HS256", () => {
  const segredo = obterSegredoJwt(SEGREDO_TESTE);

  const token = jwt.sign(
    {
      sub: "1",
      papel: "cliente"
    },
    segredo,
    {
      algorithm: "HS256",
      expiresIn: "1h"
    }
  );

  const dados = jwt.verify(token, segredo, {
    algorithms: ["HS256"]
  });

  assert.equal(dados.sub, "1");
  assert.equal(dados.papel, "cliente");
  assert.ok(Number.isInteger(dados.exp));
});