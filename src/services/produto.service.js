import { produtoHttpSchema, atualizarProdutoHttpSchema, idSchema } from "../schemas/produtoSchema.js";

export class ErroProduto extends Error {
    constructor(mensagem, status = 400) {
        super(mensagem);
        this.name = "ErroProduto";
        this.status = status;
    }
}

export function criarServicoProduto({
    listarProdutos,
    buscarProdutoPorId,
    buscarVendedorPorUsuarioId,
    categoriaExiste,
    produtoTemPedidos,
    criarProduto,
    atualizarProduto,
    excluirProduto
} = {}) {
    const operacoes = [
        listarProdutos,
        buscarProdutoPorId,
        buscarVendedorPorUsuarioId,
        categoriaExiste,
        produtoTemPedidos,
        criarProduto,
        atualizarProduto,
        excluirProduto
    ];

    if (operacoes.some((operacao) => typeof operacao !== "function"))  {
        throw new Error("Dependências de produtos não configuradas.")
    }

    function validar(schema, dados, mensagem) {
        const validacao = schema.safeParse(dados);

        if(!validacao.success) {
            throw new ErroProduto(mensagem, 400);
        }

        return validacao.data;
    }

    const validarId = (id) => validar(idSchema, id, "ID inválido.");

    const validarDados = (dados) => validar(produtoHttpSchema, dados, "Dados de produto inválidos.");

    // função para buscar produto no banco de dados
    async function buscar(id) {
        const produto = await buscarProdutoPorId(validarId(id));

        if (!produto) {
            throw new ErroProduto('Produto não encontrado.', 404);
        }

        return produto;
    }

    // função para buscar vendedor no banco de dados
    async function obterVendedor(usuarioId) {
        const vendedor = await buscarVendedorPorUsuarioId(usuarioId);

        if(!vendedor) {
            throw new ErroProduto("Usuário sem permissão.", 403);
        }

        return vendedor;
    }

    // função para buscar produto de determinado vendedor
    async function buscarDoVendedor(id, usuarioId) {
        const produto = await buscar(id);
        const vendedor = await obterVendedor(usuarioId);

        if(String(produto.seller_id) !== String(vendedor.id)) {
            throw new ErroProduto("Este produto pertence a outro vendedor.", 403);
        }

        return produto
    }

    // função para buscar categoria de produto
    async function validarCategoria(categoriaId) {
        if(!(await categoriaExiste(categoriaId))) {
            throw new ErroProduto("Categoria não encontrada.", 404);
        }
    }

    return {
        listar: () => listarProdutos(),
        buscar,

        async listarMeus(usuarioId) {
            const vendedor = await obterVendedor(usuarioId);
            // Nunca consultar o catálogo geral quando o vínculo estiver inválido.
            const sellerId = Number(vendedor.id);
            if (!Number.isSafeInteger(sellerId) || sellerId <= 0) {
                throw new ErroProduto("Usuário sem permissão.", 403);
            }
            return {
                seller_id: sellerId,
                store_name: vendedor.store_name,
                products: await listarProdutos(sellerId)
            };
        },
        buscarMeu: buscarDoVendedor,

        // criar um novo produto
        async criar(dados, usuarioId) {
            const produto = validarDados(dados);
            const vendedor = await obterVendedor(usuarioId);
            await validarCategoria(produto.category_id);
            return criarProduto({ ...produto, seller_id: vendedor.id });
        },

        // atualizar um produto já existente
        async atualizar(id, dados, usuarioId) {
            const produto = validar(atualizarProdutoHttpSchema, dados, "Dados de produto inválidos.");
            const atual = await buscarDoVendedor(id, usuarioId);
            await validarCategoria(produto.category_id);
            const atualizado = await atualizarProduto(atual.id, produto);

            if (!atualizado) {
                await buscar(atual.id);
                throw new ErroProduto("Produto alterado desde a consulta. Recarregue e revise os dados antes de salvar.", 409);
            }

            return atualizado;
        },

        // excluir um produto
        async excluir(id, usuarioId) {
            const atual = await buscarDoVendedor(id, usuarioId);

            // verifica se está em algum pedido, para preservar histórico de pedidos
            if (await produtoTemPedidos(atual.id)) {
                throw new ErroProduto("Produto associado a um pedido.", 409);
            }

            try {
                const removidos = await excluirProduto(atual.id);

                if (removidos === 0) {
                    throw new ErroProduto("Produto não encontrado.", 404);
                }
            } catch (erro) {
                // o banco recusa se um pedido surgir entre a verificação e a exclusão
                // PostgreSQL pode retornar 23001 (RESTRICT) como SequelizeDatabaseError.
                const codigo = erro?.original?.code ?? erro?.parent?.code ?? erro?.code;
                const restricao = erro?.original?.constraint ?? erro?.parent?.constraint
                    ?? erro?.constraint ?? erro?.index;
                if (
                    (erro?.name === "SequelizeForeignKeyConstraintError" ||
                        codigo === "23001" || codigo === "23503") &&
                    (!restricao || restricao === "order_items_product_id_fkey")
                ) {
                    throw new ErroProduto("Produto associado a um pedido.", 409);
                }

                throw erro;
            }
        }
    };
}

