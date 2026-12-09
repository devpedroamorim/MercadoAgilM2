import express from "express";
import { criarAplicacao } from "./src/app.js";
import { criarModuloAuth } from "./src/factories/auth.factory.js";
import { criarRouterCupons } from "./src/factories/cupom.express.js";
import { criarRouterPedidos } from "./src/factories/pedido-oficial.express.js";
import { sequelize, modelos } from "./src/models/index.js";

const porta = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(porta) || porta < 0 || porta > 65535) {
  throw new RangeError("PORT precisa ser um número entre 0 e 65535.");
}

const dependencias = { sequelize, ...modelos };
const auth = express.Router();
criarModuloAuth(dependencias).configurarRotas(auth);

const app = criarAplicacao({
  rotasPorRecurso: {
    auth,
    cupons: criarRouterCupons(dependencias),
    pedidos: criarRouterPedidos(dependencias),
  },
});

const servidor = app.listen(porta, () => {
  const endereco = servidor.address();
  const portaEmUso = endereco && typeof endereco === "object"
    ? endereco.port
    : porta;

  console.info(`API MercadoÁgil disponível na porta ${portaEmUso}.`);
});

