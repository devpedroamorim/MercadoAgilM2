# Dados de Pedidos para o Grupo Laranja

Guia da [Issue #11](https://github.com/devpedroamorim/MercadoAgilM2/issues/11) para a
[PR #30](https://github.com/devpedroamorim/MercadoAgilM2/pull/30).
Consulte o [contrato dos relatórios](contratos-api.md#relatórios) e o [DER](der.dbml).

Em todos os relatórios filtre **`orders.status = 'confirmado'`**. Para relatórios por item,
ligue `order_items.order_id` a `orders.id`. Um pedido cancelado conserva os valores financeiros.

| Relatório | Fonte e regra |
| --- | --- |
| Faturamento | Use uma linha por pedido em `orders`. Some `total`, conte pedidos e calcule a média de `total`. Sem confirmados, devolva três zeros. Juntar itens antes de somar duplica pedidos com vários itens. |
| Categoria | Agrupe por `order_items.category_id`, ligado a `categories.id`. Some `unit_price × quantity` antes dos descontos. Use a categoria histórica do item. |
| Repasse | Ligue `order_items.product_id → products.id → products.seller_id → sellers.id`. Agrupe por vendedor e some `unit_price × quantity − commission_amount`. A comissão já cobre a linha inteira. Não desconte cupons, frete ou tributos. O vendedor autenticado só acessa seu repasse via `sellers.user_id`. |
| Top 3 | Agrupe por `order_items.product_id`, some `quantity`, ordene pela quantidade decrescente e limite a três produtos. Obtenha o nome em `products`. |

O vendedor vem de `products.seller_id`. O contrato atual impede trocar o proprietário pelo PUT.
Preço, categoria, tributo e comissão são históricos em `order_items`. Não recalcule pelas taxas atuais.

## Conferência do pedido de referência

1. Com a carga oficial e cliente da BA, crie via `POST /pedidos` um Mouse e um Livro de JavaScript.
   Aplique BEMVINDO10 e PDA15 em `POST /pedidos/:id/cupons` e confirme em `POST /pedidos/:id/confirmar`.
2. Confira em `orders` subtotal de R$ 200,00, desconto de R$ 35,00, frete de R$ 28,00 e total de R$ 193,00.
   A soma de `order_items.tax_amount` é R$ 14,40 e não se adiciona ao total.
3. Confira os repasses **derivados** de `quantity × unit_price − commission_amount`.
   TechBahia recebe 1 × R$ 120,00 − R$ 9,60 = R$ 110,40.
   Livraria Sol recebe 1 × R$ 80,00 − R$ 12,00 = R$ 68,00.
4. Como vendedor, leia o Mouse após a confirmação e altere somente o preço para R$ 149,90 via PUT,
   mantendo o saldo recém-consultado. Compare `products.price` com `order_items.unit_price`. O item continua
   em R$ 120,00, o repasse em R$ 110,40 e o total em R$ 193,00.
5. Use `POST /pedidos/:id/cancelar`. Confira `orders.status = 'cancelado'` e a ausência do ID
   na seleção de confirmados. Se era o único confirmado, a quantidade, a soma e a média voltam a zero.

Evidências da Rodada 5 na revisão `3a52d83` com testes locais, PostgreSQL 16.16:
as verificações HTTP e SQL acima preservaram o histórico e a contagem de confirmados foi 0 → 1 → 0.
O teste [de integração de pedidos](../tests/pedido.estoque.postgres.test.js) cobre o fluxo de aceite.
O [teste do Marketplace](../tests/pedido.test.js) confere os repasses no legado.
Execute `npm test` com [PEDIDOS_TEST_DATABASE_URL](../README.md) para incluir o PostgreSQL.
As rotas, permissões e consultas dos quatro relatórios são da equipe da #11.
