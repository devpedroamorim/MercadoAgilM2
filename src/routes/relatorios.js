import { Router } from 'express';
import { criarControllerRelatorios } from '../controllers/relatorios.js';
import { autenticar, autorizarPapeis } from '../middlewares/auth.middleware.js';
import { criarServicoRelatorios } from '../services/relatorios.js';

export function criarRouterRelatorios(dependencias) {
  const controller = criarControllerRelatorios(criarServicoRelatorios(dependencias));
  const router = Router();
  const admin = autorizarPapeis('admin');

  router.use(autenticar);
  router.get('/faturamento', admin, controller.faturamento);
  router.get('/por-categoria', admin, controller.porCategoria);
  router.get('/repasse', autorizarPapeis('admin', 'vendedor'), controller.repasse);
  router.get('/top-produtos', admin, controller.topProdutos);
  return router;
}
