import { ErroRelatorio } from "../services/relatorios.js";

// Erros de regra (ErroRelatorio) viram a lista "erros"; o resto segue para o middleware global.
function criarHandler(executar) {
  return async function handler(req, res, next) {
    try {
      return res.status(200).json(await executar(req));
    } catch (erro) {
      if (erro instanceof ErroRelatorio) {
        return res.status(erro.status).json({ erros: erro.erros });
      }
      return next(erro);
    }
  };
}

export function criarRelatorioController(servico) {
  if (!servico) {
    throw new Error("O serviço de relatórios é obrigatório.");
  }

  return {
    // GET /relatorios/faturamento
    faturamento: criarHandler(() => servico.faturamento()),
    // GET /relatorios/por-categoria
    porCategoria: criarHandler(() => servico.porCategoria()),
    // GET /relatorios/repasse (o serviço decide o que o vendedor pode ver)
    repasse: criarHandler((req) => servico.repasse(req.usuario)),
    // GET /relatorios/top-produtos
    topProdutos: criarHandler(() => servico.topProdutos()),
  };
}