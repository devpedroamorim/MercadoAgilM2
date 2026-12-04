import { sequelize } from "../config/db.js";
import { definirCupomModel } from "./CupomModel.js";

const CupomModel = definirCupomModel(sequelize);

export { sequelize, CupomModel };
