import express from "express";
import { autenticar } from "../middlewares/auth.middleware.js";
import { criarModuloPedido } from "./pedido.factory.js";

export function montarPedidosExpress(
  app,
  {
    sequelize,
    PedidoModel,
    ItemPedidoModel,
    PedidoCupomModel,
    EstoqueModel,
    CupomModel,
  } = {}
) {
  if (typeof app?.use !== "function") {
    throw new TypeError("Aplicação Express inválida.");
  }

  const moduloPedido = criarModuloPedido({
    sequelize,
    PedidoModel,
    ItemPedidoModel,
    PedidoCupomModel,
    EstoqueModel,
    CupomModel,
  });

  const router = express.Router();

  // Todas as rotas de pedidos exigem usuário autenticado.
  router.use(autenticar);
  moduloPedido.configurarRotas(router);

  app.use("/pedidos", router);

  return moduloPedido;
}
