export function tratarErroHttp(erro, req, res, next) {
  if (res.headersSent) {
    return next(erro);
  }

  if (erro?.type === "entity.parse.failed") {
    return res.status(400).json({
      erros: ["JSON inválido."]
    });
  }

  const status = Number(erro?.status ?? erro?.statusCode);

  if (Number.isInteger(status) && status >= 400 && status < 500) {
    return res.status(status).json({
      erros: erro.erros ?? [erro.message || "Requisição inválida."]
    });
  }

  return res.status(500).json({
    erros: ["Erro interno do servidor."]
  });
}
