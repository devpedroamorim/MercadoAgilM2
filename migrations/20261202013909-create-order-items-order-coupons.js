'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable('order_items', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
        order_id: {
          type: Sequelize.INTEGER,
          allowNull: false,
          references: { model: 'orders', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'RESTRICT',
        },
        product_id: {
          type: Sequelize.INTEGER,
          allowNull: false,
          references: { model: 'products', key: 'id' },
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
        quantity: { type: Sequelize.INTEGER, allowNull: false },
        unit_price: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
        tax_amount: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
        commission_amount: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
      }, { transaction });

      await queryInterface.addConstraint('order_items', {
        fields: ['order_id', 'product_id'],
        type: 'unique',
        name: 'order_items_order_id_product_id_unique',
        transaction,
      });
      await queryInterface.addConstraint('order_items', {
        fields: ['quantity'], type: 'check', where: { quantity: { [Sequelize.Op.gt]: 0 } },
        name: 'order_items_quantity_positive_check',
        transaction,
      });
      await queryInterface.addConstraint('order_items', {
        fields: ['unit_price'], type: 'check', where: { unit_price: { [Sequelize.Op.gt]: 0 } },
        name: 'order_items_unit_price_positive_check',
        transaction,
      });
      await queryInterface.addConstraint('order_items', {
        fields: ['tax_amount', 'commission_amount'], type: 'check',
        where: {
          tax_amount: { [Sequelize.Op.gte]: 0 }, commission_amount: { [Sequelize.Op.gte]: 0 },
        },
        name: 'order_items_amounts_nonnegative_check',
        transaction,
      });

      await queryInterface.createTable('order_coupons', {
        order_id: {
          type: Sequelize.INTEGER,
          primaryKey: true,
          allowNull: false,
          references: { model: 'orders', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'RESTRICT',
        },
        coupon_id: {
          type: Sequelize.INTEGER,
          primaryKey: true,
          allowNull: false,
          references: { model: 'coupons', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'RESTRICT',
        },
      }, { transaction });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable('order_coupons', { transaction });
      await queryInterface.dropTable('order_items', { transaction });
    });
  },
};
