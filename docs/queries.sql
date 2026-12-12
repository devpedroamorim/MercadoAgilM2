-- =====================================================================
-- MercadoÁgil M2 — Relatórios SQL (Issue #11)
-- Mesmas consultas usadas em src/services/relatorios.js.
--
-- Regras valem para os quatro relatórios:
--   * Só entram pedidos com orders.status = 'confirmado'.
--   * Preço, categoria e comissão vêm de order_items (valores históricos
--     gravados na criação do pedido). Mudar o preço ou a taxa da categoria
--     depois NÃO altera relatórios de pedidos antigos.
--   * Cupons e frete não entram em categoria nem em repasse (é valor bruto
--     dos itens). Só o faturamento usa orders.total (já com desconto e frete).
--
-- Tabelas: orders, order_items, products, categories, sellers.
-- =====================================================================


-- ---------------------------------------------------------------------
-- RELATÓRIO 1 — Faturamento
-- GET /relatorios/faturamento  (somente admin)
-- Pergunta: quanto a loja faturou, quantos pedidos foram confirmados e
-- qual é o valor médio de cada pedido (ticket médio)?
-- Sem pedidos confirmados, o COALESCE faz tudo voltar 0 (COUNT já é 0).
-- ---------------------------------------------------------------------
SELECT
  COALESCE(SUM(o.total), 0)           AS revenue,
  COUNT(*)                            AS order_count,
  COALESCE(ROUND(AVG(o.total), 2), 0) AS average_ticket
FROM orders o
WHERE o.status = 'confirmado';


-- ---------------------------------------------------------------------
-- RELATÓRIO 2 — Vendas por categoria
-- GET /relatorios/por-categoria  (somente admin)
-- Pergunta: quanto cada categoria vendeu, antes dos descontos?
-- Usa a categoria registrada no item (order_items.category_id), não a
-- categoria atual do produto.
-- ---------------------------------------------------------------------
SELECT
  c.id   AS category_id,
  c.name AS category_name,
  SUM(oi.quantity * oi.unit_price) AS revenue
FROM order_items oi
JOIN orders o     ON o.id = oi.order_id
JOIN categories c ON c.id = oi.category_id
WHERE o.status = 'confirmado'
GROUP BY c.id, c.name
ORDER BY revenue DESC, c.id;


-- ---------------------------------------------------------------------
-- RELATÓRIO 3 — Repasse por vendedor
-- GET /relatorios/repasse  (admin: todos | vendedor: só o próprio)
-- Pergunta: quanto cada vendedor vendeu, quanto de comissão a loja retém
-- e quanto deve ser repassado?
--   gross_value = soma de quantidade x preço unitário dos itens
--   commission  = soma de order_items.commission_amount (histórico)
--   net_value   = gross_value - commission
-- O dono do item é o vendedor do produto (products.seller_id).
-- Exemplo do enunciado: TechBahia 120,00 - 9,60 = 110,40
--                       Livraria Sol 80,00 - 12,00 = 68,00
-- ---------------------------------------------------------------------
SELECT
  s.id         AS seller_id,
  s.store_name AS store_name,
  SUM(oi.quantity * oi.unit_price)                        AS gross_value,
  SUM(oi.commission_amount)                               AS commission,
  SUM(oi.quantity * oi.unit_price) - SUM(oi.commission_amount) AS net_value
FROM order_items oi
JOIN orders o   ON o.id = oi.order_id
JOIN products p ON p.id = oi.product_id
JOIN sellers s  ON s.id = p.seller_id
WHERE o.status = 'confirmado'
GROUP BY s.id, s.store_name
ORDER BY s.id;

-- Versão do vendedor logado: a API descobre o sellers.id dele a partir do
-- users.id que vem no token (sellers.user_id = users.id) e acrescenta:
--   AND s.id = :sellerId
-- logo antes do GROUP BY. O vendedor nunca informa o id na URL.


-- ---------------------------------------------------------------------
-- RELATÓRIO 4 — Top 3 produtos mais vendidos
-- GET /relatorios/top-produtos  (somente admin)
-- Pergunta: quais 3 produtos venderam mais unidades?
-- Em empate de quantidade, vence o produto de menor id (resultado estável).
-- Com menos de 3 produtos vendidos, retorna só os que existem.
-- ---------------------------------------------------------------------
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
LIMIT 3;