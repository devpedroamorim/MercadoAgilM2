import { rateLimit } from "express-rate-limit";

export function criarLimitadorLogin() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,

    // Logins bem-sucedidos não contam.
    skipSuccessfulRequests: true,

    standardHeaders: "draft-7",
    legacyHeaders: false,

    statusCode: 429,
    message: {
      erros: [
        "Muitas tentativas de login. Tente novamente mais tarde."
      ]
    }
  });
}