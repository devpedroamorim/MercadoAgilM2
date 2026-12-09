import { criarApi } from "./src/factories/api.factory.js";
import { sequelize, modelos } from "./src/models/index.js";

const porta = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(porta) || porta < 0 || porta > 65535) {
  throw new RangeError("PORT precisa ser um número entre 0 e 65535.");
}

const app = criarApi({ sequelize, ...modelos });

const servidor = app.listen(porta, () => {
  const endereco = servidor.address();
  const portaEmUso = endereco && typeof endereco === "object"
    ? endereco.port
    : porta;

  console.info(`API MercadoÁgil disponível na porta ${portaEmUso}.`);
});

