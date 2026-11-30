import { Router } from 'express';
import * as controller from '../controllers/relatorios.js';

const router = Router();

// TODO (depende da Issue #6): colocar antes os middlewares de login (401)
// e de papéis (403). Admin acessa os 4; vendedor só o próprio /repasse.
router.get('/faturamento', controller.faturamento);
router.get('/porcategoria', controller.porCategoria);
router.get('/repasse', controller.repasse);
router.get('/top-produtos', controller.topProdutos);

export default router;