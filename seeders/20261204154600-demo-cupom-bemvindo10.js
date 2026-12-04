"use strict";

/** @type {import('sequelize-cli').Seeder} */
module.exports = {
  async up(queryInterface) {
    const agora = new Date();

    await queryInterface.bulkInsert(
      "cupons",
      [
        {
          codigo: "BEMVINDO10",
          tipo: "percentual",
          valor: 10,
          validade: new Date("2026-12-31T23:59:59.000Z"),
          valorMinimo: 50,
          cumulativo: true,
          createdAt: agora,
          updatedAt: agora,
        },
      ],
      { ignoreDuplicates: true }
    );
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete("cupons", { codigo: "BEMVINDO10" }, {});
  },
};
