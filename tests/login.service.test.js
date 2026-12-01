import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

import { gerarHashSenha } from "../src/services/senha.service.js";
import {
  criarServicoLogin,
  HASH_FICTICIO
} from "../src/services/login.service.js";

const segredoOriginal = process.env.JWT_SECRET;
const segredoTeste = "a1".repeat(32);

process.env.JWT_SECRET = segredoTeste;

function criarLoginComUsuario(usuario) {
  return criarServicoLogin({
    buscarPorEmail: async (email) =>
      usuario?.email === email ? usuario : null
  });
}

// TESTE 1 - Login válido de cliente
test("realiza login de cliente com credenciais válidas", async () => {
  const usuario = {
    id: 10,
    email: "cliente@exemplo.com",
    password_hash: await gerarHashSenha("SenhaTeste123"),
    role: "cliente"
  };

  const realizarLogin = criarLoginComUsuario(usuario);

  const resultado = await realizarLogin({
    email: " CLIENTE@EXEMPLO.COM ",
    senha: "SenhaTeste123"
  });

  const dados = jwt.verify(resultado.token, segredoTeste);

  assert.equal(dados.sub, "10");
  assert.equal(dados.papel, "cliente");
  assert.equal(resultado.usuario.email, usuario.email);
  assert.equal(resultado.usuario.password_hash, undefined);
});

// TESTE 2 - Login válido de vendedor
test("realiza login de vendedor", async () => {
  const usuario = {
    id: 20,
    email: "vendedor@exemplo.com",
    password_hash: await gerarHashSenha("SenhaTeste123"),
    role: "vendedor"
  };

  const realizarLogin = criarLoginComUsuario(usuario);

  const resultado = await realizarLogin({
    email: usuario.email,
    senha: "SenhaTeste123"
  });

  assert.equal(resultado.usuario.papel, "vendedor");
  assert.equal(typeof resultado.token, "string");
});

// TESTE 3 - Senha incorreta
test("rejeita senha incorreta com status 401", async () => {
  const usuario = {
    id: 10,
    email: "cliente@exemplo.com",
    password_hash: await gerarHashSenha("SenhaCorreta123"),
    role: "cliente"
  };

  const realizarLogin = criarLoginComUsuario(usuario);

  await assert.rejects(
    realizarLogin({
      email: usuario.email,
      senha: "SenhaErrada123"
    }),
    { status: 401, message: "E-mail ou senha inválidos." }
  );
});

// TESTE 4 - Usuário inexistente
test("rejeita usuário inexistente sem revelar o motivo", async () => {
  const realizarLogin = criarLoginComUsuario(null);

  await assert.rejects(
    realizarLogin({
      email: "naoexiste@exemplo.com",
      senha: "SenhaTeste123"
    }),
    { status: 401, message: "E-mail ou senha inválidos." }
  );
});

// TESTE 5 - E-mail inválido
test("rejeita e-mail inválido com status 400", async () => {
  const realizarLogin = criarLoginComUsuario(null);

  await assert.rejects(
    realizarLogin({
      email: "email-invalido",
      senha: "SenhaTeste123"
    }),
    { status: 400, message: "Dados de login inválidos." }
  );
});

// TESTE 6 - Usuário sem hash
test("rejeita login de usuário sem hash", async () => {
  const realizarLogin = criarLoginComUsuario({
    id: 30,
    email: "semhash@exemplo.com",
    role: "cliente"
  });

  await assert.rejects(
    realizarLogin({
      email: "semhash@exemplo.com",
      senha: "SenhaTeste123"
    }),
    { status: 401, message: "E-mail ou senha inválidos." }
  );
});

// TESTE 7 - Hash vazio
test("rejeita login com hash vazio", async () => {
  const realizarLogin = criarLoginComUsuario({
    id: 31,
    email: "vazio@exemplo.com",
    password_hash: "",
    role: "cliente"
  });

  await assert.rejects(
    realizarLogin({
      email: "vazio@exemplo.com",
      senha: "SenhaTeste123"
    }),
    { status: 401, message: "E-mail ou senha inválidos." }
  );
});

// TESTE 8 - Hash fictício
test("rejeita login com hash fictício", async () => {
  const realizarLogin = criarLoginComUsuario({
    id: 32,
    email: "ficticio@exemplo.com",
    password_hash: HASH_FICTICIO,
    role: "cliente"
  });

  await assert.rejects(
    realizarLogin({
      email: "ficticio@exemplo.com",
      senha: "SenhaTeste123"
    }),
    { status: 401, message: "E-mail ou senha inválidos." }
  );
});

// TESTE 9 - Hash malformado
test("rejeita login com hash malformado", async () => {
  const realizarLogin = criarLoginComUsuario({
    id: 33,
    email: "invalido@exemplo.com",
    password_hash: "hash-invalido",
    role: "cliente"
  });

  await assert.rejects(
    realizarLogin({
      email: "invalido@exemplo.com",
      senha: "SenhaTeste123"
    }),
    { status: 401, message: "E-mail ou senha inválidos." }
  );
});

// Restaurar a configuração original após os testes.
test.after(() => {
  if (segredoOriginal === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = segredoOriginal;
  }
});