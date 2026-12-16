import { z } from "zod";
import { autenticar, autorizarPapeis } from "../middlewares/auth.middleware.js";
import { validarRequisicao } from "../middlewares/validar-requisicao.js";
import { criarPedidoSchema, aplicarCupomSchema } from "../schemas/pedido.schema.js";
import { idSchema } from "../schemas/produtoSchema.js";

const paramsSchema = z.object({ id: idSchema});

export function configurarRotasPedido(router, controller) {
    // todas as rotas de pedido exigem login
    router.use(autenticar);

    const somenteCliente = autorizarPapeis("cliente");
    const clienteOuAdmin = autorizarPapeis("cliente", "admin");

    const validarId = validarRequisicao({ params: paramsSchema });
    const validarCriacao = validarRequisicao({ body: criarPedidoSchema });
    const validarCupom = validarRequisicao({
        params: paramsSchema,
        body: aplicarCupomSchema
    });

    router.post("/", somenteCliente, validarCriacao, controller.criar);
    router.get("/", clienteOuAdmin, controller.listar);
    router.get("/:id", clienteOuAdmin, validarId, controller.buscar);
    router.post("/:id/cupons", somenteCliente, validarCupom, controller.aplicarCupom);
    router.delete("/:id/cupons/:code", somenteCliente,
        validarRequisicao({ params: paramsSchema.extend({ code: aplicarCupomSchema.shape.code }) }),
        controller.removerCupom);
    router.post("/:id/confirmar", somenteCliente, validarId, controller.confirmar);
    router.post("/:id/cancelar", somenteCliente, validarId, controller.cancelar);

    return router;
}

