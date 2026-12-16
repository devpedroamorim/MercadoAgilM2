export function criarRepositorioProduto({
  Product,
  Seller,
  Category,
  OrderItem
} = {}) {
  // Verifica se todos os models foram fornecidos.
  if (
    typeof Product?.findAll !== "function" ||
    typeof Product?.findByPk !== "function" ||
    typeof Product?.create !== "function" ||
    typeof Product?.update !== "function" ||
    typeof Product?.destroy !== "function" ||
    typeof Seller?.findOne !== "function" ||
    typeof Category?.findByPk !== "function" ||
    typeof OrderItem?.count !== "function"
  ) {
    throw new Error("Dependências do repositório de produtos inválidas.");
  }

    // converte o registro para o formato do contrato.
    // DECIMAL tem costume de chegar do banco como texto, por isso o NUMBER.
    function formatar(produto) {
        if(!produto) {
            return null;
        }

        const dados = 
            typeof produto.get === "function" ? produto.get({ plain: true }) : produto;

        return {
            id: dados.id,
            name: dados.name,
            price: Number(dados.price),
            stock: dados.stock,
            seller_id: dados.seller_id,
            category_id: dados.category_id,
            version: dados.version
        };
    }

    return {
        async listarProdutos(sellerId) {
            const produtos = await Product.findAll({
                ...(sellerId === undefined ? {} : { where: { seller_id: sellerId } }),
                order: [["id", "ASC"]]
            });
            return produtos.map(formatar);
        },

        async buscarProdutoPorId(id) {
            return formatar(await Product.findByPk(id));
        },

        async buscarVendedorPorUsuarioId(usuarioId) {
            return Seller.findOne({ where: { user_id: usuarioId } });
        },

        async categoriaExiste(categoriaId) {
            return Boolean(await Category.findByPk(categoriaId));
        },

        async produtoTemPedidos(produtoId) {
            const total = await OrderItem.count({ where: { product_id: produtoId } });
            return total > 0;
        },

        async criarProduto(dados) {
            return formatar(await Product.create(dados));
        },

        async atualizarProduto(id, { version, ...dados }) {
            const [quantidade, produtos] = await Product.update({ ...dados, version: version + 1 }, {
                where: { id, version },
                returning: true
            });

            if (quantidade === 0) {
                return null;
            }

            return formatar(produtos[0]);
        },

        excluirProduto(id) {
            return Product.destroy({ where: { id } });
        }
    };
}

