import { criarRepositorioPedido } from "../repositories/pedido.repository.js";
import { criarServicoPedido } from "../services/pedido.service.js";
import { criarPedidoController } from "../controllers/pedido.controller.js";
import { configurarRotasPedido } from "../routes/pedido.routes.js";

// monta os componentes de pedidos
export function criarModuloPedido({
    sequelize,
    Customer,
    Product,
    Category,
    Order,
    OrderItem,
    Coupon,
    OrderCoupon
} = {}) {
    const repositorio = criarRepositorioPedido({
        sequelize,
        Customer,
        Product,
        Category,
        Order,
        OrderItem,
        Coupon,
        OrderCoupon
    });

    const servico = criarServicoPedido(repositorio);
    const controller = criarPedidoController(servico);

    return {
        configurarRotas(router) {
            return configurarRotasPedido(router, controller);
        }
    };
}