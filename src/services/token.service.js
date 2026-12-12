
import jwt from "jsonwebtoken";
import { obterSegredoJwt } from "../config/jwt-secret.js";

const PAPEIS_VALIDOS = ["cliente", "vendedor", "admin"];

export function gerarTokenAcesso(usuario) {
  const segredo = obterSegredoJwt();

  if (
    !usuario ||
    (typeof usuario.id !== "string" &&
      typeof usuario.id !== "number") ||
    !String(usuario.id).trim() ||
    !PAPEIS_VALIDOS.includes(usuario.papel)
  ) {
    throw new Error("Dados inválidos para gerar token.");
  }

  return jwt.sign(
    { papel: usuario.papel },
    segredo,
    {
      algorithm: "HS256",
      subject: String(usuario.id),
      expiresIn: "1h"
    }
  );
}
