import {
  criarBuscarCupomController,
  criarCriarCupomController,
  criarDeletarCupomController,
  criarListarCuponsController,
} from "../controllers/cupom.controller.js";

export function configurarRotasCupom(
  router,
  { criarCupom, listarCupons, buscarCupom, deletarCupom } = {}
) {
  if (
    typeof router?.post !== "function" ||
    typeof router?.get !== "function" ||
    typeof router?.delete !== "function"
  ) {
    throw new TypeError("Router inválido.");
  }

  if (
    typeof criarCupom !== "function" ||
    typeof listarCupons !== "function" ||
    typeof buscarCupom !== "function" ||
    typeof deletarCupom !== "function"
  ) {
    throw new TypeError("Serviços de cupons não configurados.");
  }

  // POST /cupons
  router.post("/", criarCriarCupomController(criarCupom));

  // GET /cupons
  router.get("/", criarListarCuponsController(listarCupons));

  // GET /cupons/:codigo
  router.get("/:codigo", criarBuscarCupomController(buscarCupom));

  // DELETE /cupons/:codigo
  router.delete("/:codigo", criarDeletarCupomController(deletarCupom));

  return router;
}
