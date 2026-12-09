import express from "express";
import { autenticar, autorizarPapeis } from "../middlewares/auth.middleware.js";
import { criarRepositorioPedidoOficial } from "../repositories/pedido-oficial.repository.js";
import { criarServicoPedidoOficial } from "../services/pedido.service.js";

export function criarRouterPedidos({ sequelize, ...modelos }) {
  const repositorio = criarRepositorioPedidoOficial(modelos);
  const servico = criarServicoPedidoOficial({ sequelize, repositorio });
  const router = express.Router();
  const cliente = autorizarPapeis("cliente");
  const leitura = autorizarPapeis("cliente", "admin");

  router.use(autenticar);
  router.post("/", cliente, async (req, res) =>
    res.status(201).json(await servico.criar(req.body, req.usuario))
  );
  router.get("/", leitura, async (req, res) =>
    res.json(await servico.listar(req.usuario))
  );
  router.get("/:id", leitura, async (req, res) =>
    res.json(await servico.buscar(req.params.id, req.usuario))
  );
  router.post("/:id/cupons", cliente, async (req, res) =>
    res.json(await servico.aplicar(req.params.id, req.usuario, req.body))
  );
  router.post("/:id/confirmar", cliente, async (req, res) =>
    res.json(await servico.confirmar(req.params.id, req.usuario))
  );
  router.post("/:id/cancelar", cliente, async (req, res) =>
    res.json(await servico.cancelar(req.params.id, req.usuario))
  );
  return router;
}
