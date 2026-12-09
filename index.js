import express from "express";
import { criarAplicacao } from "./src/app.js";
import { sequelize } from "./src/config/db.js";
import { initModels } from "./src/models/db/index.js";
import { criarModuloProduto } from "./src/factories/produto.factory.js";

const porta = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(porta) || porta < 0 || porta > 65535) {
  throw new RangeError("PORT precisa ser um número entre 0 e 65535.");
}

const models = initModels(sequelize);

const rotasProdutos = express.Router();
criarModuloProduto(models).configurarRotas(rotasProdutos);

const app = criarAplicacao({
  rotasPorRecurso: { produtos: rotasProdutos }
});

const servidor = app.listen(porta, () => {
  const endereco = servidor.address();
  const portaEmUso = endereco && typeof endereco === "object"
    ? endereco.port
    : porta;

  console.info(`API MercadoÁgil disponível na porta ${portaEmUso}.`);
});

