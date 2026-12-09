import express from "express";
import { criarAplicacao } from "../app.js";
import { criarRouterRelatorios } from "../routes/relatorios.js";
import { criarModuloAuth } from "./auth.factory.js";
import { criarRouterCupons } from "./cupom.express.js";
import { criarRouterPedidos } from "./pedido-oficial.express.js";
import { criarModuloProduto } from "./produto.factory.js";

export function criarApi(dependencias, { logger } = {}) {
  const auth = express.Router();
  criarModuloAuth(dependencias).configurarRotas(auth);
  const produtos = express.Router();
  criarModuloProduto(dependencias).configurarRotas(produtos);

  return criarAplicacao({
    logger,
    rotasPorRecurso: {
      auth,
      produtos,
      cupons: criarRouterCupons(dependencias),
      pedidos: criarRouterPedidos(dependencias),
      relatorios: criarRouterRelatorios(dependencias),
    },
  });
}
