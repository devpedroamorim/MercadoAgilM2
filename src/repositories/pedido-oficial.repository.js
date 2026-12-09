import { Op } from "sequelize";

export function criarRepositorioPedidoOficial({ Order, OrderItem, Product, Category, Coupon, OrderCoupon, Customer }) {
  const incluirProdutos = [{ model: Category, as: "category" }];
  const produtos = (ids, transaction) => Product.findAll({
    where: { id: ids }, include: incluirProdutos, transaction,
  });

  return {
    cliente: (user_id, transaction) => Customer.findOne({ where: { user_id }, transaction }),
    listar: (where) => Order.findAll({
      where, include: [{ model: OrderItem, as: "items" }], order: [["id", "ASC"]],
    }),
    buscar: (id, transaction) => Order.findByPk(id, {
      transaction, lock: transaction?.LOCK.UPDATE,
    }),
    itens: (order_id, transaction) => OrderItem.findAll({
      where: { order_id }, transaction, order: [["id", "ASC"]],
      include: [
        { model: Product, as: "product" },
        { model: Category, as: "category" },
      ],
    }),
    cupons: (pedido, transaction) => pedido.getCoupons({
      transaction, order: [["id", "ASC"]],
    }),
    perfil: (customerId, transaction) => Customer.findByPk(customerId, { transaction }),
    produtos,
    criar: (dados, transaction) => Order.create(dados, { transaction }),
    criarItens: (dados, transaction) => OrderItem.bulkCreate(dados, { transaction }),
    cupom: (code, transaction) => Coupon.findOne({
      where: { code }, transaction, lock: transaction.LOCK.KEY_SHARE,
    }),
    vincular: (order_id, coupon_id, transaction) => OrderCoupon.create({ order_id, coupon_id }, { transaction }),

    estoque: {
      async findAll({ where: { produtoId }, transaction, lock }) {
        const registros = await Product.findAll({
          where: { id: produtoId }, order: [["id", "ASC"]], transaction, lock,
        });
        return registros.map(({ id, stock }) => ({ produtoId: id, quantidade: stock }));
      },
      decrement(_campo, { by, where: { produtoId }, transaction }) {
        return Product.decrement("stock", {
          by, where: { id: produtoId, stock: { [Op.gte]: by } }, transaction,
        });
      },
      increment(_campo, { by, where: { produtoId }, transaction }) {
        return Product.increment("stock", { by, where: { id: produtoId }, transaction });
      },
    },
  };
}
