const PREFIXOS_POR_RECURSO = Object.freeze({
  auth: "/auth",
  produtos: "/produtos",
  cupons: "/cupons",
  pedidos: "/pedidos",
  relatorios: "/relatorios"
});

export function montarRotas(app, rotasPorRecurso = {}) {
  if (typeof app?.use !== "function") {
    throw new TypeError("Aplicação Express inválida.");
  }

  if (
    !rotasPorRecurso ||
    typeof rotasPorRecurso !== "object" ||
    Array.isArray(rotasPorRecurso)
  ) {
    throw new TypeError("As rotas precisam ser informadas por recurso.");
  }

  for (const [recurso, prefixo] of Object.entries(PREFIXOS_POR_RECURSO)) {
    const router = rotasPorRecurso[recurso];

    if (router === undefined || router === null) {
      continue;
    }

    if (typeof router !== "function") {
      throw new TypeError(`Router inválido para o recurso ${recurso}.`);
    }

    app.use(prefixo, router);
  }

  return app;
}

export { PREFIXOS_POR_RECURSO };
