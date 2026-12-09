export function registrarRequisicoes(logger = console.info) {
  if (typeof logger !== "function") {
    throw new TypeError("O registrador de requisições precisa ser uma função.");
  }

  return (req, res, next) => {
    res.on("finish", () => {
      const caminho = req.route?.path
        ? `${req.baseUrl}${req.route.path}`
        : req.path;

      logger(`${req.method} ${caminho} ${res.statusCode}`);
    });

    return next();
  };
}
