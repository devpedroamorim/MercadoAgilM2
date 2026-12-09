import {
  criarBuscarPedidoController,
  criarCancelarPedidoController,
  criarConfirmarPedidoController,
  criarCriarPedidoController,
} from "../controllers/pedido.controller.js";

export function configurarRotasPedido(router, opcoes = {}) {
  if (
    typeof router?.post !== "function" ||
    typeof router?.get !== "function"
  ) {
    throw new TypeError("Router inválido.");
  }

  const {
    criarPedido,
    buscarPedido,
    confirmarPedido,
    cancelarPedido,
  } = opcoes?.servicos ?? opcoes ?? {};

  if (
    typeof criarPedido !== "function" ||
    typeof buscarPedido !== "function" ||
    typeof confirmarPedido !== "function" ||
    typeof cancelarPedido !== "function"
  ) {
    throw new TypeError("Serviços de pedidos não configurados.");
  }

  // POST /pedidos
  router.post("/", criarCriarPedidoController(criarPedido));

  // GET /pedidos/:id
  router.get("/:id", criarBuscarPedidoController(buscarPedido));

  // POST /pedidos/:id/confirmar
  router.post("/:id/confirmar", criarConfirmarPedidoController(confirmarPedido));

  // POST /pedidos/:id/cancelar
  router.post("/:id/cancelar", criarCancelarPedidoController(cancelarPedido));

  return router;
}
