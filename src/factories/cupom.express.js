import express from "express";
import { criarModuloCupom } from "./cupom.factory.js";

export function criarRouterCupons(dependencias) {
  return criarModuloCupom(dependencias).configurarRotas(express.Router());
}

export function montarCuponsExpress(app, dependencias) {
  app.use("/cupons", criarRouterCupons(dependencias));
}
