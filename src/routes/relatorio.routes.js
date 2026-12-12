import { autenticar, autorizarPapeis } from "../middlewares/auth.middleware.js";

export function configurarRotasRelatorio(router, controller) {
  // todas as rotas de relatório exigem login (401 sem token válido)
  router.use(autenticar);

  const somenteAdmin = autorizarPapeis("admin");
  const adminOuVendedor = autorizarPapeis("admin", "vendedor");

  router.get("/faturamento", somenteAdmin, controller.faturamento);
  router.get("/por-categoria", somenteAdmin, controller.porCategoria);
  // vendedor só chega no próprio repasse: o filtro é feito no serviço
  router.get("/repasse", adminOuVendedor, controller.repasse);
  router.get("/top-produtos", somenteAdmin, controller.topProdutos);

  return router;
}