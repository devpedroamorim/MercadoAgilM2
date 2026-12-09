import assert from "node:assert/strict";
import { test } from "node:test";
import { Sequelize } from "sequelize";
import { initModels } from "../src/models/db/index.js";

test("associações de OrderCoupon preservam a política de integridade das migrations", async (t) => {
  const sequelize = new Sequelize("postgres://localhost/sem_conexao", { logging: false });
  t.after(() => sequelize.close());
  const { Coupon, OrderCoupon } = initModels(sequelize);

  assert.equal(Coupon.options.paranoid, false);
  for (const campo of ["coupon_id", "order_id"]) {
    const { onDelete, onUpdate } = OrderCoupon.getAttributes()[campo];
    assert.deepEqual({ onDelete, onUpdate }, { onDelete: "RESTRICT", onUpdate: "CASCADE" });
  }
});
