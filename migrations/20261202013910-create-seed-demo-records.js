'use strict';

const records = {
  user_id: 'users',
  category_id: 'categories',
  customer_id: 'customers',
  seller_id: 'sellers',
  product_id: 'products',
  coupon_id: 'coupons',
};

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const references = Object.fromEntries(Object.entries(records).map(([column, model]) => [column, {
        type: Sequelize.INTEGER,
        unique: true,
        references: { model, key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      }]));
      await queryInterface.createTable('seed_demo_records', {
        fixture_key: { type: Sequelize.STRING, primaryKey: true },
        ...references,
      }, { transaction });

      // The initialization row distinguishes legacy runs even if every fixture was deleted.
      await queryInterface.sequelize.query(`
        ALTER TABLE seed_demo_records ADD CONSTRAINT seed_demo_records_reference_check
        CHECK (
          num_nonnulls(user_id, category_id, customer_id, seller_id, product_id, coupon_id)
          = CASE WHEN fixture_key = 'initialized' THEN 0 ELSE 1 END
        )
      `, { transaction });
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('seed_demo_records');
  },
};
