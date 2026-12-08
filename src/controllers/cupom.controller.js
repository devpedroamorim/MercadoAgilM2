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


/**
 * Preserva os nomes usados pelo servico, mas recebe/devolve o contrato REST
 * com campos em ingles, conforme docs/contratos-api.md.
 */
function adaptarEntrada(dados) {
  if (!dados || typeof dados !== "object" || Array.isArray(dados)) {
    return dados;
  }
  const mapa = {
    code: "codigo",
    type: "tipo",
    value: "valor",
    expires_at: "validade",
    minimum_value: "valorMinimo",
    cumulative: "cumulativo",
  };
  return Object.fromEntries(
    Object.entries(dados).map(([chave, valor]) => [mapa[chave] ?? chave, valor])
  );
}

function adaptarSaida(cupom) {
  if (!cupom) return cupom;
  return {
    id: cupom.id,
    code: cupom.codigo,
    type: cupom.tipo,
    value: cupom.valor == null ? null : Number(cupom.valor),
    expires_at: cupom.validade,
    minimum_value: cupom.valorMinimo == null ? null : Number(cupom.valorMinimo),
    cumulative: cupom.cumulativo,
  };
}

export function criarCriarCupomController(criarCupom) {
  validarServico(criarCupom, "criarCupom");

  return criarHandler(async (req, res) => {
    const cupom = await criarCupom(adaptarEntrada(req.body));
    return res.status(201).json(adaptarSaida(cupom));
  });
}

export function criarListarCuponsController(listarCupons) {
  validarServico(listarCupons, "listarCupons");

  return criarHandler(async (_req, res) => {
    const cupons = await listarCupons();
    return res.status(200).json(cupons.map(adaptarSaida));
  });
}

export function criarBuscarCupomController(buscarCupom) {
  validarServico(buscarCupom, "buscarCupom");

  return criarHandler(async (req, res) => {
    const cupom = await buscarCupom(req.params?.codigo);
    return res.status(200).json(adaptarSaida(cupom));
  });
}

export function criarDeletarCupomController(deletarCupom) {
  validarServico(deletarCupom, "deletarCupom");

  return criarHandler(async (req, res) => {
    await deletarCupom(req.params?.codigo);
    return res.status(200).json({ message: "Cupom excluído com sucesso." });
  });
}
