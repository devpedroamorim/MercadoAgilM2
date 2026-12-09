import {
  criarCriarCupomController,
  criarDeletarCupomController,
  criarListarCuponsController,
} from "../controllers/cupom.controller.js";
import { autenticar, autorizarPapeis } from "../middlewares/auth.middleware.js";

export function configurarRotasCupom(router, { criarCupom, listarCupons, deletarCupom }) {
  router.use(autenticar, autorizarPapeis("admin"));
  router.post("/", criarCriarCupomController(criarCupom));
  router.get("/", criarListarCuponsController(listarCupons));
  router.delete("/:id", criarDeletarCupomController(deletarCupom));
  return router;
}
