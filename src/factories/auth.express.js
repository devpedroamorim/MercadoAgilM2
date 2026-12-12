import express from "express";
import { criarModuloAuth } from "./auth.factory.js";

// Integra a autenticação à aplicação Express.
// A conexão Sequelize e os models são fornecidos
// pelo servidor que inicializa a aplicação.
export function montarAutenticacaoExpress(
  app,
  { sequelize, User, Customer, Seller }
) {
  if (typeof app?.use !== "function") {
    throw new TypeError("Aplicação Express inválida.");
  }

  const moduloAuth = criarModuloAuth({
    sequelize,
    User,
    Customer,
    Seller
  });

  const router = express.Router();

  // Inclui cadastro, login e rate limiter.
  moduloAuth.configurarRotas(router);

  // POST /auth/registro
  // POST /auth/login
  app.use("/auth", router);

  return moduloAuth;
}