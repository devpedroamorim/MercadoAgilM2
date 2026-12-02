'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('users', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
      email: { type: Sequelize.STRING, allowNull: false, unique: true },
      password_hash: { type: Sequelize.STRING, allowNull: false },
      role: { type: Sequelize.STRING, allowNull: false },
    });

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
    });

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
    });

    await queryInterface.createTable('categories', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
      name: { type: Sequelize.STRING, allowNull: false, unique: true },
      tax_rate: { type: Sequelize.DECIMAL(5, 4), allowNull: false },
      commission_rate: { type: Sequelize.DECIMAL(5, 4), allowNull: false },
    });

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
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('coupons');
    await queryInterface.dropTable('categories');
    await queryInterface.dropTable('sellers');
    await queryInterface.dropTable('customers');
    await queryInterface.dropTable('users');
  },
};
