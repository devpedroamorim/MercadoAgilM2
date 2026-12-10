'use strict';

const nomeIndice = 'order_coupons_coupon_id_idx';

module.exports = {
  async up(queryInterface) {
    await queryInterface.addIndex('order_coupons', ['coupon_id'], { name: nomeIndice });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('order_coupons', nomeIndice);
  },
};
