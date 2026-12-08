"use strict";

// A PR #24 ja cria a tabela oficial 'coupons'. Esta migration acrescenta
// somente a coluna necessaria para exclusao logica, sem criar outra tabela.
module.exports = {
  async up(queryInterface, Sequelize) {
    const colunas = await queryInterface.describeTable("coupons");
    if (!Object.hasOwn(colunas, "deleted_at")) {
      await queryInterface.addColumn("coupons", "deleted_at", {
        type: Sequelize.DATE,
        allowNull: true,
      });
    }
  },

  async down(queryInterface) {
    const colunas = await queryInterface.describeTable("coupons");
    if (Object.hasOwn(colunas, "deleted_at")) {
      await queryInterface.removeColumn("coupons", "deleted_at");
    }
  },
};
