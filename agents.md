# Regras do Projeto MercadoAgilM2

## Arquitetura (Padrão Ouro Descoberto)
- Stack: Node.js, Express, Sequelize, PostgreSQL, Zod. ES Modules.
- Formato de erro: `{ erros: ["Mensagem"] }`.
- O projeto usa **Factory Functions** e **Injeção de Dependência**.
- **Schemas**: Já existem e são exportados diretamente.
- **Services**: Funções fábricas (ex: `criarServicoCupom({ metodosDoRepositorio })`). Valida dados com `schema.safeParse`. Lança erros de domínio com `status` HTTP.
- **Repository**: Funções fábricas (ex: `criarRepositorioCupom({ sequelize, Coupon, OrderCoupon })`). Usa transações.
- **Factory**: `src/factories/cupom.factory.js` junta tudo e expõe `configurarRotas(router)`.
- **Express**: `src/factories/cupom.express.js` cria o router e monta no app.

## Cupons (Issue #8)
- A API administra cupons em `POST /cupons`, `GET /cupons` e `DELETE /cupons/:id`, com acesso de administrador e os campos do contrato oficial.
- Use os models `Coupon` e `OrderCoupon` da mesma instância Sequelize. A exclusão física adquire um lock no cupom e verifica `order_coupons` na mesma transação. Qualquer vínculo implica HTTP 409.
- A carga de demonstração usa o seeder oficial em desenvolvimento. Mantenha o schema da CLI do M1 em `src/schemas/cupomLegadoSchema.js`.

## Regras de Negócio (Issue #10 - Pedidos)
- A aplicação de descontos segue a ordem: percentual, fixo, frete. Teto de 30% sobre itens.
- Cálculo de frete regional e tributos/comissão deve reaproveitar a lógica do M1 (Marketplace.js).
- A confirmação do pedido deve dar baixa no estoque de forma ATÔMICA (tudo ou nada) usando `sequelize.transaction`.
- Se o estoque for insuficiente, retornar 409 com a lista de TODOS os itens em falta e o estoque deve permanecer intacto.
- O cancelamento deve devolver o estoque EXATAMENTE UMA VEZ (idempotência).
- O pedido de aceite totaliza R$ 193,00 (frete R$ 28,00, tributos R$ 14,40). Use isso como teste.

## Regras de Negócio (Issue #10 - Pedidos)
- A classe `src/models/Pedido.js` já existe e contém TODA a lógica de cálculo (frete, tributos, comissão, teto de 30% e aplicação de cupons). NÃO recrie essas fórmulas. Use os métodos `calcular()`, `confirmar()` e `cancelar()` dessa classe.
- O objeto `estoque` passado para `confirmar()` e `cancelar()` precisa ser adaptado para usar o Sequelize e transações (tudo ou nada).
- A confirmação do pedido deve dar baixa no estoque de forma ATÔMICA. Se faltar estoque, retornar 409 com todos os itens em falta e o estoque não deve ser alterado.
- O cancelamento deve devolver o estoque EXATAMENTE UMA VEZ (idempotência).
- O teste de aceite (R$ 193,00 total, frete R$ 28,00 e tributos R$ 14,40) deve passar.

## Decisões de Arquitetura (Issue #10)
- O estoque persistido fica em products.stock, conforme a modelagem oficial.
- Pedidos, itens e vínculos usam orders, order_items e order_coupons.
- Usaremos transações do Sequelize para garantir o "tudo ou nada".
- O teste de aceite (R$ 193,00) será criado na pasta tests/.
