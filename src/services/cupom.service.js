import { cupomSchema } from "../schemas/cupomSchema.js";

export class ErroCupom extends Error {
  constructor(mensagem, status = 400, erros) {
    super(mensagem);
    this.name = "ErroCupom";
    this.status = status;
    this.erros = Array.isArray(erros) && erros.length ? erros : [mensagem];
  }
}

function validarRepositorio(repositorio, metodos) {
  if (
    !repositorio ||
    metodos.some((metodo) => typeof repositorio[metodo] !== "function")
  ) {
    throw new Error("Dependências do serviço de cupons não configuradas.");
  }
}

function executarComTransacao(repositorio, operacao) {
  if (typeof repositorio.executarTransacao === "function") {
    return repositorio.executarTransacao(operacao);
  }

  return operacao(undefined);
}

function normalizarCodigoObrigatorio(codigo) {
  const codigoNormalizado = String(codigo ?? "").trim().toUpperCase();

  if (!codigoNormalizado) {
    throw new ErroCupom("Informe o código do cupom.", 400);
  }

  return codigoNormalizado;
}

export function criarServicoCriarCupom({ repositorio } = {}) {
  validarRepositorio(repositorio, ["criar", "buscarPorCodigo"]);

  return async function criarCupom(dados) {
    const validacao = cupomSchema.safeParse(dados);

    if (!validacao.success) {
      const mensagens = validacao.error.issues.map((issue) => issue.message);
      throw new ErroCupom(
        mensagens[0] ?? "Dados do cupom inválidos.",
        400,
        mensagens
      );
    }

    const dadosCupom = validacao.data;

    try {
      return await executarComTransacao(repositorio, async (transacao) => {
        const existente = await repositorio.buscarPorCodigo(
          dadosCupom.codigo,
          transacao
        );

        if (existente) {
          throw new ErroCupom("Já existe um cupom com este código.", 409);
        }

        return await repositorio.criar(dadosCupom, transacao);
      });
    } catch (erro) {
      if (erro?.name === "SequelizeUniqueConstraintError") {
        throw new ErroCupom("Já existe um cupom com este código.", 409);
      }

      throw erro;
    }
  };
}

export function criarServicoListarCupons({ repositorio } = {}) {
  validarRepositorio(repositorio, ["listarTodos"]);

  return async function listarCupons() {
    return repositorio.listarTodos();
  };
}

export function criarServicoBuscarCupom({ repositorio } = {}) {
  validarRepositorio(repositorio, ["buscarPorCodigo"]);

  return async function buscarCupom(codigo) {
    const codigoNormalizado = normalizarCodigoObrigatorio(codigo);
    const cupom = await repositorio.buscarPorCodigo(codigoNormalizado);

    if (!cupom) {
      throw new ErroCupom("Cupom não encontrado.", 404);
    }

    return cupom;
  };
}

export function criarServicoDeletarCupom({ repositorio } = {}) {
  validarRepositorio(repositorio, ["deletar"]);

  return async function deletarCupom(codigo) {
    const codigoNormalizado = normalizarCodigoObrigatorio(codigo);

    const removido = await executarComTransacao(repositorio, (transacao) =>
      repositorio.deletar(codigoNormalizado, transacao)
    );

    if (!removido) {
      throw new ErroCupom("Cupom não encontrado.", 404);
    }

    return { removido: codigoNormalizado };
  };
}
