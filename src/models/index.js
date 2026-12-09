import { sequelize } from "../config/db.js";
import { initModels } from "./db/index.js";

export const modelos = initModels(sequelize);
export const { Coupon, OrderCoupon: PedidoCupomModel } = modelos;
export { sequelize };
