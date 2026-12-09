import { Op } from "sequelize";

function extrairDados(registro) {
  if (!registro) {
    return null;
  }

  return typeof registro.get === "function"
    ? registro.get({ plain: true })
    : registro;
}

function extrairProdutoId(item) {
  const produtoId = item?.produto?.id ?? item?.produtoId;

  if (!Number.isInteger(produtoId) || produtoId <= 0) {
    throw new Error("Item sem produtoId válido.");
  }

  return produtoId;
}

function extrairLinhasAfetadas(resultado) {
  if (typeof resultado === "number") {
    return resultado;
  }

  if (Array.isArray(resultado)) {
    if (typeof resultado[1] === "number") {
      return resultado[1];
    }

    if (Array.isArray(resultado[0])) {
      if (typeof resultado[0][1] === "number") {
        return resultado[0][1];
      }

      return resultado[0].length;
    }
  }

  return 0;
}

export function criarRepositorioEstoque({ sequelize, EstoqueModel } = {}) {
  if (
    typeof sequelize?.transaction !== "function" ||
    typeof EstoqueModel?.findAll !== "function" ||
    typeof EstoqueModel?.decrement !== "function" ||
    typeof EstoqueModel?.increment !== "function"
  ) {
    throw new Error("Dependências do repositório de estoque inválidas.");
  }

  function criarAdaptadorSincrono(saldosDoBanco = []) {
    const saldos = new Map();
    const alteracoes = new Map();

    for (const registro of saldosDoBanco) {
      const dados = extrairDados(registro);
      if (dados && Number.isInteger(dados.produtoId)) {
        saldos.set(dados.produtoId, Number(dados.quantidade ?? 0));
      }
    }

    const disponivel = (produtoId) => saldos.get(produtoId) ?? 0;

    return {
      disponivel,

      verificar(itens) {
        return itens
          .map(({ produto, quantidade }) => ({
            produto,
            pedido: quantidade,
            disponivel: disponivel(produto.id),
          }))
          .filter(({ pedido, disponivel: saldo }) => pedido > saldo);
      },

      darBaixa(itens) {
        for (const { produto, quantidade } of itens) {
          const id = extrairProdutoId({ produto });
          saldos.set(id, disponivel(id) - quantidade);
          alteracoes.set(id, (alteracoes.get(id) ?? 0) - quantidade);
        }
      },

      devolver(itens) {
        for (const { produto, quantidade } of itens) {
          const id = extrairProdutoId({ produto });
          saldos.set(id, disponivel(id) + quantidade);
          alteracoes.set(id, (alteracoes.get(id) ?? 0) + quantidade);
        }
      },

      async salvarAlteracoes(transacao) {
        if (!transacao) {
          throw new Error(
            "Uma transação é obrigatória para salvar alterações de estoque."
          );
        }

        const entradasOrdenadas = [...alteracoes.entries()].sort(
          ([idA], [idB]) => idA - idB
        );

        for (const [produtoId, delta] of entradasOrdenadas) {
          if (delta === 0) {
            continue;
          }

          if (delta < 0) {
            const quantidadeBaixa = Math.abs(delta);
            const resultado = await EstoqueModel.decrement("quantidade", {
              by: quantidadeBaixa,
              where: {
                produtoId,
                quantidade: { [Op.gte]: quantidadeBaixa },
              },
              transaction: transacao,
            });

            if (extrairLinhasAfetadas(resultado) === 0) {
              throw new Error(
                `Estoque insuficiente para baixar o produto ${produtoId}.`
              );
            }
          } else {
            await EstoqueModel.increment("quantidade", {
              by: delta,
              where: { produtoId },
              transaction: transacao,
            });
          }
        }

        alteracoes.clear();
      },
    };
  }

  return {
    executarTransacao(operacao) {
      return sequelize.transaction(operacao);
    },

    async buscarEBloquearEstoque(itens, transacao) {
      if (!transacao) {
        throw new Error(
          "Uma transação é obrigatória para bloquear o estoque."
        );
      }

      const idsOrdenados = [
        ...new Set((itens ?? []).map(extrairProdutoId)),
      ].sort((a, b) => a - b);

      if (idsOrdenados.length === 0) {
        return [];
      }

      const registros = await EstoqueModel.findAll({
        where: { produtoId: idsOrdenados },
        order: [["produtoId", "ASC"]],
        transaction: transacao,
        lock: transacao.LOCK?.UPDATE ?? "UPDATE",
      });

      return registros.map(extrairDados);
    },

    criarAdaptadorSincrono,
  };
}
