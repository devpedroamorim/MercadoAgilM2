import {
  criarLoginController,
  criarRegistroController
} from "../controllers/auth.controller.js";

import {
  criarLimitadorLogin
} from "../middlewares/limitar-login.js";

// Configura as rotas de autenticação.
export function configurarRotasAuth(
  router,
  { realizarLogin, registrar }
) {
  if (typeof router?.post !== "function") {
    throw new TypeError("Router inválido.");
  }

  if (
    typeof realizarLogin !== "function" ||
    typeof registrar !== "function"
  ) {
    throw new TypeError(
      "Serviços de autenticação não configurados."
    );
  }

  // POST /auth/registro
  router.post(
    "/registro",
    criarRegistroController(registrar)
  );

  // POST /auth/login
  // O limitador é executado antes do controller.
  router.post(
    "/login",
    criarLimitadorLogin(),
    criarLoginController(realizarLogin)
  );

  return router;
}