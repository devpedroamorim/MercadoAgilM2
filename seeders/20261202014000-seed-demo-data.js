'use strict';

const bcrypt = require('bcrypt');
const { QueryTypes } = require('sequelize');

const sellers = [
  { email: 'contato@techbahia.com.br', store_name: 'TechBahia', cnpj: '11222333000181' },
  { email: 'vendas@livrariasol.com.br', store_name: 'Livraria Sol', cnpj: '11444777000161' },
  { email: 'oi@emporionordestino.com.br', store_name: 'Empório Nordestino', cnpj: '06990590000123' },
];

const customers = [
  { email: 'ana.souza@exemplo.com', name: 'Ana Souza', cpf: '52998224725', state: 'BA' },
  { email: 'bruno.lima@exemplo.com', name: 'Bruno Lima', cpf: '11144477735', state: 'SP' },
  { email: 'carla.mendes@exemplo.com', name: 'Carla Mendes', cpf: '12345678909', state: 'RS' },
];

const categories = [
  { name: 'eletronicos', tax_rate: 0.12, commission_rate: 0.08 },
  { name: 'livros', tax_rate: 0, commission_rate: 0.15 },
  { name: 'alimentos', tax_rate: 0.05, commission_rate: 0.1 },
  { name: 'vestuario', tax_rate: 0.08, commission_rate: 0.12 },
  { name: 'casa', tax_rate: 0.1, commission_rate: 0.1 },
];

const products = [
  { name: 'Mouse', price: 120, stock: 5, category: 'eletronicos', seller: 'contato@techbahia.com.br' },
  { name: 'Teclado Mecânico', price: 250, stock: 3, category: 'eletronicos', seller: 'contato@techbahia.com.br' },
  { name: 'Fone Bluetooth', price: 180, stock: 8, category: 'eletronicos', seller: 'contato@techbahia.com.br' },
  { name: 'Livro de JavaScript', price: 80, stock: 10, category: 'livros', seller: 'vendas@livrariasol.com.br' },
  { name: 'Livro de Node.js', price: 95, stock: 6, category: 'livros', seller: 'vendas@livrariasol.com.br' },
  { name: 'Café Torrado 500g', price: 24.9, stock: 20, category: 'alimentos', seller: 'oi@emporionordestino.com.br' },
  { name: 'Camiseta Básica', price: 59.9, stock: 15, category: 'vestuario', seller: 'oi@emporionordestino.com.br' },
  { name: 'Jarra Térmica', price: 89.9, stock: 4, category: 'casa', seller: 'oi@emporionordestino.com.br' },
];

const coupons = [
  { code: 'BEMVINDO10', type: 'percentual', value: 10, expires_at: '2027-06-30T23:59:59-03:00', minimum_value: 50, cumulative: true },
  { code: 'PDA15', type: 'fixo', value: 15, expires_at: '2027-06-30T23:59:59-03:00', minimum_value: 100, cumulative: true },
  { code: 'FRETEZERO', type: 'frete', value: 0, expires_at: '2027-06-30T23:59:59-03:00', minimum_value: 150, cumulative: false },
];

const trackingTable = 'seed_demo_records';
const initializedKey = 'initialized';

// The keys identify fixtures. Only the foreign keys identify rows owned by this seed.
async function ensureRecords(queryInterface, transaction, tracked, table, idColumn, records) {
  const ids = new Map();
  for (const [key, values] of records) {
    const fixtureKey = `${table}:${key}`;
    const existing = tracked.get(fixtureKey);
    if (existing) {
      ids.set(key, existing[idColumn]);
      continue;
    }

    const [{ id }] = await queryInterface.bulkInsert(table, [values], {
      returning: ['id'],
      transaction,
    });
    await queryInterface.bulkInsert(trackingTable, [{
      fixture_key: fixtureKey,
      [idColumn]: id,
    }], { transaction });
    ids.set(key, id);
  }
  return ids;
}

function requireDevelopment() {
  if (process.env.NODE_ENV !== 'development') {
    throw new Error('O seeder de demonstração só pode ser executado em NODE_ENV=development.');
  }
}

module.exports = {
  async up(queryInterface) {
    requireDevelopment();
    const password_hash = await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD || 'Admin123!', 12);
    const db = queryInterface.sequelize;

    await db.transaction(async (transaction) => {
      await db.query('LOCK TABLE seed_demo_records IN SHARE ROW EXCLUSIVE MODE', { transaction });
      const rows = await db.query('SELECT * FROM seed_demo_records', {
        type: QueryTypes.SELECT,
        transaction,
      });
      const tracked = new Map(rows.map((row) => [row.fixture_key, row]));
      const users = [
        { email: 'admin@mercadoagil.com', role: 'admin' },
        ...customers.map(({ email }) => ({ email, role: 'cliente' })),
        ...sellers.map(({ email }) => ({ email, role: 'vendedor' })),
      ];
      const userIds = await ensureRecords(queryInterface, transaction, tracked, 'users', 'user_id',
        users.map((user) => [user.email, { ...user, password_hash }]));
      const categoryIds = await ensureRecords(queryInterface, transaction, tracked, 'categories', 'category_id',
        categories.map((category) => [category.name, category]));
      await ensureRecords(queryInterface, transaction, tracked, 'customers', 'customer_id',
        customers.map(({ email, ...customer }) => [email, { ...customer, user_id: userIds.get(email) }]));
      const sellerIds = await ensureRecords(queryInterface, transaction, tracked, 'sellers', 'seller_id',
        sellers.map(({ email, ...seller }) => [email, { ...seller, user_id: userIds.get(email) }]));
      await ensureRecords(queryInterface, transaction, tracked, 'products', 'product_id',
        products.map(({ category, seller, ...product }) => [
          product.name,
          { ...product, category_id: categoryIds.get(category), seller_id: sellerIds.get(seller) },
        ]));
      await ensureRecords(queryInterface, transaction, tracked, 'coupons', 'coupon_id',
        coupons.map((coupon) => [coupon.code, coupon]));

      if (!tracked.has(initializedKey)) {
        await queryInterface.bulkInsert(trackingTable, [{ fixture_key: initializedKey }], { transaction });
      }
    });
  },

  async down(queryInterface) {
    requireDevelopment();
    const db = queryInterface.sequelize;
    await db.transaction(async (transaction) => {
      // Keep new references from appearing while deciding which rows can be deleted.
      await db.query(`
        LOCK TABLE seed_demo_records, users, categories, customers, sellers,
          products, coupons, orders, order_items, order_coupons
        IN SHARE ROW EXCLUSIVE MODE
      `, { transaction });
      const [initialized] = await db.query(
        'SELECT 1 FROM seed_demo_records WHERE fixture_key = :key',
        { replacements: { key: initializedKey }, type: QueryTypes.SELECT, transaction },
      );
      if (!initialized) {
        throw new Error('Seed antigo sem registros de origem. Faça backup, aponte DATABASE_URL para um banco de desenvolvimento vazio e rode as migrations e o seed.');
      }

      await db.query(`
        DELETE FROM products p USING seed_demo_records seed
        WHERE p.id = seed.product_id
          AND NOT EXISTS (SELECT 1 FROM order_items WHERE product_id = p.id);

        DELETE FROM coupons c USING seed_demo_records seed
        WHERE c.id = seed.coupon_id
          AND NOT EXISTS (SELECT 1 FROM order_coupons WHERE coupon_id = c.id);

        DELETE FROM categories c USING seed_demo_records seed
        WHERE c.id = seed.category_id
          AND NOT EXISTS (SELECT 1 FROM products WHERE category_id = c.id)
          AND NOT EXISTS (SELECT 1 FROM order_items WHERE category_id = c.id);

        DELETE FROM sellers s USING seed_demo_records seed
        WHERE s.id = seed.seller_id
          AND NOT EXISTS (SELECT 1 FROM products WHERE seller_id = s.id);

        DELETE FROM customers c USING seed_demo_records seed
        WHERE c.id = seed.customer_id
          AND NOT EXISTS (SELECT 1 FROM orders WHERE customer_id = c.id);

        DELETE FROM users u USING seed_demo_records seed
        WHERE u.id = seed.user_id
          AND NOT EXISTS (SELECT 1 FROM sellers WHERE user_id = u.id)
          AND NOT EXISTS (SELECT 1 FROM customers WHERE user_id = u.id);
      `, { transaction });
    });
  },
};
