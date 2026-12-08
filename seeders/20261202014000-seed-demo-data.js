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

module.exports = {
  async up(queryInterface) {
    if (process.env.NODE_ENV !== 'development') {
      throw new Error('O seeder de demonstração só pode ser executado em NODE_ENV=development.');
    }

    const demoPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin123!';
    const password_hash = await bcrypt.hash(demoPassword, 12);
    const usersToInsert = [
      { email: 'admin@mercadoagil.com', password_hash, role: 'admin' },
      ...customers.map(({ email }) => ({ email, password_hash, role: 'cliente' })),
      ...sellers.map(({ email }) => ({ email, password_hash, role: 'vendedor' })),
    ];

    await queryInterface.bulkInsert('users', usersToInsert);
    await queryInterface.bulkInsert('categories', categories);

    const users = await queryInterface.sequelize.query(
      'SELECT id, email FROM users',
      { type: QueryTypes.SELECT },
    );
    const userIdByEmail = new Map(users.map(({ id, email }) => [email, id]));

    await queryInterface.bulkInsert('customers', customers.map(({ email, ...customer }) => ({
      ...customer,
      user_id: userIdByEmail.get(email),
    })));
    await queryInterface.bulkInsert('sellers', sellers.map(({ email, ...seller }) => ({
      ...seller,
      user_id: userIdByEmail.get(email),
    })));

    const categoryRows = await queryInterface.sequelize.query(
      'SELECT id, name FROM categories',
      { type: QueryTypes.SELECT },
    );
    const sellerRows = await queryInterface.sequelize.query(
      'SELECT id, store_name FROM sellers',
      { type: QueryTypes.SELECT },
    );
    const categoryIdByName = new Map(categoryRows.map(({ id, name }) => [name, id]));
    const sellerIdByName = new Map(sellerRows.map(({ id, store_name }) => [store_name, id]));

    const products = [
      { name: 'Mouse', price: 120, stock: 5, category: 'eletronicos', seller: 'TechBahia' },
      { name: 'Teclado Mecânico', price: 250, stock: 3, category: 'eletronicos', seller: 'TechBahia' },
      { name: 'Fone Bluetooth', price: 180, stock: 8, category: 'eletronicos', seller: 'TechBahia' },
      { name: 'Livro de JavaScript', price: 80, stock: 10, category: 'livros', seller: 'Livraria Sol' },
      { name: 'Livro de Node.js', price: 95, stock: 6, category: 'livros', seller: 'Livraria Sol' },
      { name: 'Café Torrado 500g', price: 24.9, stock: 20, category: 'alimentos', seller: 'Empório Nordestino' },
      { name: 'Camiseta Básica', price: 59.9, stock: 15, category: 'vestuario', seller: 'Empório Nordestino' },
      { name: 'Jarra Térmica', price: 89.9, stock: 4, category: 'casa', seller: 'Empório Nordestino' },
    ].map(({ category, seller, ...product }) => ({
      ...product,
      category_id: categoryIdByName.get(category),
      seller_id: sellerIdByName.get(seller),
    }));
    await queryInterface.bulkInsert('products', products);

    await queryInterface.bulkInsert('coupons', [
      { code: 'BEMVINDO10', type: 'percentual', value: 10, expires_at: '2027-06-30T23:59:59-03:00', minimum_value: 50, cumulative: true },
      { code: 'PDA15', type: 'fixo', value: 15, expires_at: '2027-06-30T23:59:59-03:00', minimum_value: 100, cumulative: true },
      { code: 'FRETEZERO', type: 'frete', value: 0, expires_at: '2027-06-30T23:59:59-03:00', minimum_value: 150, cumulative: false },
    ]);
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('products', {
      name: ['Mouse', 'Teclado Mecânico', 'Fone Bluetooth', 'Livro de JavaScript', 'Livro de Node.js', 'Café Torrado 500g', 'Camiseta Básica', 'Jarra Térmica'],
    });
    await queryInterface.bulkDelete('coupons', { code: ['BEMVINDO10', 'PDA15', 'FRETEZERO'] });
    await queryInterface.bulkDelete('categories', { name: categories.map(({ name }) => name) });
    await queryInterface.bulkDelete('sellers', { cnpj: sellers.map(({ cnpj }) => cnpj) });
    await queryInterface.bulkDelete('customers', { cpf: customers.map(({ cpf }) => cpf) });
    await queryInterface.bulkDelete('users', {
      email: ['admin@mercadoagil.com', ...customers.map(({ email }) => email), ...sellers.map(({ email }) => email)],
    });
  },
};
