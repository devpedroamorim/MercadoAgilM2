import { QueryTypes } from 'sequelize';
import { arredondar } from '../models/dinheiro.js';
export function gerarRelatorio(pedidos) {
  const resumos = pedidos
    .filter((pedido) => pedido.status === 'confirmado')
    .map((pedido) => pedido.resumo());

  const faturamento = arredondar(resumos.reduce((acc, r) => acc + r.valores.total, 0));
  const quantidade = resumos.length;
  const ticketMedio = quantidade ? arredondar(faturamento / quantidade) : 0;

  const itens = resumos.flatMap((r) => r.itens);

  const porCategoria = itens.reduce(
    (acc, item) => ({
      ...acc,
      [item.categoria]: arredondar((acc[item.categoria] ?? 0) + item.valorBruto),
    }),
    {},
  );

  const repassePorVendedor = Object.values(
    itens.reduce((acc, item) => {
      const atual = acc[item.vendedorCnpj] ?? {
        cnpj: item.vendedorCnpj,
        nome: item.vendedorNome,
        bruto: 0,
        comissao: 0,
        repasse: 0,
      };
      return {
        ...acc,
        [item.vendedorCnpj]: {
          ...atual,
          bruto: arredondar(atual.bruto + item.valorBruto),
          comissao: arredondar(atual.comissao + item.comissao),
          repasse: arredondar(atual.repasse + item.repasse),
        },
      };
    }, {}),
  );

  const top3 = Object.values(
    itens.reduce((acc, item) => {
      const atual = acc[item.produtoId] ?? { nome: item.nome, quantidade: 0 };
      return { ...acc, [item.produtoId]: { ...atual, quantidade: atual.quantidade + item.quantidade } };
    }, {}),
  )
    .sort((a, b) => b.quantidade - a.quantidade)
    .slice(0, 3);

  const totais = resumos.reduce(
    (acc, r) => ({
      descontos: arredondar(acc.descontos + r.valores.descontos.total),
      tributos: arredondar(acc.tributos + r.valores.tributos),
      comissao: arredondar(acc.comissao + r.valores.comissao),
    }),
    { descontos: 0, tributos: 0, comissao: 0 },
  );

  return { faturamento, quantidade, ticketMedio, porCategoria, repassePorVendedor, top3, ...totais };
}

// ============================================================
// M2: relatórios feitos pelo BANCO (SQL via Sequelize).
// As contas (SUM, COUNT, AVG) são do PostgreSQL, não do JavaScript.
// Só pedidos com status 'confirmado' entram.
// Preço, categoria e comissão vêm de order_items (valores históricos
// gravados na criação do pedido), nunca do cadastro atual do produto.
// As mesmas consultas, comentadas, estão em docs/queries.sql.
// ============================================================

export class ErroRelatorio extends Error {
  constructor(status, ...erros) {
    super(erros[0]);
    this.name = 'ErroRelatorio';
    this.status = status;
    this.erros = erros;
  }
}

// O PostgreSQL devolve NUMERIC e COUNT como texto. O contrato pede número JSON.
const numero = (valor) => Number(valor ?? 0);

const SQL_FATURAMENTO = `
  SELECT
    COALESCE(SUM(o.total), 0)           AS revenue,
    COUNT(*)                            AS order_count,
    COALESCE(ROUND(AVG(o.total), 2), 0) AS average_ticket
  FROM orders o
  WHERE o.status = 'confirmado'
`;

const SQL_POR_CATEGORIA = `
  SELECT
    c.id   AS category_id,
    c.name AS category_name,
    SUM(oi.quantity * oi.unit_price) AS revenue
  FROM order_items oi
  JOIN orders o     ON o.id = oi.order_id
  JOIN categories c ON c.id = oi.category_id
  WHERE o.status = 'confirmado'
  GROUP BY c.id, c.name
  ORDER BY revenue DESC, c.id
`;

// O filtro do vendedor é uma constante fixa; o valor entra por :sellerId.
const FILTRO_VENDEDOR = 'AND s.id = :sellerId';

const sqlRepasse = (somenteUmVendedor) => `
  SELECT
    s.id         AS seller_id,
    s.store_name AS store_name,
    SUM(oi.quantity * oi.unit_price)                       AS gross_value,
    SUM(oi.commission_amount)                              AS commission,
    SUM(oi.quantity * oi.unit_price) - SUM(oi.commission_amount) AS net_value
  FROM order_items oi
  JOIN orders o   ON o.id = oi.order_id
  JOIN products p ON p.id = oi.product_id
  JOIN sellers s  ON s.id = p.seller_id
  WHERE o.status = 'confirmado'
  ${somenteUmVendedor ? FILTRO_VENDEDOR : ''}
  GROUP BY s.id, s.store_name
  ORDER BY s.id
`;

const SQL_TOP_PRODUTOS = `
  SELECT
    p.id   AS product_id,
    p.name AS name,
    SUM(oi.quantity) AS quantity_sold
  FROM order_items oi
  JOIN orders o   ON o.id = oi.order_id
  JOIN products p ON p.id = oi.product_id
  WHERE o.status = 'confirmado'
  GROUP BY p.id, p.name
  ORDER BY quantity_sold DESC, p.id
  LIMIT 3
`;

const SQL_VENDEDOR_DO_USUARIO = 'SELECT id FROM sellers WHERE user_id = :userId';

export function criarServicoRelatorios({ sequelize } = {}) {
  if (!sequelize) {
    throw new Error('A conexão Sequelize é obrigatória para os relatórios.');
  }

  const consultar = (sql, replacements = {}) =>
    sequelize.query(sql, { type: QueryTypes.SELECT, replacements });

  // O sub do JWT é users.id. O repasse usa sellers.id, então é preciso converter.
  async function buscarSellerId(usuarioId) {
    const userId = Number(usuarioId);
    if (!Number.isInteger(userId) || userId <= 0) return null;
    const [linha] = await consultar(SQL_VENDEDOR_DO_USUARIO, { userId });
    return linha ? Number(linha.id) : null;
  }

  return {
    // Sem pedidos confirmados, tudo volta 0 (COALESCE no SQL).
    async faturamento() {
      const [linha] = await consultar(SQL_FATURAMENTO);
      return {
        revenue: numero(linha?.revenue),
        order_count: numero(linha?.order_count),
        average_ticket: numero(linha?.average_ticket),
      };
    },

    async porCategoria() {
      const linhas = await consultar(SQL_POR_CATEGORIA);
      return linhas.map((l) => ({
        category_id: numero(l.category_id),
        category_name: l.category_name,
        revenue: numero(l.revenue),
      }));
    },

    // Administrador vê todos. Vendedor vê somente o próprio repasse.
    async repasse(usuario) {
      let sellerId = null;

      if (usuario?.papel === 'vendedor') {
        sellerId = await buscarSellerId(usuario.id);
        if (sellerId === null) {
          throw new ErroRelatorio(403, 'Perfil de vendedor não encontrado.');
        }
      } else if (usuario?.papel !== 'admin') {
        throw new ErroRelatorio(403, 'Você não tem permissão para acessar este recurso.');
      }

      const linhas = await consultar(
        sqlRepasse(sellerId !== null),
        sellerId !== null ? { sellerId } : {},
      );
      return linhas.map((l) => ({
        seller_id: numero(l.seller_id),
        store_name: l.store_name,
        gross_value: numero(l.gross_value),
        commission: numero(l.commission),
        net_value: numero(l.net_value),
      }));
    },

    async topProdutos() {
      const linhas = await consultar(SQL_TOP_PRODUTOS);
      return linhas.map((l) => ({
        product_id: numero(l.product_id),
        name: l.name,
        quantity_sold: numero(l.quantity_sold),
      }));
    },
  };
}