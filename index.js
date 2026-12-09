import express from "express";
import { sequelize, modelos } from "./src/models/index.js";
import { criarModuloAuth } from "./src/factories/auth.factory.js";
import { criarRouterCupons } from "./src/factories/cupom.express.js";
import { criarRouterPedidos } from "./src/factories/pedido-oficial.express.js";
import { criarAplicacao } from "./src/app.js";
import { criarModuloProduto } from "./src/factories/produto.factory.js";

const porta = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(porta) || porta < 0 || porta > 65535) {
  throw new RangeError("PORT precisa ser um número entre 0 e 65535.");
}

const dependencias = { sequelize, ...modelos };
const auth = express.Router();
criarModuloAuth(dependencias).configurarRotas(auth);
const produtos = express.Router();
criarModuloProduto(dependencias).configurarRotas(produtos);

const app = criarAplicacao({
  rotasPorRecurso: {
    auth,
    produtos,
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

