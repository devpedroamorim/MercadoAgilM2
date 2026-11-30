-- ============================================
-- RELATÓRIO 1: Faturamento total
-- Pergunta: quanto a loja faturou, quantos pedidos
-- foram feitos e qual o valor médio de cada pedido?
-- Só entram pedidos CONFIRMADOS.
-- ============================================
SELECT
  COALESCE(SUM(total), 0)           AS faturamento,
  COUNT(*)                          AS quantidade_pedidos,
  COALESCE(ROUND(AVG(total), 2), 0) AS ticket_medio
FROM pedidos
WHERE status = 'confirmado';
-- ============================================
-- RELATÓRIO 2: Faturamento por categoria
-- Pergunta: quanto cada categoria vendeu?
-- Conta os itens ANTES dos descontos.
-- ============================================
SELECT
  c.nome AS categoria,
  SUM(ip.quantidade * ip.preco_unitario) AS faturamento
FROM itens_pedido ip
JOIN pedidos p     ON p.id = ip.pedido_id
JOIN produtos pr   ON pr.id = ip.produto_id
JOIN categorias c  ON c.id = pr.categoria_id
WHERE p.status = 'confirmado'
GROUP BY c.nome
ORDER BY faturamento DESC;

-- ============================================
-- RELATÓRIO 3: Repasse por vendedor
-- Pergunta: quanto cada vendedor deve receber?
-- Valor bruto - comissão da categoria de cada item.
-- ============================================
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
GROUP BY v.nome_loja;

-- ============================================
-- RELATÓRIO 4: Top 3 produtos mais vendidos
-- Pergunta: quais 3 produtos venderam mais unidades?
-- ============================================
SELECT
  pr.nome AS produto,
  SUM(ip.quantidade) AS quantidade_vendida
FROM itens_pedido ip
JOIN pedidos p   ON p.id = ip.pedido_id
JOIN produtos pr ON pr.id = ip.produto_id
WHERE p.status = 'confirmado'
GROUP BY pr.nome
ORDER BY quantidade_vendida DESC
LIMIT 3;