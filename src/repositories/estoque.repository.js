export function criarRepositorioEstoque({ Product }) {
  return {
    async bloquearEstoque(itens, transaction) {
      const ids = [...new Set(itens.map(({ product_id }) => product_id))];
      const produtos = ids.length
        ? await Product.findAll({
            where: { id: ids },
            order: [["id", "ASC"]],
            transaction,
            lock: transaction.LOCK.UPDATE,
          })
        : [];

      const porId = new Map(produtos.map((produto) => [produto.id, produto]));
      const alteracoes = new Map();
      const disponivel = (id) => alteracoes.get(id) ?? porId.get(id)?.stock ?? 0;

      function alterar(itens, sinal) {
        for (const { produto, quantidade } of itens) {
          if (!porId.has(produto.id)) {
            throw new Error(`Produto ${produto.id} ausente durante a alteração do estoque.`);
          }
          alteracoes.set(produto.id, disponivel(produto.id) + sinal * quantidade);
        }
      }

      return {
        nomeProduto: (id) => porId.get(id)?.name ?? `Produto #${id}`,

        verificar(itens) {
          return itens
            .map(({ produto, quantidade }) => ({
              produto,
              pedido: quantidade,
              disponivel: disponivel(produto.id),
            }))
            .filter(({ pedido, disponivel }) => pedido > disponivel);
        },

        darBaixa: (itens) => alterar(itens, -1),
        devolver: (itens) => alterar(itens, 1),

        async salvarAlteracoes() {
          for (const produto of produtos) {
            if (alteracoes.has(produto.id)) {
              await produto.update({ stock: alteracoes.get(produto.id) }, { transaction });
            }
          }
        },
      };
    },
  };
}
