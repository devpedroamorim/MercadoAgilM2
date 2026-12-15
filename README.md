# MercadoÁgil M2

API REST de marketplace construída com Node.js, Express, Sequelize,
PostgreSQL, Zod e JWT. O projeto evolui as regras de negócio do Módulo 1
para uma aplicação com persistência relacional e controle de acesso.

## Documentação da API

- Swagger UI local: `http://localhost:3000/docs`
- Especificação OpenAPI em JSON: `http://localhost:3000/openapi.json`
- Contratos detalhados: [docs/contratos-api.md](docs/contratos-api.md)

Use **Authorize** no Swagger UI e informe somente o token JWT, sem o prefixo
`Bearer`. O token é obtido em `POST /auth/login`.

O Swagger descreve autenticação, produtos, cupons, pedidos e relatórios.
Para testar a confirmação e o cancelamento de pedidos e a atualização de
produtos com `version`, use a versão que inclui a Issue #10.

## Requisitos

- Node.js 18 ou superior.
- PostgreSQL acessível pelo computador.

## Instalação e configuração local

Clone o repositório, instale as dependências e crie seu arquivo local de
ambiente:

```powershell
git clone https://github.com/devpedroamorim/MercadoAgilM2.git
Set-Location MercadoAgilM2
npm ci
Copy-Item .env.example .env
```

Edite `.env` com os valores da sua instalação. Configure:

- `DATABASE_URL`: URL de conexão PostgreSQL.
- `JWT_SECRET`: segredo hexadecimal aleatório de 32 bytes (64 caracteres).
- `NODE_ENV=development` para uso local e carga dos dados de demonstração.
- `SEED_ADMIN_PASSWORD`: senha local da conta de demonstração.

Gere um segredo local com Node.js:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Não reutilize o segredo nem a senha de demonstração em produção. O arquivo
`.env` contém valores locais e não deve ser enviado ao Git.

Crie um banco vazio chamado `mercadoagil_m2` no PostgreSQL e aplique as
migrations:

```powershell
npm run db:migrate:status
npm run db:migrate
npm run db:seed:all
```

O seeder de demonstração só é permitido com `NODE_ENV=development`; ele
cria dados de teste e um administrador cuja senha vem de
`SEED_ADMIN_PASSWORD`. Não execute o seeder de demonstração em produção.

Inicie a API:

```powershell
npm start
```

A aplicação usa `PORT` quando fornecida pelo ambiente e, localmente, inicia
na porta `3000`.

## Testes

Execute a suíte automatizada:

```powershell
npm test
```

### Testes de integração com PostgreSQL

Defina as variáveis no ambiente do terminal que executa `npm test` para
habilitar as respectivas suítes:

- `PEDIDOS_TEST_DATABASE_URL` aponta para um PostgreSQL de testes com uma
  conta que possa criar bancos. A suíte cria um banco isolado, aplica as
  migrations e os seeders e remove o banco ao concluir. Para testar pedidos
  e a atualização de estoque com controle de versão, use
  `node --test tests/pedido.estoque.postgres.test.js tests/produto.versao.postgres.test.js`
  na versão que inclui a Issue #10.
- `TEST_DATABASE_URL` aponta para um banco exclusivo de testes com permissão
  para criar schemas. As suítes de exclusão de produtos e cupons usam schemas
  temporários. Para executar esses cenários, use
  `node --test tests/delete-restrict.express.test.js tests/cupons-delete.postgres.test.js`.

## Rotas disponíveis

Todas as respostas de erro usam o formato `{ "erros": ["mensagem"] }`.
As rotas que exigem autenticação recebem o token no cabeçalho
`Authorization: Bearer <token>`.

| Recurso | Rotas |
| --- | --- |
| Autenticação | `POST /auth/registro`, `POST /auth/login` |
| Produtos | `GET /produtos`, `GET /produtos/:id`, `POST /produtos`, `PUT /produtos/:id`, `DELETE /produtos/:id` |
| Cupons | `POST /cupons`, `GET /cupons`, `DELETE /cupons/:id` |
| Pedidos | `POST /pedidos`, `GET /pedidos`, `GET /pedidos/:id`, `POST /pedidos/:id/cupons`, `POST /pedidos/:id/confirmar`, `POST /pedidos/:id/cancelar` |
| Relatórios | `GET /relatorios/faturamento`, `GET /relatorios/por-categoria`, `GET /relatorios/repasse`, `GET /relatorios/top-produtos` |

O cadastro público aceita clientes e vendedores. Administradores são criados
exclusivamente pelo seeder. As permissões por papel e propriedade estão
descritas na especificação OpenAPI e em [docs/contratos-api.md](docs/contratos-api.md).

## Banco de dados e 3FN

O diagrama entidade-relacionamento está em [docs/der.png](docs/der.png), e as
decisões de modelagem estão em [docs/modelagem-banco.md](docs/modelagem-banco.md).
O esquema separa os dados de autenticação (`users`) dos perfis de clientes e
vendedores, mantém categorias em uma tabela própria e representa a relação
entre pedidos e produtos por `order_items`. A tabela intermediária evita
repetir dados de produtos no pedido; nela também guardamos preço, categoria,
tributos e comissão históricos para preservar os valores da compra. Cupons
aplicados são relacionados por `order_coupons`.

Essa organização reduz duplicação e dependências entre atributos, apoiando a
Terceira Forma Normal. As justificativas e relações estão detalhadas em
[docs/decisoes-banco.md](docs/decisoes-banco.md).

## Créditos e contribuições

O M2 reaproveita e adapta as regras de cálculo, validação e fluxo de pedidos
do sistema MercadoÁgil M1. O diagnóstico do sistema herdado está em
[docs/diagnostico.md](docs/diagnostico.md). Conforme os créditos do
[README original do M1](https://github.com/gabipinheiro-dev/MercadoAgil/blob/main/README.md):

| Colaborador M1 | Contribuição registrada |
| --- | --- |
| Gabrielle | README e regras |
| Daniel | Schemas Zod |
| Allen | Seed e validação |
| Pedro | Modelos básicos e estoque |
| Paulo | Pedido base e cálculos |
| João | Marketplace |
| Sky | Relatórios, menu e index |

Contribuições do M2, conforme a divisão do squad:

- **Azul — base técnica e autenticação:** Pedro Henrique Amorim Araujo de
  Santana, Cleison Pinto Mendes e Pedro Gustavo Silva.
- **Roxo — produtos, cupons e pedidos:** Alexsander Gomes de Oliveira e
  Irlan Norberto Santos Cordeiro.
- **Laranja — relatórios, documentação e publicação:** Marlon Nevas da Mota,
  Poliana Gonçalves Dias e Bruna Stefany dos Santos Brozzi.

As URLs públicas da API e do Swagger serão adicionadas após a publicação
prevista na Issue #14.
