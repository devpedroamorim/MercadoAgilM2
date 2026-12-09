import { cupomSchema, idCupomSchema } from "../schemas/cupomSchema.js";

export class ErroCupom extends Error {
  constructor(mensagem, status, erros = [mensagem]) {
    super(mensagem);
    this.status = status;
    this.erros = erros;
  }
}

export function criarServicoCriarCupom({ repositorio }) {
  return async (dados) => {
    const validacao = cupomSchema.safeParse(dados);
    if (!validacao.success) {
      const erros = validacao.error.issues.map(({ message }) => message);
      throw new ErroCupom(erros[0], 400, erros);
    }

    try {
      return await repositorio.executarTransacao((transacao) =>
        repositorio.criar(validacao.data, transacao)
      );
    } catch (erro) {
      if (erro.name === "SequelizeUniqueConstraintError") {
        throw new ErroCupom("Já existe um cupom com este código.", 409);
      }
      throw erro;
    }
  };
}

export function criarServicoListarCupons({ repositorio }) {
  return () => repositorio.listarTodos();
}

export function criarServicoDeletarCupom({ repositorio }) {
  return async (id) => {
    const validacao = idCupomSchema.safeParse(id);
    if (!validacao.success) throw new ErroCupom("ID do cupom inválido.", 400);

    try {
      const resultado = await repositorio.executarTransacao((transacao) =>
        repositorio.deletar(validacao.data, transacao)
      );
      if (resultado === "ausente") throw new ErroCupom("Cupom não encontrado.", 404);
      if (resultado === "vinculado") throw new ErroCupom("Cupom associado a um pedido.", 409);
    } catch (erro) {
      if (erro.name === "SequelizeForeignKeyConstraintError") {
        throw new ErroCupom("Cupom associado a um pedido.", 409);
      }
      throw erro;
    }

    return { message: "Cupom excluído com sucesso." };
  };
}
