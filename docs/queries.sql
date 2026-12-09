-- Faturamento de pedidos confirmados.
SELECT COALESCE(SUM(total), 0) AS revenue,
       COUNT(*) AS order_count,
       COALESCE(ROUND(AVG(total), 2), 0) AS average_ticket
FROM orders
WHERE status = 'confirmado';

-- Faturamento bruto por categoria histórica registrada nos itens.
SELECT c.id AS category_id, c.name AS category_name,
       SUM(i.quantity * i.unit_price) AS revenue
FROM order_items i
JOIN orders o ON o.id = i.order_id
JOIN categories c ON c.id = i.category_id
WHERE o.status = 'confirmado'
GROUP BY c.id, c.name
ORDER BY revenue DESC, c.id;

-- Repasse baseado no preço e na comissão registrados nos itens.
SELECT s.id AS seller_id, s.store_name,
       SUM(i.quantity * i.unit_price) AS gross_value,
       SUM(i.commission_amount) AS commission,
       SUM(i.quantity * i.unit_price - i.commission_amount) AS net_value
FROM order_items i
JOIN orders o ON o.id = i.order_id
JOIN products p ON p.id = i.product_id
JOIN sellers s ON s.id = p.seller_id
WHERE o.status = 'confirmado'
-- Na API, vendedores recebem o filtro AND s.user_id = :usuarioId.
GROUP BY s.id, s.store_name
ORDER BY s.id;

-- Três produtos com maior quantidade vendida em pedidos confirmados.
SELECT p.id AS product_id, p.name, SUM(i.quantity) AS quantity_sold
FROM order_items i
JOIN orders o ON o.id = i.order_id
JOIN products p ON p.id = i.product_id
WHERE o.status = 'confirmado'
GROUP BY p.id, p.name
ORDER BY quantity_sold DESC, p.id
LIMIT 3;
