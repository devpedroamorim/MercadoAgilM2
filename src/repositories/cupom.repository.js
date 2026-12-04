function extrairDados(registro) {
  if (!registro) {
    return null;
  }

  return typeof registro.get === "function"
    ? registro.get({ plain: true })
    : registro;
}

function normalizarCodigo(codigo) {
  return String(codigo ?? "").trim().toUpperCase();
}

export function criarRepositorioCupom({ sequelize, CupomModel } = {}) {
  if (
    typeof sequelize?.transaction !== "function" ||
    typeof CupomModel?.create !== "function" ||
    typeof CupomModel?.findOne !== "function" ||
    typeof CupomModel?.findAll !== "function" ||
    typeof CupomModel?.destroy !== "function"
  ) {
    throw new Error(
      "Dependências do repositório de cupons inválidas."
    );
  }

  return {
    executarTransacao(operacao) {
      return sequelize.transaction(operacao);
    },

    async criar(dados, transacao) {
      const opcoes = transacao ? { transaction: transacao } : undefined;
      const cupom = await CupomModel.create(dados, opcoes);

      return extrairDados(cupom);
    },

    async buscarPorCodigo(codigo, transacao) {
      const codigoNormalizado = normalizarCodigo(codigo);
      if (!codigoNormalizado) {
        return null;
      }

      const cupom = await CupomModel.findOne({
        where: { codigo: codigoNormalizado },
        ...(transacao ? { transaction: transacao } : {}),
      });

      return extrairDados(cupom);
    },

    async listarTodos() {
      const cupons = await CupomModel.findAll({
        order: [["id", "ASC"]],
      });

      return cupons.map(extrairDados);
    },

    async deletar(codigo, transacao) {
      const codigoNormalizado = normalizarCodigo(codigo);
      if (!codigoNormalizado) {
        return false;
      }

      const opcoes = {
        where: { codigo: codigoNormalizado },
        ...(transacao ? { transaction: transacao } : {}),
      };

      const removidos = await CupomModel.destroy(opcoes);
      return removidos > 0;
    },
  };
}
