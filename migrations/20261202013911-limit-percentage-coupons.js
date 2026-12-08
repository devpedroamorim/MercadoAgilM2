'use strict';

const constraint = 'coupons_percentual_max_check';

module.exports = {
  async up(queryInterface, Sequelize) {
    const { Op } = Sequelize;
    await queryInterface.addConstraint('coupons', {
      fields: ['type', 'value'],
      type: 'check',
      name: constraint,
      where: {
        [Op.or]: [
          { type: { [Op.ne]: 'percentual' } },
          { value: { [Op.lte]: 100 } },
        ],
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.removeConstraint('coupons', constraint);
  },
};
