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
// As mesmas consultas, comentadas, estão em docs/queries.sql.
// ============================================================

// A conexão só é carregada na hora de usar. Assim o menu antigo (M1)
// continua abrindo mesmo enquanto o src/config/db.js ainda está vazio.
async function consultar(sql, replacements = {}) {
  const { QueryTypes } = await import('sequelize');
  const { sequelize } = await import('../config/db.js');
  return sequelize.query(sql, { type: QueryTypes.SELECT, replacements });
}

// RELATÓRIO 1: faturamento, quantidade de pedidos e ticket médio.
// Sem pedidos confirmados, tudo volta 0 (por causa do COALESCE).
export async function faturamentoSql() {
  const [linha] = await consultar(`
    SELECT
      COALESCE(SUM(total), 0)           AS faturamento,
      COUNT(*)                          AS quantidade_pedidos,
      COALESCE(ROUND(AVG(total), 2), 0) AS ticket_medio
    FROM pedidos
    WHERE status = 'confirmado'
  `);
  return linha;
}

// RELATÓRIO 2: faturamento por categoria (itens antes dos descontos).
export function porCategoriaSql() {
  return consultar(`
    SELECT
      c.nome AS categoria,
      SUM(ip.quantidade * ip.preco_unitario) AS faturamento
    FROM itens_pedido ip
    JOIN pedidos p     ON p.id = ip.pedido_id
    JOIN produtos pr   ON pr.id = ip.produto_id
    JOIN categorias c  ON c.id = pr.categoria_id
    WHERE p.status = 'confirmado'
    GROUP BY c.nome
    ORDER BY faturamento DESC
  `);
}

// RELATÓRIO 3: repasse por vendedor (bruto, comissão e valor a repassar).
// Com vendedorId, devolve só o repasse daquele vendedor.
export function repasseSql(vendedorId = null) {
  const filtroVendedor = vendedorId ? 'AND v.id = :vendedorId' : '';
  return consultar(
    `
    SELECT
      v.nome_loja AS vendedor,
      SUM(ip.quantidade * ip.preco_unitario) AS valor_bruto,
      SUM(ip.quantidade * ip.preco_unitario * c.comissao / 100) AS comissao,
      SUM(ip.quantidade * ip.preco_unitario * (1 - c.comissao / 100)) AS valor_repasse
    FROM itens_pedido ip
    JOIN pedidos p     ON p.id = ip.pedido_id
    JOIN produtos pr   ON pr.id = ip.produto_id
    JOIN categorias c  ON c.id = pr.categoria_id
    JOIN vendedores v  ON v.id = pr.vendedor_id
    WHERE p.status = 'confirmado'
    ${filtroVendedor}
    GROUP BY v.nome_loja
    ORDER BY v.nome_loja
    `,
    { vendedorId },
  );
}

// RELATÓRIO 4: top 3 produtos mais vendidos (por quantidade).
export function topProdutosSql() {
  return consultar(`
    SELECT
      pr.nome AS produto,
      SUM(ip.quantidade) AS quantidade_vendida
    FROM itens_pedido ip
    JOIN pedidos p   ON p.id = ip.pedido_id
    JOIN produtos pr ON pr.id = ip.produto_id
    WHERE p.status = 'confirmado'
    GROUP BY pr.nome
    ORDER BY quantidade_vendida DESC
    LIMIT 3
  `);
}