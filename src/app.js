import express from "express";
import swaggerUi from "swagger-ui-express";
import { montarRotas, PREFIXOS_POR_RECURSO } from "./routes/index.js";
import { registrarRequisicoes } from "./middlewares/registrar-requisicoes.js";
import { tratarErroHttp } from "./middlewares/tratar-erro-http.js";
import { openApiDocument } from "./swagger/openapi.js";

export function criarAplicacao({ rotasPorRecurso = {}, logger } = {}) {
  const app = express();
  const routers = Object.fromEntries(
    Object.keys(PREFIXOS_POR_RECURSO).map((recurso) => [
      recurso,
      express.Router()
    ])
  );

  Object.assign(routers, rotasPorRecurso);

  app.use(registrarRequisicoes(logger));
  app.use(express.json());

  montarRotas(app, routers);

  app.get("/openapi.json", (_req, res) => res.json(openApiDocument));
  app.use("/docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));

  app.use((req, res) => {
    return res.status(404).json({
      erros: ["Rota não encontrada."]
    });
  });

  app.use(tratarErroHttp);

  return app;
}
