require("dotenv").config();

if (!process.env.DATABASE_URL) {
  throw new Error("Configure DATABASE_URL no arquivo .env.");
}

const config = {
  use_env_variable: "DATABASE_URL",
  dialect: "postgres",
  logging: false,
  seederStorage: "sequelize",
};

module.exports = {
  development: config,
  test: config,
  production: config,
};
