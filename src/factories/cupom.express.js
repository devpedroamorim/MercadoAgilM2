import express from "express";
import {
  autenticar,
  autorizarPapeis,
} from "../middlewares/auth.middleware.js";
import { criarModuloCupom } from "./cupom.factory.js";

export function montarCuponsExpress(
  app,
  { sequelize, CupomModel } = {}
) {
  if (typeof app?.use !== "function") {
    throw new TypeError("Aplicação Express inválida.");
  }

  const moduloCupom = criarModuloCupom({
    sequelize,
    CupomModel,
  });

  const router = express.Router();

  // Todas as rotas de cupons exigem autenticação de administrador.
  router.use(autenticar, autorizarPapeis("admin"));
  moduloCupom.configurarRotas(router);

  app.use("/cupons", router);

  return moduloCupom;
}
