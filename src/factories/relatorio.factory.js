import { criarServicoRelatorios } from "../services/relatorios.js";
import { criarRelatorioController } from "../controllers/relatorio.controller.js";
import { configurarRotasRelatorio } from "../routes/relatorio.routes.js";

// monta os componentes de relatórios
export function criarModuloRelatorio({ sequelize } = {}) {
  const servico = criarServicoRelatorios({ sequelize });
  const controller = criarRelatorioController(servico);

  return {
    configurarRotas(router) {
      return configurarRotasRelatorio(router, controller);
    },
  };
}