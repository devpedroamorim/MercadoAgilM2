'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable('users', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
        email: { type: Sequelize.STRING, allowNull: false, unique: true },
        password_hash: { type: Sequelize.STRING, allowNull: false },
        role: { type: Sequelize.STRING, allowNull: false },
      }, { transaction });

      await queryInterface.createTable('customers', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
        user_id: {
          type: Sequelize.INTEGER,
          allowNull: false,
          unique: true,
          references: { model: 'users', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'RESTRICT',
        },
        name: { type: Sequelize.STRING, allowNull: false },
        cpf: { type: Sequelize.STRING(11), allowNull: false, unique: true },
        state: { type: Sequelize.STRING(2), allowNull: false },
      }, { transaction });

      await queryInterface.createTable('sellers', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
        user_id: {
          type: Sequelize.INTEGER,
          allowNull: false,
          unique: true,
          references: { model: 'users', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'RESTRICT',
        },
        store_name: { type: Sequelize.STRING, allowNull: false },
        cnpj: { type: Sequelize.STRING(14), allowNull: false, unique: true },
      }, { transaction });

      await queryInterface.createTable('categories', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
        name: { type: Sequelize.STRING, allowNull: false, unique: true },
        tax_rate: { type: Sequelize.DECIMAL(5, 4), allowNull: false },
        commission_rate: { type: Sequelize.DECIMAL(5, 4), allowNull: false },
      }, { transaction });

      await queryInterface.createTable('coupons', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
        code: { type: Sequelize.STRING, allowNull: false, unique: true },
        type: { type: Sequelize.STRING, allowNull: false },
        value: { type: Sequelize.DECIMAL(12, 2), allowNull: false },
        expires_at: { type: Sequelize.DATE, allowNull: false },
        minimum_value: {
          type: Sequelize.DECIMAL(12, 2),
          allowNull: false,
          defaultValue: 0,
        },
        cumulative: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      }, { transaction });

      await queryInterface.addConstraint('users', {
        fields: ['role'], type: 'check', where: { role: ['cliente', 'vendedor', 'admin'] },
        name: 'users_role_check',
        transaction,
      });
      await queryInterface.addConstraint('categories', {
        fields: ['tax_rate'], type: 'check', where: { tax_rate: { [Sequelize.Op.between]: [0, 1] } },
        name: 'categories_tax_rate_check',
        transaction,
      });
      await queryInterface.addConstraint('categories', {
        fields: ['commission_rate'], type: 'check', where: { commission_rate: { [Sequelize.Op.between]: [0, 1] } },
        name: 'categories_commission_rate_check',
        transaction,
      });
      await queryInterface.addConstraint('coupons', {
        fields: ['type'], type: 'check', where: { type: ['percentual', 'fixo', 'frete'] },
        name: 'coupons_type_check',
        transaction,
      });
      await queryInterface.addConstraint('coupons', {
        fields: ['value', 'minimum_value'], type: 'check',
        where: { value: { [Sequelize.Op.gte]: 0 }, minimum_value: { [Sequelize.Op.gte]: 0 } },
        name: 'coupons_values_nonnegative_check',
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable('coupons', { transaction });
      await queryInterface.dropTable('categories', { transaction });
      await queryInterface.dropTable('sellers', { transaction });
      await queryInterface.dropTable('customers', { transaction });
      await queryInterface.dropTable('users', { transaction });
    });
  },
};
