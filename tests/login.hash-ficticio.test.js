
import test from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcrypt";

import {
  HASH_FICTICIO,
  criarServicoLogin,
  ErroLogin
} from "../src/services/login.service.js";

test("hash fictício é um bcrypt válido com custo 12", async () => {
  assert.equal(bcrypt.getRounds(HASH_FICTICIO), 12);

  const valido = await bcrypt.compare(
    "senha-ficticia-apenas-para-testes",
    HASH_FICTICIO
  );

  assert.equal(valido, true);
});

test("usuário inexistente nunca consegue entrar", async () => {
  const realizarLogin = criarServicoLogin({
    buscarPorEmail: async () => null
  });

  await assert.rejects(
    realizarLogin({
      email: "inexistente@exemplo.com",
      senha: "senha-ficticia-apenas-para-testes"
    }),
    (erro) => {
      assert.ok(erro instanceof ErroLogin);
      assert.equal(erro.status, 401);
      assert.equal(
        erro.message,
        "E-mail ou senha inválidos."
      );
      return true;
    }
  );
});
