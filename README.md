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
Também documenta a confirmação e o cancelamento de pedidos e a atualização
de produtos com `version`.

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

O seeder é exclusivo de ambientes locais e de demonstração. Ele exige
`NODE_ENV=development`, cria dados de teste e configura a senha do
administrador a partir de `SEED_ADMIN_PASSWORD`.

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

As variáveis abaixo habilitam as respectivas suítes ao executar `npm test`.

- `PEDIDOS_TEST_DATABASE_URL` aponta para um PostgreSQL de testes com uma
  conta que possa criar bancos. A suíte cria um banco isolado, aplica as
  migrations e os seeders e remove o banco ao concluir. Os testes cobrem
  criação de pedido, aplicação de cupons, confirmação, cancelamento e
  atualização de estoque com controle de versão. Para rodar esses cenários,
  use `node --test tests/pedido.estoque.postgres.test.js tests/produto.versao.postgres.test.js`.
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

## Deploy no Render

A URL base da API é `https://mercadoagilm2.onrender.com`. A consulta pública
do catálogo verifica se a API consegue acessar o PostgreSQL. [GET /produtos](https://mercadoagilm2.onrender.com/produtos)

Use a interface publicada para consultar os contratos e testar as rotas com
o token retornado pelo login. [Swagger no Render](https://mercadoagilm2.onrender.com/docs/)

### Configuração do serviço

Crie um PostgreSQL gerenciado e um Web Service Node na mesma região. Conecte
o Web Service ao repositório do squad e selecione a branch `main`.

| Campo no Render | Configuração |
| --- | --- |
| Build Command | `npm ci --include=dev` |
| Start Command | `npm run db:migrate && npm start` |
| `DATABASE_URL` | URL interna do PostgreSQL do Render |
| `JWT_SECRET` | Chave própria do ambiente, com 32 bytes aleatórios em hexadecimal |
| `NODE_ENV` | `production` |

O build inclui o `sequelize-cli` para que o comando de início aplique as
migrations antes de subir a API. Cadastre os valores secretos nas variáveis
de ambiente do Render.

### Carga inicial exclusiva da demonstração

Use esta carga somente em um banco vazio dedicado à demonstração. No Render,
essa instrução se aplica ao serviço de demonstração do MercadoÁgil. Para um
serviço com dados reais, o Start Command é `npm run db:migrate && npm start`.

Defina `SEED_ADMIN_PASSWORD` com uma senha própria para as contas de teste.
No serviço de demonstração, use temporariamente este Start Command:

```bash
npm run db:migrate && NODE_ENV=development npm run db:seed:all && npm start
```

Depois de conferir os dados em `/produtos`, restaure
`npm run db:migrate && npm start`. O prefixo `NODE_ENV=development` vale
somente para a execução do seed. Mantenha `NODE_ENV=production` na
configuração normal da API no Render.

O serviço usa a URL pública do repositório como fonte. Após novos merges na
`main`, atualize a API pelo painel em **Manual Deploy → Deploy latest commit**.
