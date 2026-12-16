import { z } from "zod";
import { autenticar, autorizarPapeis } from "../middlewares/auth.middleware.js";
import { validarRequisicao } from "../middlewares/validar-requisicao.js";
import { produtoHttpSchema, atualizarProdutoHttpSchema, idSchema } from "../schemas/produtoSchema.js";

const paramsSchema = z.object({ id: idSchema });

export function configurarRotasProduto(router, controller) {
    const somenteVendedor = [autenticar, autorizarPapeis("vendedor")];
    const validarId = validarRequisicao({ params: paramsSchema });
    const validarCorpo = validarRequisicao({ body: produtoHttpSchema });
    const validarIdECorpo = validarRequisicao({ params: paramsSchema, body: atualizarProdutoHttpSchema });

    // Rotas privadas da loja: devem preceder /:id.
    router.get("/meus", somenteVendedor, controller.listarMeus);
    router.get("/meus/:id", somenteVendedor, validarId, controller.buscarMeu);

    // consultas públicas
    router.get("/", controller.listar);
    router.get( "/:id", validarId, controller.buscar);

    // Somente vendedor autenticado
    router.post("/", somenteVendedor, validarCorpo, controller.criar);
    router.put("/:id", somenteVendedor, validarIdECorpo, controller.atualizar);
    router.delete("/:id", somenteVendedor, validarId, controller.excluir);

    return router;
}

