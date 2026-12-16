export function criarRepositorioPedido({
    sequelize,
    Customer,
    Product,
    Category,
    Order,
    OrderItem,
    Coupon,
    OrderCoupon
} = {}) {
    if (
        typeof sequelize?.transaction !== "function" ||
        typeof Customer?.findOne !== "function" ||
        typeof Product?.findAll !== "function" ||
        typeof Category?.findAll !== "function" ||
        typeof Order?.create !== "function" ||
        typeof OrderItem?.bulkCreate !== "function" ||
        typeof Coupon?.findOne !== "function" ||
        typeof OrderCoupon?.create !== "function"
    ) {
        throw new Error("Dependências de repositório de pedidos inválidas.");
    }

    // Aceita instâncias Sequelize e objetos comuns usados nos testes
    const simples = (registro) =>
        typeof registro?.get === "function" ? registro.get({ plain: true }) : registro;

    //DECIMAL tem o costume de chegar do PostgreSQL como texto, por isso o Number
    function formatarItem(item) {
        const dados = simples(item);

        return {
            product_id: dados.product_id,
            category_id: dados.category_id,
            quantity: dados.quantity,
            unit_price: Number(dados.unit_price),
            tax_amount: Number(dados.tax_amount),
            commission_amount: Number(dados.commission_amount)
        };
    }

    function formatarCupom(cupom) {
        const dados = simples(cupom);

        return {
            id: dados.id,
            code: dados.code,
            type: dados.type,
            value: Number(dados.value),
            expires_at: new Date(dados.expires_at),
            minimum_value: Number(dados.minimum_value),
            cumulative: dados.cumulative
        };
    }

    function formatarPedido(pedido, itens, cupons = []) {
        const dados = simples(pedido);

        return {
            id: dados.id,
            customer_id: dados.customer_id,
            status: dados.status,
            subtotal: Number(dados.subtotal),
            discount: Number(dados.discount),
            shipping: Number(dados.shipping),
            total: Number(dados.total),
            items: itens.map(formatarItem),
            coupons: cupons.map(formatarCupom)
        };
    }

    //Detalhe completo do pedido, com "travar", bloqueia a linha do pedido até o fim da transação
    async function buscarPedidoPorId(id, { transacao, travar = false } = {}) {
        if (travar && transacao) {
            // Depois de aguardar a trava, o SELECT abaixo já vê as alterações confirmadas.
            const bloqueado = await Order.findByPk(id, {
                attributes: ["id"],
                transaction: transacao,
                lock: transacao.LOCK.UPDATE
            });
            if (!bloqueado) return null;
        }

        const pedido = await Order.findByPk(id, {
            include: [
                { model: OrderItem, as: "items" },
                { model: Coupon, as: "coupons", through: { attributes: [] } }
            ],
            order: [
                [{ model: OrderItem, as: "items" }, "id", "ASC"],
                [{ model: Coupon, as: "coupons" }, "id", "ASC"]
            ],
            transaction: transacao
        });
        if (!pedido) return null;
        const dados = simples(pedido);
        return formatarPedido(dados, dados.items, dados.coupons);
    }

    // LISTAGENS só precisam do tributo de cada ite para somar as taxes
    async function listar(where) {
        const pedidos = await Order.findAll({
            where,
            include: [{ model: OrderItem, as: "items", attributes: ["tax_amount"] }],
            order: [["id", "ASC"]]
        });

        return pedidos.map((pedido) => formatarPedido(pedido, simples(pedido).items));
    }

    return {
        executarTransacao(operacao) {
            return sequelize.transaction(operacao);
        },

        // o token traz users.id, o pedido usar customers.id
        async buscarClientePorUsuarioId(usuarioId) {
            const cliente = await Customer.findOne({
                where: { user_id: usuarioId },
                attributes: ["id", "state"]
            });

            if(!cliente) {
                return null;
            }

            const dados = simples(cliente);
            return { id: dados.id, state: dados.state };
        },

        // Preço e taxas vêm do banco (a categoria guarda tributo e comissao)
        async buscarProdutosPorIds(ids) {
            const produtos = await Product.findAll({
                where: { id: ids },
                include: [
                    {
                        model: Category,
                        as: "category",
                        attributes: ["tax_rate", "commission_rate"]
                    }
                ]
            });

            return produtos.map((produto) => {
                const dados = simples(produto);

                return {
                    id: dados.id,
                    price: Number(dados.price),
                    category_id: dados.category_id,
                    tax_rate: Number(dados.category.tax_rate),
                    commission_rate: Number(dados.category.commission_rate)
                };
            });
        },

        async criarPedido({ items, ...cabecalho }, transacao) {
            const pedido = await Order.create(cabecalho, { transaction: transacao });

            await OrderItem.bulkCreate(
                items.map((item) => ({ ...item, order_id: pedido.id })), { transaction: transacao }
            );

            return buscarPedidoPorId(pedido.id, { transacao });
        },

        listarPedidos() {
            return listar();
        },

        listarPedidosDoCliente(clienteId) {
            return listar({ customer_id: clienteId });
        },

        buscarPedidoPorId,

        atualizarPedido(id, dados, transacao) {
            return Order.update(dados, { where: { id }, transaction: transacao });
        },

        async buscarCupomPorCodigo(codigo, { transacao, travar = false } = {}) {
            const cupom = await Coupon.findOne({
                where: { code: codigo },
                transaction: transacao,
                lock: travar && transacao ? transacao.LOCK.UPDATE : undefined
            });

            return cupom ? formatarCupom(cupom) : null;
        },

        async removerCupomDoPedido({ pedidoId, cupomId, valores }, transacao) {
            await OrderCoupon.destroy({
                where: { order_id: pedidoId, coupon_id: cupomId },
                transaction: transacao
            });
            await Order.update(
                { discount: valores.discount, shipping: valores.shipping, total: valores.total },
                { where: { id: pedidoId }, transaction: transacao }
            );
            return buscarPedidoPorId(pedidoId, { transacao });
        },

        async adicionarCupomAoPedido({ pedidoId, cupomId, valores }, transacao) {
            await OrderCoupon.create(
                { order_id: pedidoId, coupon_id: cupomId },
                { transaction: transacao }  
            );

            await Order.update(
                {
                    discount: valores.discount,
                    shipping: valores.shipping,
                    total: valores.total
                },
                { where: { id: pedidoId }, transaction: transacao }
            );

            return buscarPedidoPorId(pedidoId, { transacao });
        }
    };
}

