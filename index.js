import express from "express";
import { criarAplicacao } from "./src/app.js";
import { sequelize } from "./src/config/db.js";
import { criarModuloAuth } from "./src/factories/auth.factory.js";
import { criarRouterCupons } from "./src/factories/cupom.express.js";
import { initModels } from "./src/models/db/index.js";

const porta = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(porta) || porta < 0 || porta > 65535) {
  throw new RangeError("PORT precisa ser um número entre 0 e 65535.");
}

const dependencias = { sequelize, ...initModels(sequelize) };
const auth = express.Router();
criarModuloAuth(dependencias).configurarRotas(auth);

const app = criarAplicacao({
  rotasPorRecurso: { auth, cupons: criarRouterCupons(dependencias) },
});

const servidor = app.listen(porta, () => {
  const endereco = servidor.address();
  const portaEmUso = endereco && typeof endereco === "object"
    ? endereco.port
    : porta;

  console.info(`API MercadoÁgil disponível na porta ${portaEmUso}.`);
});

