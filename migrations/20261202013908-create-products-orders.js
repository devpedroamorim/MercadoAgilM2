'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable('products', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
        seller_id: {
          type: Sequelize.INTEGER,
          allowNull: false,
          references: { model: 'sellers', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'RESTRICT',
        },
        category_id: {
          type: Sequelize.INTEGER,
          allowNull: false,
          references: { model: 'categories', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'RESTRICT',
        },
        name: { type: Sequelize.STRING, allowNull: false },
        price: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
        stock: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      }, { transaction });

      await queryInterface.createTable('orders', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
        customer_id: {
          type: Sequelize.INTEGER,
          allowNull: false,
          references: { model: 'customers', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'RESTRICT',
        },
        status: { type: Sequelize.STRING, allowNull: false, defaultValue: 'aberto' },
        subtotal: { type: Sequelize.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
        discount: { type: Sequelize.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
        shipping: { type: Sequelize.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
        total: { type: Sequelize.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      }, { transaction });

      await queryInterface.addConstraint('products', {
        fields: ['price'], type: 'check', where: { price: { [Sequelize.Op.gt]: 0 } },
        name: 'products_price_positive_check',
        transaction,
      });
      await queryInterface.addConstraint('products', {
        fields: ['stock'], type: 'check', where: { stock: { [Sequelize.Op.gte]: 0 } },
        name: 'products_stock_nonnegative_check',
        transaction,
      });
      await queryInterface.addConstraint('orders', {
        fields: ['status'], type: 'check', where: { status: ['aberto', 'confirmado', 'cancelado'] },
        name: 'orders_status_check',
        transaction,
      });
      await queryInterface.addConstraint('orders', {
        fields: ['subtotal', 'discount', 'shipping', 'total'], type: 'check',
        where: {
          subtotal: { [Sequelize.Op.gte]: 0 }, discount: { [Sequelize.Op.gte]: 0 },
          shipping: { [Sequelize.Op.gte]: 0 }, total: { [Sequelize.Op.gte]: 0 },
        },
        name: 'orders_amounts_nonnegative_check',
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable('orders', { transaction });
      await queryInterface.dropTable('products', { transaction });
    });
  },
};
