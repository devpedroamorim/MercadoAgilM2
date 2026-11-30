import {
  faturamentoSql,
  porCategoriaSql,
  repasseSql,
  topProdutosSql,
} from '../services/relatorios.js';

// O controlador só recebe o pedido e responde. Quem decide é o serviço.
const responder = (buscar) => async (req, res, next) => {
  try {
    res.status(200).json(await buscar(req));
  } catch (erro) {
    next(erro); // o middleware de erros (Azul) cuida do resto
  }
};

export const faturamento = responder(() => faturamentoSql());
export const porCategoria = responder(() => porCategoriaSql());
export const topProdutos = responder(() => topProdutosSql());

// TODO (depende da Issue #6, login e papéis): se o usuário logado for
// vendedor, passar o id do vendedor dele no lugar de null. Admin passa null.
export const repasse = responder(() => repasseSql(null));