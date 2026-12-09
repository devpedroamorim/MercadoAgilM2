const responder = (buscar) => async (req, res) => {
  res.json(await buscar(req));
};

export function criarControllerRelatorios(servico) {
  return {
    faturamento: responder(servico.faturamento),
    porCategoria: responder(servico.porCategoria),
    repasse: responder((req) => servico.repasse(req.usuario)),
    topProdutos: responder(servico.topProdutos),
  };
}
