import { ErroPedido } from "../services/pedido.service.js";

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
      if (erro instanceof ErroPedido) {
        return res.status(erro.status).json({
          erros: erro.erros,
        });
      }

      return next(erro);
    }
  };
}

function enriquecerClienteComUsuario(body, usuario) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return body;
  }

  if (
    body.cliente &&
    typeof body.cliente === "object" &&
    !Array.isArray(body.cliente) &&
    body.cliente.id === undefined &&
    usuario?.id !== undefined
  ) {
    const idNumerico = Number(usuario.id);
    return {
      ...body,
      cliente: {
        ...body.cliente,
        id: Number.isInteger(idNumerico) ? idNumerico : usuario.id,
      },
    };
  }

  return body;
}

export function criarCriarPedidoController(criarPedido) {
  validarServico(criarPedido, "criarPedido");

  return criarHandler(async (req, res) => {
    const dados = enriquecerClienteComUsuario(req.body, req.usuario);
    const pedido = await criarPedido(dados);
    return res.status(201).json(pedido);
  });
}

export function criarBuscarPedidoController(buscarPedido) {
  validarServico(buscarPedido, "buscarPedido");

  return criarHandler(async (req, res) => {
    const pedido = await buscarPedido(req.params?.id);
    return res.status(200).json(pedido);
  });
}

export function criarConfirmarPedidoController(confirmarPedido) {
  validarServico(confirmarPedido, "confirmarPedido");

  return criarHandler(async (req, res) => {
    const pedido = await confirmarPedido(req.params?.id);
    return res.status(200).json(pedido);
  });
}

export function criarCancelarPedidoController(cancelarPedido) {
  validarServico(cancelarPedido, "cancelarPedido");

  return criarHandler(async (req, res) => {
    const resultado = await cancelarPedido(req.params?.id);
    return res.status(200).json(resultado);
  });
}
