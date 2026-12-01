import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";

import {
  montarAutenticacaoExpress
} from "../src/factories/auth.express.js";

test("integra cadastro e login ao Express em /auth", async () => {
  const segredoAnterior = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "a1".repeat(32);

  const usuarios = new Map();

  // Dependências simuladas apenas para este teste.
  // Não representam uma conexão PostgreSQL real.
  const dependencias = {
    sequelize: {
      async transaction(operacao) {
        return operacao({});
      }
    },

    User: {
      async create(dados) {
        if (usuarios.has(dados.email)) {
          const erro = new Error("Usuário duplicado");
          erro.name = "SequelizeUniqueConstraintError";
          throw erro;
        }

        const usuario = {
          id: usuarios.size + 1,
          ...dados
        };

        usuarios.set(dados.email, usuario);
        return usuario;
      },

      async findOne({ where }) {
        return usuarios.get(where.email) ?? null;
      }
    },

    Customer: {
      async create(dados) {
        return dados;
      }
    },

    Seller: {
      async create(dados) {
        return dados;
      }
    }
  };

  const app = express();
  app.use(express.json());

  const servidor = app.listen(0, "127.0.0.1");

  try {
    montarAutenticacaoExpress(app, dependencias);

    await once(servidor, "listening");

    const base = `http://127.0.0.1:${servidor.address().port}`;

    // 1. Cadastro
    const cadastro = await fetch(`${base}/auth/registro`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role: "cliente",
        email: "teste@exemplo.com",
        password: "SenhaTeste123",
        name: "Cliente Teste",
        cpf: "52998224725",
        state: "SP"
      })
    });

    assert.equal(cadastro.status, 201);

    // 2. Login válido
    const login = await fetch(`${base}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "teste@exemplo.com",
        password: "SenhaTeste123"
      })
    });

    assert.equal(login.status, 200);

    const dadosLogin = await login.json();
    assert.equal(typeof dadosLogin.token, "string");

    // 3. Senha incorreta
    const loginInvalido = await fetch(`${base}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "teste@exemplo.com",
        password: "SenhaIncorreta123"
      })
    });

    assert.equal(loginInvalido.status, 401);

    // 4. Cadastro duplicado
    const duplicado = await fetch(`${base}/auth/registro`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role: "cliente",
        email: "teste@exemplo.com",
        password: "SenhaTeste123",
        name: "Cliente Teste",
        cpf: "52998224725",
        state: "SP"
      })
    });

    assert.equal(duplicado.status, 409);

  } finally {
    await new Promise((resolve, reject) => {
      servidor.close((erro) =>
        erro ? reject(erro) : resolve()
      );
    });

    if (segredoAnterior === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = segredoAnterior;
    }
  }
});