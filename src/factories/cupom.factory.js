import { criarRepositorioCupom } from "../repositories/cupom.repository.js";
import {
  criarServicoBuscarCupom,
  criarServicoCriarCupom,
  criarServicoDeletarCupom,
  criarServicoListarCupons,
} from "../services/cupom.service.js";
import { configurarRotasCupom } from "../routes/cupom.routes.js";

export function criarModuloCupom({ sequelize, CupomModel } = {}) {
  const repositorio = criarRepositorioCupom({
    sequelize,
    CupomModel,
  });

  const criarCupom = criarServicoCriarCupom({ repositorio });
  const listarCupons = criarServicoListarCupons({ repositorio });
  const buscarCupom = criarServicoBuscarCupom({ repositorio });
  const deletarCupom = criarServicoDeletarCupom({ repositorio });

  return {
    criarCupom,
    listarCupons,
    buscarCupom,
    deletarCupom,

    configurarRotas(router) {
      return configurarRotasCupom(router, {
        criarCupom,
        listarCupons,
        buscarCupom,
        deletarCupom,
      });
    },
  };
}
