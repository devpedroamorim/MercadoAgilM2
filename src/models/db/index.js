import { DataTypes } from 'sequelize';

/**
 * Registra os nove models Sequelize e suas associações.
 * Os models antigos do Módulo 1 ficam em src/models e continuam intactos.
 */
export function initModels(sequelize) {
  const User = sequelize.define('User', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    email: { type: DataTypes.STRING, allowNull: false, unique: true, validate: { isEmail: true } },
    password_hash: { type: DataTypes.STRING, allowNull: false },
    role: { type: DataTypes.STRING, allowNull: false, validate: { isIn: [['cliente', 'vendedor', 'admin']] } },
  }, { tableName: 'users', timestamps: false });

  const Customer = sequelize.define('Customer', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    user_id: { type: DataTypes.INTEGER, allowNull: false, unique: true },
    name: { type: DataTypes.STRING, allowNull: false },
    cpf: { type: DataTypes.STRING(11), allowNull: false, unique: true, validate: { len: [11, 11] } },
    state: { type: DataTypes.STRING(2), allowNull: false, validate: { len: [2, 2] } },
  }, { tableName: 'customers', timestamps: false });

  const Seller = sequelize.define('Seller', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    user_id: { type: DataTypes.INTEGER, allowNull: false, unique: true },
    store_name: { type: DataTypes.STRING, allowNull: false },
    cnpj: { type: DataTypes.STRING(14), allowNull: false, unique: true, validate: { len: [14, 14] } },
  }, { tableName: 'sellers', timestamps: false });

  const Category = sequelize.define('Category', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING, allowNull: false, unique: true },
    tax_rate: { type: DataTypes.DECIMAL(5, 4), allowNull: false, validate: { min: 0, max: 1 } },
    commission_rate: { type: DataTypes.DECIMAL(5, 4), allowNull: false, validate: { min: 0, max: 1 } },
  }, { tableName: 'categories', timestamps: false });

  const Product = sequelize.define('Product', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    seller_id: { type: DataTypes.INTEGER, allowNull: false },
    category_id: { type: DataTypes.INTEGER, allowNull: false },
    name: { type: DataTypes.STRING, allowNull: false },
    price: { type: DataTypes.DECIMAL(12, 2), allowNull: false, validate: { min: 0.01 } },
    stock: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 } },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, validate: { min: 1 } },
  }, { tableName: 'products', timestamps: false });

  const Order = sequelize.define('Order', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    customer_id: { type: DataTypes.INTEGER, allowNull: false },
    status: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'aberto',
      validate: { isIn: [['aberto', 'confirmado', 'cancelado']] },
    },
    subtotal: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
    discount: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
    shipping: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
    total: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, { tableName: 'orders', timestamps: false });

  const OrderItem = sequelize.define('OrderItem', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    order_id: { type: DataTypes.INTEGER, allowNull: false },
    product_id: { type: DataTypes.INTEGER, allowNull: false },
    category_id: { type: DataTypes.INTEGER, allowNull: false },
    quantity: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1 } },
    unit_price: { type: DataTypes.DECIMAL(12, 2), allowNull: false, validate: { min: 0.01 } },
    tax_amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
    commission_amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  }, {
    tableName: 'order_items',
    timestamps: false,
    indexes: [{ unique: true, fields: ['order_id', 'product_id'] }],
  });

  const Coupon = sequelize.define('Coupon', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    code: { type: DataTypes.STRING, allowNull: false, unique: true },
    type: { type: DataTypes.STRING, allowNull: false, validate: { isIn: [['percentual', 'fixo', 'frete']] } },
    value: { type: DataTypes.DECIMAL(12, 2), allowNull: false, validate: { min: 0 } },
    expires_at: { type: DataTypes.DATE, allowNull: false },
    minimum_value: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0, validate: { min: 0 } },
    cumulative: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  }, {
    tableName: 'coupons',
    timestamps: false,
    validate: {
      limitePercentual() {
        if (this.type === 'percentual' && Number(this.value) > 100) {
          throw new Error('O valor de um cupom percentual não pode ultrapassar 100.');
        }
      },
    },
  });

  const OrderCoupon = sequelize.define('OrderCoupon', {
    order_id: { type: DataTypes.INTEGER, primaryKey: true, allowNull: false },
    coupon_id: { type: DataTypes.INTEGER, primaryKey: true, allowNull: false },
  }, { tableName: 'order_coupons', timestamps: false });

  User.hasOne(Customer, { as: 'customer', foreignKey: 'user_id' });
  Customer.belongsTo(User, { as: 'user', foreignKey: 'user_id' });
  User.hasOne(Seller, { as: 'seller', foreignKey: 'user_id' });
  Seller.belongsTo(User, { as: 'user', foreignKey: 'user_id' });

  Seller.hasMany(Product, { as: 'products', foreignKey: 'seller_id' });
  Product.belongsTo(Seller, { as: 'seller', foreignKey: 'seller_id' });
  Category.hasMany(Product, { as: 'products', foreignKey: 'category_id' });
  Product.belongsTo(Category, { as: 'category', foreignKey: 'category_id' });
  Customer.hasMany(Order, { as: 'orders', foreignKey: 'customer_id' });
  Order.belongsTo(Customer, { as: 'customer', foreignKey: 'customer_id' });

  Order.hasMany(OrderItem, { as: 'items', foreignKey: 'order_id' });
  OrderItem.belongsTo(Order, { as: 'order', foreignKey: 'order_id' });
  Product.hasMany(OrderItem, { as: 'orderItems', foreignKey: 'product_id' });
  OrderItem.belongsTo(Product, { as: 'product', foreignKey: 'product_id' });
  Category.hasMany(OrderItem, { as: 'historicalItems', foreignKey: 'category_id' });
  OrderItem.belongsTo(Category, { as: 'category', foreignKey: 'category_id' });

  Order.belongsToMany(Coupon, {
    as: 'coupons', through: OrderCoupon, foreignKey: 'order_id', otherKey: 'coupon_id',
    onDelete: 'RESTRICT', onUpdate: 'CASCADE',
  });
  Coupon.belongsToMany(Order, {
    as: 'orders', through: OrderCoupon, foreignKey: 'coupon_id', otherKey: 'order_id',
    onDelete: 'RESTRICT', onUpdate: 'CASCADE',
  });

  return { User, Customer, Seller, Category, Product, Order, OrderItem, Coupon, OrderCoupon };
}
