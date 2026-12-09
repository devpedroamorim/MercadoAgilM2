import { criarRepositorioEstoque } from "../repositories/estoque.repository.js";
import { criarRepositorioPedido } from "../repositories/pedido.repository.js";
import {
  criarServicoBuscarPedido,
  criarServicoCancelarPedido,
  criarServicoConfirmarPedido,
  criarServicoCriarPedido,
} from "../services/pedido.service.js";
import { configurarRotasPedido } from "../routes/pedido.routes.js";

export function criarModuloPedido({
  sequelize,
  PedidoModel,
  ItemPedidoModel,
  PedidoCupomModel,
  CupomModel,
  EstoqueModel,
} = {}) {
  const repositorioPedido = criarRepositorioPedido({
    sequelize,
    PedidoModel,
    ItemPedidoModel,
    PedidoCupomModel,
    CupomModel,
    EstoqueModel,
  });

  const repositorioEstoque = criarRepositorioEstoque({
    sequelize,
    EstoqueModel,
  });

  const criarPedido = criarServicoCriarPedido({
    repositorioPedido,
    repositorioEstoque,
    sequelize,
  });
  const buscarPedido = criarServicoBuscarPedido({ repositorioPedido });
  const confirmarPedido = criarServicoConfirmarPedido({
    repositorioPedido,
    repositorioEstoque,
    sequelize,
  });
  const cancelarPedido = criarServicoCancelarPedido({
    repositorioPedido,
    sequelize,
  });

  return {
    criarPedido,
    buscarPedido,
    confirmarPedido,
    cancelarPedido,

    configurarRotas(router) {
      return configurarRotasPedido(router, {
        servicos: {
          criarPedido,
          buscarPedido,
          confirmarPedido,
          cancelarPedido,
        },
      });
    },
  };
}
