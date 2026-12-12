const path = require('node:path');

module.exports = {
  config: path.resolve('config/database.cjs'),
  'models-path': path.resolve('src/models/db'),
  'seeders-path': path.resolve('seeders'),
  'migrations-path': path.resolve('migrations'),
};
