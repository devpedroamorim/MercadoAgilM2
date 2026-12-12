import express from "express";
import { criarAplicacao } from "./src/app.js";
import { sequelize } from "./src/config/db.js";
import { initModels } from "./src/models/db/index.js";
import { criarModuloAuth } from "./src/factories/auth.factory.js";
import { criarModuloProduto } from "./src/factories/produto.factory.js";
import { criarModuloPedido } from "./src/factories/pedido.factory.js";
import { criarModuloRelatorio } from "./src/factories/relatorio.factory.js";
import { criarRouterCupons } from "./src/factories/cupom.express.js";

const porta = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(porta) || porta < 0 || porta > 65535) {
  throw new RangeError("PORT precisa ser um número entre 0 e 65535.");
}

// Os models são criados uma única vez e compartilhados pelos módulos.
const models = initModels(sequelize);
const dependencias = { sequelize, ...models };

const rotasAuth = express.Router();
criarModuloAuth(dependencias).configurarRotas(rotasAuth);

const rotasProdutos = express.Router();
criarModuloProduto(models).configurarRotas(rotasProdutos);

const rotasPedidos = express.Router();
criarModuloPedido(dependencias).configurarRotas(rotasPedidos);

const rotasRelatorios = express.Router();
criarModuloRelatorio(dependencias).configurarRotas(rotasRelatorios);

const app = criarAplicacao({
  rotasPorRecurso: {
    auth: rotasAuth,
    produtos: rotasProdutos,
    pedidos: rotasPedidos,
    relatorios: rotasRelatorios,
    cupons: criarRouterCupons(dependencias)
  }
});

const servidor = app.listen(porta, () => {
  const endereco = servidor.address();
  const portaEmUso = endereco && typeof endereco === "object"
    ? endereco.port
    : porta;

  console.info(`API MercadoÁgil disponível na porta ${portaEmUso}.`);
});