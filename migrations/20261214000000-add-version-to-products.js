'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn('products', 'version', {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 1,
      }, { transaction });
      await queryInterface.addConstraint('products', {
        fields: ['version'],
        type: 'check',
        where: { version: { [Sequelize.Op.gte]: 1 } },
        name: 'products_version_positive_check',
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeConstraint('products', 'products_version_positive_check', { transaction });
      await queryInterface.removeColumn('products', 'version', { transaction });
    });
  },
};
