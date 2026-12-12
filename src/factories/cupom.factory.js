import { criarRepositorioCupom } from "../repositories/cupom.repository.js";
import {
  criarServicoCriarCupom,
  criarServicoDeletarCupom,
  criarServicoListarCupons,
} from "../services/cupom.service.js";
import { configurarRotasCupom } from "../routes/cupom.routes.js";

export function criarModuloCupom({ sequelize, Coupon, OrderCoupon } = {}) {
  const repositorio = criarRepositorioCupom({
    sequelize,
    Coupon, OrderCoupon,
  });

  const criarCupom = criarServicoCriarCupom({ repositorio });
  const listarCupons = criarServicoListarCupons({ repositorio });
  const deletarCupom = criarServicoDeletarCupom({ repositorio });

  return {
    criarCupom,
    listarCupons,
    deletarCupom,

    configurarRotas(router) {
      return configurarRotasCupom(router, {
        criarCupom,
        listarCupons,
        deletarCupom,
      });
    },
  };
}
