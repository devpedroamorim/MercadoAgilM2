import { REGIAO_POR_UF } from "../config/regras.js";
import { Pedido } from "../models/Pedido.js";
import { criarRepositorioEstoque } from "./estoque.repository.js";

function extrairDados(registro) {
  if (!registro) {
    return null;
  }

  return typeof registro.get === "function"
    ? registro.get({ plain: true })
    : registro;
}

function mapearItensParaDominio(itens = []) {
  return itens.map((registro) => {
    const item = extrairDados(registro);

    return {
      produto: {
        id: item.produtoId,
        nome: item.produtoNome,
        preco: Number(item.precoUnitario),
        categoria: item.categoria,
        vendedor: {
          cnpj: item.vendedorCnpj,
          nomeLoja: item.vendedorNome,
        },
      },
      quantidade: item.quantidade,
    };
  });
}

function mapearCuponsParaDominio(dadosPedido) {
  if (Array.isArray(dadosPedido.pedidoCupons)) {
    return dadosPedido.pedidoCupons
      .map((registro) => {
        const pc = extrairDados(registro);
        return pc?.cupom ? extrairDados(pc.cupom) : pc;
      })
      .filter(Boolean);
  }

  if (Array.isArray(dadosPedido.cupons)) {
    return dadosPedido.cupons.map(extrairDados).filter(Boolean);
  }

  return [];
}

function construirClienteDominio(dadosPedido, clienteFornecido) {
  if (clienteFornecido) {
    return clienteFornecido;
  }

  if (dadosPedido.cliente) {
    const c = extrairDados(dadosPedido.cliente);
    return {
      ...c,
      regiao: c.regiao ?? (c.uf ? REGIAO_POR_UF[c.uf] : undefined),
    };
  }

  return {
    id: dadosPedido.clienteId,
    nome: `Cliente #${dadosPedido.clienteId}`,
  };
}

function extrairLinhasAtualizadas(resultado) {
  if (typeof resultado === "number") {
    return resultado;
  }

  if (Array.isArray(resultado)) {
    return typeof resultado[0] === "number" ? resultado[0] : 0;
  }

  return 0;
}

export function criarRepositorioPedido({
  sequelize,
  PedidoModel,
  ItemPedidoModel,
  PedidoCupomModel,
  CupomModel,
  EstoqueModel,
} = {}) {
  if (
    typeof sequelize?.transaction !== "function" ||
    typeof PedidoModel?.findOne !== "function" ||
    typeof PedidoModel?.create !== "function" ||
    typeof PedidoModel?.update !== "function" ||
    typeof ItemPedidoModel?.findAll !== "function" ||
    typeof ItemPedidoModel?.bulkCreate !== "function" ||
    typeof PedidoCupomModel?.bulkCreate !== "function" ||
    !CupomModel ||
    !EstoqueModel
  ) {
    throw new Error("Dependências do repositório de pedidos inválidas.");
  }

  const repositorioEstoque = criarRepositorioEstoque({
    sequelize,
    EstoqueModel,
  });

  function comTransacao(transacao, operacao) {
    if (transacao) {
      return operacao(transacao);
    }

    return sequelize.transaction(operacao);
  }

  async function persistirItensECupons(pedidoId, pedidoPuro, transacao) {
    const detalhes = pedidoPuro.itensDetalhados();
    if (detalhes.length > 0) {
      await ItemPedidoModel.bulkCreate(
        detalhes.map((item) => ({
          pedidoId,
          produtoId: item.produtoId,
          produtoNome: item.nome,
          categoria: item.categoria,
          quantidade: item.quantidade,
          precoUnitario: item.precoUnitario,
          vendedorCnpj: item.vendedorCnpj,
          vendedorNome: item.vendedorNome,
        })),
        { transaction: transacao }
      );
    }

    const cuponsComId = (pedidoPuro.cupons ?? []).filter(
      (cupom) => cupom?.id !== undefined && cupom?.id !== null
    );
    if (cuponsComId.length > 0) {
      await PedidoCupomModel.bulkCreate(
        cuponsComId.map((cupom) => ({
          pedidoId,
          cupomId: cupom.id,
        })),
        { transaction: transacao }
      );
    }
  }

  return {
    executarTransacao(operacao) {
      return sequelize.transaction(operacao);
    },

    async buscarPorId(id, transacao, { cliente } = {}) {
      const registro = await PedidoModel.findOne({
        where: { id },
        include: [
          { model: ItemPedidoModel, as: "itens" },
          {
            model: PedidoCupomModel,
            as: "pedidoCupons",
            include: [{ model: CupomModel, as: "cupom" }],
          },
        ],
        ...(transacao ? { transaction: transacao } : {}),
      });

      if (!registro) {
        return null;
      }

      const dados = extrairDados(registro);

      return Pedido.reidratar({
        id: dados.id,
        cliente: construirClienteDominio(dados, cliente),
        status: dados.status,
        itens: mapearItensParaDominio(dados.itens ?? []),
        cupons: mapearCuponsParaDominio(dados),
      });
    },

    async salvar(pedidoPuro, transacao) {
      if (!pedidoPuro) {
        throw new Error("Pedido inválido para persistência.");
      }

      return comTransacao(transacao, async (t) => {
        const calculo = pedidoPuro.calcular();
        const existente =
          pedidoPuro.id !== undefined && pedidoPuro.id !== null
            ? await PedidoModel.findOne({
                where: { id: pedidoPuro.id },
                transaction: t,
              })
            : null;

        if (!existente) {
          const clienteId = pedidoPuro.cliente?.id ?? pedidoPuro.clienteId;
          const criado = extrairDados(
            await PedidoModel.create(
              {
                ...(pedidoPuro.id !== undefined && pedidoPuro.id !== null
                  ? { id: pedidoPuro.id }
                  : {}),
                clienteId,
                status: pedidoPuro.status,
                total: calculo.total,
                frete: calculo.frete.cobrado,
                tributos: calculo.tributos,
              },
              { transaction: t }
            )
          );

          await persistirItensECupons(criado.id, pedidoPuro, t);
          return criado;
        }

        await PedidoModel.update(
          {
            status: pedidoPuro.status,
            total: calculo.total,
            frete: calculo.frete.cobrado,
            tributos: calculo.tributos,
          },
          {
            where: { id: pedidoPuro.id },
            transaction: t,
          }
        );

        return extrairDados(
          await PedidoModel.findOne({
            where: { id: pedidoPuro.id },
            transaction: t,
          })
        );
      });
    },

    async cancelarPedido(id, transacao) {
      return comTransacao(transacao, async (t) => {
        const registro = await PedidoModel.findOne({
          where: { id },
          transaction: t,
          lock: t.LOCK?.UPDATE ?? "UPDATE",
        });

        const dados = extrairDados(registro);
        if (!dados || dados.status !== "confirmado") {
          return false;
        }

        const resultadoUpdate = await PedidoModel.update(
          { status: "cancelado" },
          {
            where: { id, status: "confirmado" },
            transaction: t,
          }
        );

        if (extrairLinhasAtualizadas(resultadoUpdate) === 0) {
          return false;
        }

        const itensRegistro = await ItemPedidoModel.findAll({
          where: { pedidoId: id },
          order: [["produtoId", "ASC"]],
          transaction: t,
        });

        const itensDominio = mapearItensParaDominio(itensRegistro);
        if (itensDominio.length > 0) {
          const pedidoReidratado = Pedido.reidratar({
            id: dados.id,
            cliente: construirClienteDominio(dados),
            status: "confirmado",
            itens: itensDominio,
          });

          const saldos = await repositorioEstoque.buscarEBloquearEstoque(
            itensDominio,
            t
          );
          const adaptador = repositorioEstoque.criarAdaptadorSincrono(saldos);

          const cancelamento = pedidoReidratado.cancelar(adaptador);
          if (!cancelamento.ok) {
            throw new Error(cancelamento.erros.join("; "));
          }

          await adaptador.salvarAlteracoes(t);
        }

        return true;
      });
    },
  };
}
