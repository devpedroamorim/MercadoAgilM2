import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";

import {
  configurarRotasAuth
} from "../src/routes/auth.routes.js";

import {
  ErroLogin
} from "../src/services/login.service.js";

test("bloqueia a sexta tentativa de login com HTTP 429", async () => {
  const app = express();
  app.use(express.json());

  const router = express.Router();

  configurarRotasAuth(router, {
    registrar: async () => ({
      id: 1,
      email: "teste@exemplo.com",
      role: "cliente"
    }),

    realizarLogin: async () => {
      throw new ErroLogin(
        "E-mail ou senha inválidos.",
        401
      );
    }
  });

  app.use("/auth", router);

  const servidor = app.listen(0, "127.0.0.1");
  await once(servidor, "listening");

  const endereco =
    `http://127.0.0.1:${servidor.address().port}`;

  try {
    for (let tentativa = 1; tentativa <= 6; tentativa++) {
      const resposta = await fetch(`${endereco}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          email: "teste@exemplo.com",
          password: "SenhaErrada123"
        })
      });

      assert.equal(
        resposta.status,
        tentativa <= 5 ? 401 : 429,
        `Tentativa ${tentativa}`
      );
    }
  } finally {
    await new Promise((resolve, reject) => {
      servidor.close((erro) =>
        erro ? reject(erro) : resolve()
      );
    });
  }
});