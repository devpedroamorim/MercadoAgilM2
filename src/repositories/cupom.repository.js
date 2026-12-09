function serializarCupom(registro) {
  if (!registro) return null;

  const { id, code, type, value, expires_at, minimum_value, cumulative } = registro;
  return {
    id, code, type, value: Number(value), expires_at,
    minimum_value: Number(minimum_value), cumulative,
  };
}

export function criarRepositorioCupom({ sequelize, Coupon, OrderCoupon }) {
  return {
    executarTransacao: (operacao) => sequelize.transaction(operacao),

    async criar(dados, transaction) {
      return serializarCupom(await Coupon.create(dados, { transaction }));
    },

    async buscarPorCodigo(code, transaction) {
      return serializarCupom(await Coupon.findOne({ where: { code }, transaction }));
    },

    async listarTodos() {
      return (await Coupon.findAll({ order: [["id", "ASC"]] })).map(serializarCupom);
    },

    async deletar(id, transaction) {
      const cupom = await Coupon.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!cupom) return "ausente";

      const vinculo = await OrderCoupon.findOne({ where: { coupon_id: id }, transaction });
      if (vinculo) return "vinculado";

      await cupom.destroy({ transaction });
      return "removido";
    },
  };
}
