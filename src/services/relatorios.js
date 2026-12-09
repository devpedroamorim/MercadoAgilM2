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

export function criarServicoRelatorios({ sequelize }) {
  const consultar = (sql, replacements) =>
    sequelize.query(sql, { type: QueryTypes.SELECT, replacements });

  return {
    async faturamento() {
      const [totais] = await consultar(`
        SELECT COALESCE(SUM(total), 0)::float8 AS revenue,
               COUNT(*)::int AS order_count,
               COALESCE(ROUND(AVG(total), 2), 0)::float8 AS average_ticket
        FROM orders
        WHERE status = 'confirmado'
      `);
      return totais;
    },

    porCategoria() {
      return consultar(`
        SELECT c.id AS category_id, c.name AS category_name,
               SUM(i.quantity * i.unit_price)::float8 AS revenue
        FROM order_items i
        JOIN orders o ON o.id = i.order_id
        JOIN categories c ON c.id = i.category_id
        WHERE o.status = 'confirmado'
        GROUP BY c.id, c.name
        ORDER BY revenue DESC, c.id
      `);
    },

    repasse(usuario) {
      const filtro = usuario.papel === 'vendedor' ? 'AND s.user_id = :usuarioId' : '';
      return consultar(`
        SELECT s.id AS seller_id, s.store_name,
               SUM(i.quantity * i.unit_price)::float8 AS gross_value,
               SUM(i.commission_amount)::float8 AS commission,
               SUM(i.quantity * i.unit_price - i.commission_amount)::float8 AS net_value
        FROM order_items i
        JOIN orders o ON o.id = i.order_id
        JOIN products p ON p.id = i.product_id
        JOIN sellers s ON s.id = p.seller_id
        WHERE o.status = 'confirmado' ${filtro}
        GROUP BY s.id, s.store_name
        ORDER BY s.id
      `, filtro ? { usuarioId: usuario.id } : undefined);
    },

    topProdutos() {
      return consultar(`
        SELECT p.id AS product_id, p.name, SUM(i.quantity)::float8 AS quantity_sold
        FROM order_items i
        JOIN orders o ON o.id = i.order_id
        JOIN products p ON p.id = i.product_id
        WHERE o.status = 'confirmado'
        GROUP BY p.id, p.name
        ORDER BY quantity_sold DESC, p.id
        LIMIT 3
      `);
    },
  };
}
