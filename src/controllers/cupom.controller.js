import { ErroCupom } from "../services/cupom.service.js";

function validarServico(servico, nome) {
  if (typeof servico !== "function") {
    throw new TypeError(`Serviço ${nome} inválido.`);
  }
}

function criarHandler(executar) {
  return async function handler(req, res, next) {
    try {
      return await executar(req, res);
    } catch (erro) {
      if (erro instanceof ErroCupom) {
        return res.status(erro.status).json({
          erros: erro.erros,
        });
      }

      return next(erro);
    }
  };
}

export function criarCriarCupomController(criarCupom) {
  validarServico(criarCupom, "criarCupom");

  return criarHandler(async (req, res) => {
    const cupom = await criarCupom(req.body);
    return res.status(201).json(cupom);
  });
}

export function criarListarCuponsController(listarCupons) {
  validarServico(listarCupons, "listarCupons");

  return criarHandler(async (_req, res) => {
    const cupons = await listarCupons();
    return res.status(200).json(cupons);
  });
}

export function criarBuscarCupomController(buscarCupom) {
  validarServico(buscarCupom, "buscarCupom");

  return criarHandler(async (req, res) => {
    const cupom = await buscarCupom(req.params?.codigo);
    return res.status(200).json(cupom);
  });
}

export function criarDeletarCupomController(deletarCupom) {
  validarServico(deletarCupom, "deletarCupom");

  return criarHandler(async (req, res) => {
    const resultado = await deletarCupom(req.params?.codigo);
    return res.status(200).json(resultado);
  });
}
