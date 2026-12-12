# Diagnóstico do M1 — MercadoÁgil

## Estrutura, pontos fortes e limitações

O M1 executa em Node.js com um menu de terminal. O serviço `Marketplace` coordena cadastros, estoque, pedidos e cupons. Os modelos concentram as regras de negócio, os esquemas Zod validam os cadastros e o serviço de relatórios consolida os pedidos confirmados.

A separação das regras da interface permite testar o fluxo sem usar o menu. A confirmação verifica o estoque de todos os itens antes da baixa. Os cadastros, pedidos e saldos ficam em memória e são perdidos ao reiniciar. O acesso é local, sem autenticação, e o relatório agrega os dados em JavaScript.

## Resultado do teste

O cenário de referência confirmou um pedido com um Mouse da TechBahia e um Livro de JavaScript da Livraria Sol. Sobre o subtotal de R$ 200,00, foram aplicados R$ 35,00 em descontos (R$ 20,00 com `BEMVINDO10` e R$ 15,00 com `PDA15`) e R$ 28,00 de frete. O total foi **R$ 193,00**, com repasses de **R$ 110,40 à TechBahia** e **R$ 68,00 à Livraria Sol**. O teste também verificou a baixa do Mouse e o faturamento do pedido confirmado. Um segundo teste confirmou que, quando falta um item, nenhum saldo é alterado. Os dois testes passaram com `npm test`.

## Reaproveitamento no M2

- **Manter as regras de cálculo e validação.** Reutilizar as regras de cupons, frete, tributos, comissões e repasses, além dos esquemas de cadastro. O cenário de referência servirá como teste de regressão para preservar os resultados na API.
- **Adaptar os fluxos do terminal para uma API autenticada.** Manter os fluxos do serviço e expô-los por rotas com controle de acesso por perfil para atender clientes e vendedores.
- **Persistir os dados com Sequelize e calcular os relatórios em SQL.** Gravar pedidos e estoque no banco para preservar o histórico e usar uma transação na confirmação para manter a baixa integral mesmo sob concorrência. Preservar os indicadores consolidados e usar os repasses do teste para conferir a agregação SQL.
