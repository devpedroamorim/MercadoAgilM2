
import { criarRepositorioProduto } from "../repositories/produto.repository.js";
import { criarServicoProduto } from "../services/produto.service.js";
import { criarProdutoController } from "../controllers/produto.controller.js";
import { configurarRotasProduto } from "../routes/produto.routes.js";

export function criarModuloProduto({ Product, Seller, Category, OrderItem } = {}) {
    const repositorio = criarRepositorioProduto({
        Product, Seller, Category, OrderItem
    });

    const servico = criarServicoProduto(repositorio);
    const controller = criarProdutoController(servico);

    return {
        configurarRotas(router) {
            return configurarRotasProduto(router, controller);
        }
    };
}