import { criarPedidoSchema, aplicarCupomSchema } from "../schemas/pedido.schema.js";
import { idSchema } from "../schemas/produtoSchema.js";
import { REGIAO_POR_UF } from "../config/regras.js";
import { arredondar } from "../models/dinheiro.js";
import { Pedido } from "../models/Pedido.js";
import { calcularItens, calcularSubtotal, calcularValores, validarCupons } from "./pedido.calculo.js";

// aceita uma mensagem ou lista (o contrato devolve todos os problemas)
export class ErroPedido extends Error {
    constructor(mensagens, status = 400) {
        const erros = Array.isArray(mensagens) ? mensagens : [mensagens];
        super(erros.join(" "));
        this.name = "ErroPedido";
        this.status = status;
        this.erros = erros;
    }
}

// Violação de chave estrangeira: algo referenciado (produto, cliente, cupom, pedido) foi removido entre a leitura e a gravação.
function ehViolacaoDeChaveEstrangeira(erro) {
  return (
    erro?.name === "SequelizeForeignKeyConstraintError" ||
    erro?.parent?.code === "23503"
  );
}

const somar = (valores) => arredondar(valores.reduce((acc, valor) => acc + valor, 0));
const LIMITE_MONETARIO = 9_999_999_999.99; // DECIMAL(12,2)

// Formato das listagens (GET /pedidos).
function paraResumo(pedido) {
    return {
        id: pedido.id,
        customer_id: pedido.customer_id,
        status: pedido.status,
        subtotal: pedido.subtotal,
        discount: pedido.discount,
        shipping: pedido.shipping,
        total: pedido.total,
        taxes: somar(pedido.items.map((item) => item.tax_amount))
    };
}

// Formato do detalhe (contrato) sem tributo e comissão por item
function paraDetalhe(pedido) {
    return {
        id: pedido.id,
        customer_id: pedido.customer_id,
        status: pedido.status,
        items: pedido.items.map(({ product_id, quantity, unit_price }) => ({
            product_id,
            quantity,
            unit_price
        })),
        coupons: pedido.coupons.map((cupom) => cupom.code),
        subtotal: pedido.subtotal,
        discount: pedido.discount,
        shipping: pedido.shipping,
        total: pedido.total,
        taxes: somar(pedido.items.map((item) => item.tax_amount))
    };
}

// Recebe as operaçÕes de banco por dependência
export function criarServicoPedido({
  executarTransacao,
  buscarClientePorUsuarioId,
  buscarProdutosPorIds,
  criarPedido,
  listarPedidos,
  listarPedidosDoCliente,
  buscarPedidoPorId,
  buscarCupomPorCodigo,
  adicionarCupomAoPedido,
  removerCupomDoPedido,
  atualizarPedido
} = {}, { bloquearEstoque } = {}) {
  const operacoes = [
    executarTransacao,
    buscarClientePorUsuarioId,
    buscarProdutosPorIds,
    criarPedido,
    listarPedidos,
    listarPedidosDoCliente,
    buscarPedidoPorId,
    buscarCupomPorCodigo,
    adicionarCupomAoPedido
  ];

  if (operacoes.some((operacao) => typeof operacao !== "function")) {
    throw new Error("Dependências de pedido não configuradas.");
  }

  function validar(schema, dados, mensagem) {
    const validacao = schema.safeParse(dados);

    if(!validacao.success) {
        throw new ErroPedido(mensagem, 400);
    }

    return validacao.data;
  }

  const validarId = (id) => validar(idSchema, id, "ID inválido.");

    // Troca o erro de chave estrangeira do banco por um 409 claro (e não um 500).
  async function traduzirChaveEstrangeira(operacao, mensagem) {
    try {
      return await operacao();
    } catch (erro) {
      if (ehViolacaoDeChaveEstrangeira(erro)) {
        throw new ErroPedido(mensagem, 409);
      }

      throw erro;
    }
  }

  // o token traz users.id, o pedido usa customers.id
  async function obterCliente(usuarioId) {
    const cliente = await buscarClientePorUsuarioId(usuarioId);

    if(!cliente) {
        throw new ErroPedido("Usuário sem permissão.", 403);
    }

    return cliente;
  }

  // cliente só consegue ver o próprio pedido, admin consegue ver todos
  async function conferirAcesso(pedido, usuario) {
    if(usuario.papel === "admin") {
        return;
    }

    if(usuario.papel !== "cliente") {
        throw new ErroPedido("Usuário sem permissão.", 403);
    }

    const cliente = await obterCliente(usuario.id);

    if(String(pedido.customer_id) !== String(cliente.id)) {
        throw new ErroPedido("Esse pedido pertence a outro cliente.", 403);
    }
  }

  async function movimentarPedido(id, usuarioId, operacao) {
    const pedidoId = validarId(id);
    const cliente = await obterCliente(usuarioId);

    return executarTransacao(async (transacao) => {
        const atual = await buscarPedidoPorId(pedidoId, { transacao, travar: true });
        if (!atual) {
            throw new ErroPedido("Pedido não encontrado.", 404);
        }
        if (String(atual.customer_id) !== String(cliente.id)) {
            throw new ErroPedido("Esse pedido pertence a outro cliente.", 403);
        }

        const confirma = operacao === "confirmar";
        const movimentaEstoque = confirma ? atual.status === "aberto" : atual.status === "confirmado";
        const estoque = await bloquearEstoque(movimentaEstoque ? atual.items : [], transacao);
        const pedido = Pedido.reidratar({
            id: atual.id,
            status: atual.status,
            cliente: { id: cliente.id, regiao: REGIAO_POR_UF[cliente.state] },
            itens: atual.items.map((item) => ({
                quantidade: item.quantity,
                produto: {
                    id: item.product_id,
                    nome: estoque.nomeProduto(item.product_id),
                    preco: item.unit_price,
                    vendedor: {},
                    tributosHistoricos: item.tax_amount,
                    comissaoHistorica: item.commission_amount,
                },
            })),
            cupons: atual.coupons.map((cupom) => ({
                id: cupom.id,
                codigo: cupom.code,
                tipo: cupom.type,
                valor: cupom.value,
                validade: cupom.expires_at,
                valorMinimo: cupom.minimum_value,
                cumulativo: cupom.cumulative,
            })),
        });

        const resultado = confirma ? pedido.confirmar(estoque) : pedido.cancelar(estoque);
        if (!resultado.ok) {
            throw new ErroPedido(resultado.erros, 409);
        }

        const alteracoes = { status: pedido.status };
        if (confirma) {
            const { subtotal, descontos, frete, total } = resultado.dados.valores;
            Object.assign(alteracoes, { subtotal, discount: descontos.total, shipping: frete.cobrado, total });
        }

        const errosEstoque = await estoque.salvarAlteracoes();
        if (errosEstoque?.length) {
            throw new ErroPedido(errosEstoque, 409);
        }
        await atualizarPedido(pedidoId, alteracoes, transacao);
        return confirma ? paraDetalhe({ ...atual, ...alteracoes }) : resultado.dados;
    });
  }

  return {
    confirmar: (id, usuarioId) => movimentarPedido(id, usuarioId, "confirmar"),
    cancelar: (id, usuarioId) => movimentarPedido(id, usuarioId, "cancelar"),

    async criar(dados, usuarioId) {
        // validar o corpo (o cliente envia só product_id e quantity)
        const corpo = validar(criarPedidoSchema, dados, "Dados de pedido inválidos.");

        // identificar o cliente pelo token
        const cliente = await obterCliente(usuarioId);

        // busca preço e taxas no banco, nunca no corpo
        const ids = corpo.items.map((item) => item.product_id);
        const produtos = await buscarProdutosPorIds(ids);
        const porId = new Map(produtos.map((produto) => [produto.id, produto]));

        const faltando = ids.filter((id) => !porId.has(id));

        if (faltando.length > 0) {
            throw new ErroPedido(faltando.map((id) => `Produto ${id} não encontrado.`), 404);
        }

        // grava o preco, a categoria, o tributo e a comissão da compra
        const itens = calcularItens(
            corpo.items.map(({ product_id, quantity }) => {
                const produto = porId.get(product_id);

                return {
                    product_id,
                    category_id: produto.category_id,
                    quantity,
                    unit_price: produto.price,
                    tax_rate: produto.tax_rate,
                    commission_rate: produto.commission_rate
                };
            })
        );

        // Calcula subtotal, frete e total
        const { subtotal, discount, shipping, total } = calcularValores({
            itens,
            uf: cliente.state
        });
        if ([subtotal, discount, shipping, total].some((valor) => !Number.isFinite(valor) || valor > LIMITE_MONETARIO)) {
            throw new ErroPedido("O valor do pedido excede o limite permitido.", 400);
        }

        const pedido = await traduzirChaveEstrangeira(
            () => executarTransacao((transacao) =>
                criarPedido(
                    {
                        customer_id: cliente.id,
                        status: "aberto",
                        subtotal,
                        discount,
                        shipping,
                        total,
                        items: itens 
                    },
                    transacao
                )
            ),
            "Produto ou cliente removido durante a criação do pedido."
        );

        return paraDetalhe(pedido);
    },
    
    async listar(usuario) {
        if(usuario.papel === "admin") {
            return (await listarPedidos()).map(paraResumo); 
        }

        if(usuario.papel !== "cliente") {
            throw new ErroPedido("Usuário sem permissão.", 403);
        }

        const cliente = await obterCliente(usuario.id);
        return (await listarPedidosDoCliente(cliente.id)).map(paraResumo);
    },

    async buscar(id, usuario) {
        const pedido = await buscarPedidoPorId(validarId(id));

        if(!pedido) {
            throw new ErroPedido("Pedido não encontrado.", 404);
        }

        await conferirAcesso(pedido, usuario);
        return paraDetalhe(pedido);
    },

    async removerCupom(id, dados, usuarioId) {
        const pedidoId = validarId(id);
        const { code } = validar(aplicarCupomSchema, dados, "Dados de cupom inválidos.");
        const cliente = await obterCliente(usuarioId);

        // Mesma trava usada na aplicação e confirmação: serializa alterações no pedido.
        const pedido = await executarTransacao(async (transacao) => {
            const atual = await buscarPedidoPorId(pedidoId, { transacao, travar: true });
            if (!atual) throw new ErroPedido("Pedido não encontrado.", 404);
            if (String(atual.customer_id) !== String(cliente.id)) {
                throw new ErroPedido("Esse pedido pertence a outro cliente.", 403);
            }
            if (atual.status !== "aberto") {
                throw new ErroPedido("Só é possível remover cupom de um pedido aberto.", 409);
            }
            const cupom = atual.coupons.find((existente) => existente.code.toUpperCase() === code);
            if (!cupom) throw new ErroPedido("Cupom não aplicado a este pedido.", 404);

            // Não exclui o cupom oficial; remove somente sua associação ao pedido.
            const restantes = atual.coupons.filter((existente) => existente.id !== cupom.id);
            const valores = calcularValores({ itens: atual.items, cupons: restantes, uf: cliente.state });
            return removerCupomDoPedido(
                { pedidoId: atual.id, cupomId: cupom.id, valores }, transacao
            );
        });
        return paraDetalhe(pedido);
    },

    async aplicarCupom(id, dados, usuarioId) {
        const pedidoId = validarId(id);
        const { code } = validar(aplicarCupomSchema, dados, "Dados de cupom inválidos.");
        const cliente = await obterCliente(usuarioId);

        // a trava da linha do pedido impede que duas requisições simultâneas ultrapassem o limite de cupons
        const pedido = await traduzirChaveEstrangeira(() => executarTransacao(async (transacao) => {
            const atual = await buscarPedidoPorId(pedidoId, { transacao, travar: true });

            if (!atual) {
                throw new ErroPedido("Pedido não encontrado.", 404);
            }

            if(String(atual.customer_id) !== String(cliente.id)) {
                throw new ErroPedido("Esse pedido pertence a outro cliente.", 403);
            }

            if(atual.status !== "aberto") {
                throw new ErroPedido("Só é possível aplicar cupom em pedido aberto.", 409);
            }

            const cupom = await buscarCupomPorCodigo(code, { transacao, travar: true });

            if(!cupom) {
                throw new ErroPedido("Cupom não encontrado.", 404);
            }

            if(atual.coupons.some((existente) => existente.code === cupom.code)) {
                throw new ErroPedido(`O Cupom ${cupom.code} já está no pedido.`, 409);
            }

            const candidatos = [...atual.coupons, cupom];
            const problemas = validarCupons(candidatos, calcularSubtotal(atual.items));

            if(problemas.length > 0) {
                throw new ErroPedido(problemas, 409);
            }

            const valores = calcularValores({
                itens: atual.items,
                cupons: candidatos,
                uf: cliente.state
            });

            return adicionarCupomAoPedido(
                { pedidoId: atual.id, cupomId: cupom.id, valores },
                transacao
            );
        }), "Cupom ou pedido removido durante a aplicação do cupom.");

        return paraDetalhe(pedido);
    }
  };
}

