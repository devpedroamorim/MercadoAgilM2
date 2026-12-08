import { DataTypes } from "sequelize";

export function definirCupomModel(sequelize) {
  return sequelize.define(
    "Cupom",
    {
      id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true,
        allowNull: false,
      },
      codigo: {
        field: "code",
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
        set(valor) {
          this.setDataValue(
            "codigo",
            typeof valor === "string" ? valor.trim().toUpperCase() : valor
          );
        },
        validate: {
          notEmpty: {
            msg: "Informe o código.",
          },
          len: {
            args: [3, 255],
            msg: "O código precisa ter pelo menos 3 letras.",
          },
        },
      },
      tipo: {
        type: DataTypes.STRING,
        field: "type",
        allowNull: false,
        validate: {
          isIn: {
            args: [["percentual", "fixo", "frete"]],
            msg: "Tipo inválido. Use percentual, fixo ou frete.",
          },
        },
      },
      valor: {
        type: DataTypes.DECIMAL(12, 2),
        field: "value",
        allowNull: false,
        get() {
          const valor = this.getDataValue("valor");
          return valor === null || valor === undefined ? null : Number(valor);
        },
        validate: {
          min: {
            args: [0],
            msg: "O valor do cupom não pode ser negativo.",
          },
        },
      },
      validade: {
        field: "expires_at",
        type: DataTypes.DATE,
        allowNull: false,
        validate: {
          isDate: {
            msg: "Validade inválida. Use o formato AAAA-MM-DD.",
          },
          dataFutura(valor) {
            if (new Date(valor) <= new Date()) {
              throw new Error("A validade do cupom precisa ser uma data futura.");
            }
          },
        },
      },
      valorMinimo: {
        type: DataTypes.DECIMAL(12, 2),
        field: "minimum_value",
        allowNull: false,
        defaultValue: 0,
        validate: {
          min: {
            args: [0],
            msg: "O valor mínimo não pode ser negativo.",
          },
        },
      },
      cumulativo: {
        field: "cumulative",
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
    },
    {
      tableName: "coupons",
      timestamps: true,
      createdAt: false,
      updatedAt: false,
      deletedAt: "deleted_at",
      paranoid: true,
      validate: {
        percentualMaximo() {
          if (this.tipo === "percentual" && Number(this.valor) > 100) {
            throw new Error("Cupom percentual não pode passar de 100%.");
          }
        },
      },
    }
  );
}
