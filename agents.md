# Regras do Projeto MercadoAgilM2

## Arquitetura (Padrão Ouro Descoberto)
- Stack: Node.js, Express, Sequelize, PostgreSQL, Zod. ES Modules.
- Formato de erro: `{ erros: ["Mensagem"] }`.
- O projeto usa **Factory Functions** e **Injeção de Dependência**.
- **Schemas**: Já existem e são exportados diretamente (ex: `export const cupomSchema = z.object(...)`). O `cupomSchema.js` JÁ EXISTE.
- **Services**: Funções fábricas (ex: `criarServicoCupom({ metodosDoRepositorio })`). Valida dados com `schema.safeParse`. Lança erros de domínio com `status` HTTP.
- **Repository**: Funções fábricas (ex: `criarRepositorioCupom({ sequelize, CupomModel })`). Usa transações.
- **Factory**: `src/factories/cupom.factory.js` junta tudo e expõe `configurarRotas(router)`.
- **Express**: `src/factories/cupom.express.js` cria o router e monta no app.

## Banco de Dados (Sequelize)
- O `config/database.cjs` já está configurado.
- Crie o modelo Sequelize em `src/models/CupomModel.js` (NÃO sobrescreva o `CupomDesconto.js`).
- Crie um `src/models/index.js` para inicializar o Sequelize e exportar os modelos.
- Migrations em `migrations` e Seeders em `seeders`.

## Autenticação e Segurança
- Middleware: `src/middlewares/auth.middleware.js`.
- Use `autenticar` e `autorizarPapeis("admin")` nas rotas de Cupom.

## Regras de Negócio (Issue #8 - Cupons)
- Apenas admins.
- Código duplicado retorna 409 Conflict.
- Soft delete (deletedAt: true).
- Seeder de exemplo: "BEMVINDO10".

## Schema do Cupom (src/schemas/cupomSchema.js)
- O schema Zod JÁ EXISTE. Use os mesmos nomes e regras no Modelo Sequelize:
  - codigo (string, único, maiúsculo)
  - tipo (enum: 'percentual', 'fixo', 'frete')
  - valor (decimal/float, não negativo; se percentual, max 100)
  - validade (date, futuro)
  - valorMinimo (float, default 0)
  - cumulativo (boolean, default false)

  ## Arquivos Criados na Etapa 2
- O Repositório está em `src/repositories/cupom.repository.js`.
- Os Serviços (criar, listar, buscar, deletar) estão em `src/services/cupom.service.js`.

## Compatibilidade com DER e contratos (PRs #24 e #26)

- A tabela PostgreSQL oficial de cupons e `coupons`, conforme o DER; `order_coupons.coupon_id` referencia `coupons.id`. Nao crie uma tabela separada `cupons`.
- A API mantem a rota `/cupons`, mas utiliza os campos JSON `code`, `type`, `value`, `expires_at`, `minimum_value`, `cumulative`.
- O schema e o service do modulo podem manter os atributos em portugues. O model usa `field` para mapear esses atributos para as colunas do banco.
- Para exclusao logica, a migration do modulo so adiciona `coupons.deleted_at`; aplicar primeiro as migrations da PR #24.
- O seeder da PR #24 ja inclui `BEMVINDO10`, portanto nao adicionar um segundo seeder de cupons.
