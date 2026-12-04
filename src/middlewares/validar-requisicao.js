const FONTES_VALIDAVEIS = new Set(["body", "params"]);

export function validarRequisicao(esquemas = {}) {
  if (!esquemas || typeof esquemas !== "object" || Array.isArray(esquemas)) {
    throw new TypeError("Informe os schemas por fonte: body e/ou params.");
  }

  for (const [fonte, schema] of Object.entries(esquemas)) {
    if (!FONTES_VALIDAVEIS.has(fonte)) {
      throw new TypeError(`Fonte de validação não suportada: ${fonte}.`);
    }

    if (typeof schema?.safeParse !== "function") {
      throw new TypeError(`Schema Zod inválido para ${fonte}.`);
    }
  }

  return (req, res, next) => {
    const dadosValidados = {};
    const erros = [];

    for (const [fonte, schema] of Object.entries(esquemas)) {
      const resultado = schema.safeParse(req[fonte]);

      if (resultado.success) {
        dadosValidados[fonte] = resultado.data;
        continue;
      }

      erros.push(...resultado.error.issues.map((issue) => issue.message));
    }

    if (erros.length > 0) {
      return res.status(400).json({ erros });
    }

    Object.assign(req, dadosValidados);
    return next();
  };
}
