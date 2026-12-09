import { cupomParaDominio } from "../models/cupomParaDominio.js";
import { codigoCupomSchema, idCupomSchema } from "../schemas/cupomSchema.js";
import { criarRepositorioEstoque } from "../repositories/estoque.repository.js";
import { z } from "zod";
import { CATEGORIAS, REGIAO_POR_UF } from "../config/regras.js";
import { CupomDesconto } from "../models/CupomDesconto.js";
import { Pedido } from "../models/Pedido.js";

export class ErroPedido extends Error {
  constructor(mensagem, status = 400, erros) {
    super(mensagem);
    this.name = "ErroPedido";
    this.status = status;
    this.erros = Array.isArray(erros) && erros.length ? erros : [mensagem];
  }
}

const idPedidoSchema = z.coerce
  .number({ invalid_type_error: "ID do pedido inválido." })
  .int("ID do pedido inválido.")
  .positive("ID do pedido inválido.");

const itemEntradaSchema = z.object({
  produto: z.object({
    id: z.coerce.number().int().positive("ID do produto inválido."),
    nome: z.string().trim().min(1, "Nome do produto é obrigatório."),
    preco: z.coerce.number().positive("Preço do produto deve ser positivo."),
    categoria: z.enum(CATEGORIAS, {
      errorMap: () => ({
        message: `Categoria inválida. Use: ${CATEGORIAS.join(", ")}.`,
      }),
    }),
    vendedor: z.object({
      cnpj: z.string().trim().min(1, "CNPJ do vendedor é obrigatório."),
      nomeLoja: z.string().trim().min(1, "Nome da loja é obrigatório."),
    }),
  }),
  quantidade: z.coerce
    .number()
    .int("A quantidade precisa ser um número inteiro.")
    .positive("A quantidade precisa ser maior que zero."),
});

const criarPedidoSchema = z.object({
  cliente: z.object({
    id: z.coerce.number().int().positive("ID do cliente inválido."),
    nome: z.string().trim().min(1, "Nome do cliente é obrigatório.").optional(),
    uf: z.string().trim().length(2).optional(),
    regiao: z.string().trim().min(1).optional(),
  }),
  itens: z.array(itemEntradaSchema).default([]),
  cupons: z.array(z.any()).default([]),
});

function validarDependencias(deps, obrigatorias) {
  for (const [nome, obj, metodos] of obrigatorias) {
    if (!obj || metodos.some((m) => typeof obj[m] !== "function")) {
      throw new Error(
        `Dependência "${nome}" do serviço de pedidos não configurada.`
      );
    }
  }
}

function validarIdPedido(id) {
  const validacao = idPedidoSchema.safeParse(id);
  if (!validacao.success) {
    throw new ErroPedido("ID do pedido inválido.", 400);
  }
  return validacao.data;
}

function normalizarCliente(cliente) {
  const uf = cliente.uf ? cliente.uf.trim().toUpperCase() : undefined;
  return {
    ...cliente,
    nome: cliente.nome ?? `Cliente #${cliente.id}`,
    uf,
    regiao: cliente.regiao ?? (uf ? REGIAO_POR_UF[uf] : undefined),
  };
}

function normalizarCupom(cupom) {
  if (typeof cupom?.estaValido === "function") {
    return cupom;
  }

  const instancia = new CupomDesconto({
    ...cupom,
    validade: new Date(cupom?.validade),
  });

  if (cupom?.id !== undefined) {
    instancia.id = cupom.id;
  }

  return instancia;
}

export function criarServicoCriarPedido({
  repositorioPedido,
  sequelize,
} = {}) {
  validarDependencias(
    { repositorioPedido, sequelize },
    [
      ["repositorioPedido", repositorioPedido, ["salvar"]],
      ["sequelize", sequelize, ["transaction"]],
    ]
  );

  return async function criarPedido(dados) {
    const validacao = criarPedidoSchema.safeParse(dados);

    if (!validacao.success) {
      const mensagens = validacao.error.issues.map((issue) => issue.message);
      throw new ErroPedido(
        mensagens[0] ?? "Dados do pedido inválidos.",
        400,
        mensagens
      );
    }

    const { cliente, itens, cupons } = validacao.data;
    const clienteNormalizado = normalizarCliente(cliente);

    if (!clienteNormalizado.regiao) {
      throw new ErroPedido("Região ou UF do cliente é obrigatória.", 400);
    }

    return sequelize.transaction(async (transacao) => {
      const pedidoPuro = new Pedido(null, clienteNormalizado);

      for (const { produto, quantidade } of itens) {
        const resItem = pedidoPuro.adicionarItem(produto, quantidade);
        if (!resItem.ok) {
          throw new ErroPedido(resItem.erros[0], 400, resItem.erros);
        }
      }

      for (const cupom of cupons) {
        const resCupom = pedidoPuro.aplicarCupom(normalizarCupom(cupom));
        if (!resCupom.ok) {
          throw new ErroPedido(resCupom.erros[0], 400, resCupom.erros);
        }
      }

      const salvo = await repositorioPedido.salvar(pedidoPuro, transacao);
      pedidoPuro.id = salvo.id;

      return pedidoPuro.resumo();
    });
  };
}

export function criarServicoConfirmarPedido({
  repositorioPedido,
  repositorioEstoque,
  sequelize,
} = {}) {
  validarDependencias(
    { repositorioPedido, repositorioEstoque, sequelize },
    [
      ["repositorioPedido", repositorioPedido, ["buscarPorId", "salvar"]],
      [
        "repositorioEstoque",
        repositorioEstoque,
        ["buscarEBloquearEstoque", "criarAdaptadorSincrono"],
      ],
      ["sequelize", sequelize, ["transaction"]],
    ]
  );

  return async function confirmarPedido(id, opcoes = {}) {
    const pedidoId = validarIdPedido(id);

    return sequelize.transaction(async (transacao) => {
      const pedidoPuro = await repositorioPedido.buscarPorId(
        pedidoId,
        transacao,
        opcoes
      );

      if (!pedidoPuro) {
        throw new ErroPedido("Pedido não encontrado.", 404);
      }

      const saldos = await repositorioEstoque.buscarEBloquearEstoque(
        pedidoPuro.itens,
        transacao
      );
      const adaptador = repositorioEstoque.criarAdaptadorSincrono(saldos);

      const confirmacao = pedidoPuro.confirmar(adaptador);
      if (!confirmacao.ok) {
        throw new ErroPedido(
          confirmacao.erros[0] ?? "Não foi possível confirmar o pedido.",
          409,
          confirmacao.erros
        );
      }

      await adaptador.salvarAlteracoes(transacao);
      await repositorioPedido.salvar(pedidoPuro, transacao);

      return confirmacao.dados;
    });
  };
}

export function criarServicoCancelarPedido({
  repositorioPedido,
  sequelize,
} = {}) {
  validarDependencias(
    { repositorioPedido, sequelize },
    [
      [
        "repositorioPedido",
        repositorioPedido,
        ["cancelarPedido", "buscarPorId"],
      ],
      ["sequelize", sequelize, ["transaction"]],
    ]
  );

  return async function cancelarPedido(id) {
    const pedidoId = validarIdPedido(id);

    return sequelize.transaction(async (transacao) => {
      const canceladoAgora = await repositorioPedido.cancelarPedido(
        pedidoId,
        transacao
      );

      if (canceladoAgora) {
        return {
          id: pedidoId,
          status: "cancelado",
          estoqueDevolvido: true,
        };
      }

      const existente = await repositorioPedido.buscarPorId(
        pedidoId,
        transacao
      );

      if (!existente) {
        throw new ErroPedido("Pedido não encontrado.", 404);
      }

      if (existente.status === "cancelado") {
        return {
          id: pedidoId,
          status: "cancelado",
          estoqueDevolvido: false,
        };
      }

      throw new ErroPedido(
        "Apenas pedidos confirmados podem ser cancelados.",
        409
      );
    });
  };
}

export function criarServicoBuscarPedido({ repositorioPedido } = {}) {
  validarDependencias({ repositorioPedido }, [
    ["repositorioPedido", repositorioPedido, ["buscarPorId"]],
  ]);

  return async function buscarPedido(id, opcoes = {}) {
    const pedidoId = validarIdPedido(id);
    const pedido = await repositorioPedido.buscarPorId(
      pedidoId,
      undefined,
      opcoes
    );

    if (!pedido) {
      throw new ErroPedido("Pedido não encontrado.", 404);
    }

    return pedido.resumo();
  };
}

const criarSchema = z.strictObject({
  items: z.array(z.strictObject({
    product_id: z.number().int().positive().max(2147483647),
    quantity: z.number().int().positive().max(2147483647),
  })).min(1),
});
const aplicarSchema = z.strictObject({ code: codigoCupomSchema });

function validar(schema, dados) {
  const resultado = schema.safeParse(dados);
  if (!resultado.success) {
    const erros = resultado.error.issues.map(({ message }) => message);
    throw new ErroPedido(erros[0], 400, erros);
  }
  return resultado.data;
}

function clienteDominio(cliente) {
  return { id: cliente.id, nome: cliente.name, regiao: REGIAO_POR_UF[cliente.state] };
}

function produtoDominio(id, nome, preco, categoria, historico = {}) {
  return {
    id, nome, preco: Number(preco), categoria,
    vendedor: {},
    ...historico,
  };
}

function totais(calculo) {
  return {
    subtotal: calculo.subtotal, discount: calculo.descontos.total,
    shipping: calculo.frete.cobrado, total: calculo.total,
  };
}

function resumo(pedido, itens, cupons) {
  const dados = {
    id: pedido.id, customer_id: pedido.customer_id, status: pedido.status,
    subtotal: Number(pedido.subtotal), discount: Number(pedido.discount),
    shipping: Number(pedido.shipping), total: Number(pedido.total),
    taxes: Math.round(itens.reduce((soma, item) => soma + Number(item.tax_amount) * 100, 0)) / 100,
  };
  if (cupons) {
    dados.coupons = cupons.map(({ code }) => code);
    dados.items = itens.map(({ product_id, quantity, unit_price }) =>
      ({ product_id, quantity, unit_price: Number(unit_price) })
    );
  }
  return dados;
}

export function criarServicoPedidoOficial({ sequelize, repositorio }) {
  const estoque = criarRepositorioEstoque({ sequelize, EstoqueModel: repositorio.estoque });

  async function perfil(usuario, transaction) {
    const cliente = await repositorio.cliente(usuario.id, transaction);
    if (!cliente) throw new ErroPedido("Cliente não encontrado.", 404);
    return cliente;
  }

  async function carregar(id, usuario, transaction) {
    const pedido = await repositorio.buscar(validar(idCupomSchema, id), transaction);
    if (!pedido) throw new ErroPedido("Pedido não encontrado.", 404);
    const cliente = usuario.papel === "admin"
      ? await repositorio.perfil(pedido.customer_id, transaction)
      : await perfil(usuario, transaction);
    if (cliente.id !== pedido.customer_id) throw new ErroPedido("Acesso negado.", 403);
    const itens = await repositorio.itens(pedido.id, transaction);
    const cupons = await repositorio.cupons(pedido, transaction);
    return { pedido, cliente, itens, cupons };
  }

  function reidratar({ pedido, cliente, itens, cupons }) {
    return Pedido.reidratar({
      id: pedido.id, cliente: clienteDominio(cliente), status: pedido.status,
      itens: itens.map((item) => ({
        quantidade: item.quantity,
        produto: produtoDominio(item.product_id, item.product.name, item.unit_price, item.category.name, {
          tributosHistoricos: Number(item.tax_amount),
          comissaoHistorica: Number(item.commission_amount),
        }),
      })),
      cupons: cupons.map(cupomParaDominio),
    });
  }

  function verificar(resultado, status = 409) {
    if (!resultado.ok) throw new ErroPedido(resultado.erros[0], status, resultado.erros);
  }

  function alterar(operacao) {
    return (id, usuario, corpo) => sequelize.transaction(async (transaction) =>
      operacao(await carregar(id, usuario, transaction), transaction, corpo)
    );
  }

  return {
    criar: (corpo, usuario) => sequelize.transaction(async (transaction) => {
      const { items } = validar(criarSchema, corpo);
      const cliente = await perfil(usuario, transaction);
      const produtos = await repositorio.produtos(items.map((item) => item.product_id), transaction);
      const porId = new Map(produtos.map((produto) => [produto.id, produto]));
      const dominio = new Pedido(null, clienteDominio(cliente));

      for (const { product_id, quantity } of items) {
        const produto = porId.get(product_id);
        if (!produto) throw new ErroPedido("Produto não encontrado.", 404);
        verificar(dominio.adicionarItem(produtoDominio(
          produto.id, produto.name, produto.price, produto.category.name,
          { aliquotaTributos: Number(produto.category.tax_rate), taxaComissao: Number(produto.category.commission_rate) },
        ), quantity), 400);
      }

      const pedido = await repositorio.criar({
        customer_id: cliente.id, ...totais(dominio.calcular()),
      }, transaction);
      const itens = dominio.itensDetalhados().map((item) => ({
        order_id: pedido.id, product_id: item.produtoId,
        category_id: porId.get(item.produtoId).category_id, quantity: item.quantidade,
        unit_price: item.precoUnitario, tax_amount: item.tributos, commission_amount: item.comissao,
      }));
      await repositorio.criarItens(itens, transaction);
      return resumo(pedido, itens, []);
    }),

    async listar(usuario) {
      const where = usuario.papel === "admin" ? {} : { customer_id: (await perfil(usuario)).id };
      return (await repositorio.listar(where)).map((pedido) => resumo(pedido, pedido.items));
    },

    async buscar(id, usuario) {
      const { pedido, itens, cupons } = await carregar(id, usuario);
      return resumo(pedido, itens, cupons);
    },

    aplicar: alterar(async (dados, transaction, corpo) => {
      const { code } = validar(aplicarSchema, corpo);
      const cupom = await repositorio.cupom(code, transaction);
      if (!cupom) throw new ErroPedido("Cupom não encontrado.", 404);
      const dominio = reidratar(dados);
      verificar(dominio.aplicarCupom(cupomParaDominio(cupom)));
      await repositorio.vincular(dados.pedido.id, cupom.id, transaction);
      await dados.pedido.update(totais(dominio.calcular()), { transaction });
      return resumo(dados.pedido, dados.itens, [...dados.cupons, cupom]);
    }),

    confirmar: alterar(async (dados, transaction) => {
      const dominio = reidratar(dados);
      const saldos = await estoque.buscarEBloquearEstoque(dominio.itens, transaction);
      const adaptador = estoque.criarAdaptadorSincrono(saldos);
      verificar(dominio.confirmar(adaptador));
      await adaptador.salvarAlteracoes(transaction);
      await dados.pedido.update({ status: dominio.status, ...totais(dominio.calcular()) }, { transaction });
      return resumo(dados.pedido, dados.itens, dados.cupons);
    }),

    cancelar: alterar(async (dados, transaction) => {
      const dominio = reidratar(dados);
      const saldos = dominio.status === "confirmado"
        ? await estoque.buscarEBloquearEstoque(dominio.itens, transaction)
        : [];
      const adaptador = estoque.criarAdaptadorSincrono(saldos);
      verificar(dominio.cancelar(adaptador));
      await adaptador.salvarAlteracoes(transaction);
      await dados.pedido.update({ status: dominio.status }, { transaction });
      return { id: dominio.id, status: dominio.status };
    }),
  };
}
