
# Configuração local do banco de dados

O projeto usa PostgreSQL. A variável `DATABASE_URL` informa à aplicação
e ao Sequelize CLI como encontrar o banco: usuário, senha (se necessária),
endereço, porta e nome do banco.

## Preparar o ambiente local

1. Inicie o PostgreSQL e crie um banco vazio chamado `mercadoagil_m2`.
   Em uma instalação local, por exemplo:

   ```bash
   createdb -h 127.0.0.1 -U postgres mercadoagil_m2
   ```

2. Na pasta principal do projeto, copie o arquivo de exemplo:

   ```bash
   cp .env.example .env
   ```

3. Se seu PostgreSQL usa outro usuário, senha, endereço, porta ou nome de
   banco, atualize `DATABASE_URL` no arquivo `.env`. O formato é:

   ```text
   postgres://usuario:senha@host:porta/nome_do_banco
   ```

   O exemplo do repositório usa `postgres` em `127.0.0.1`, porta `5432` e
   banco `mercadoagil_m2`. Ele não inclui senha porque a configuração local
   usada no desenvolvimento pode aceitar conexão sem senha.

4. Instale as dependências do projeto:

   ```bash
   npm install
   ```

O arquivo `.env.example` contém apenas valores de exemplo. Ele também define
`SEED_ADMIN_PASSWORD`, a senha local da conta de demonstração. O seeder grava
somente o hash dessa senha no banco. O valor padrão é `Admin123!`; você pode
substituí-lo no seu `.env`.

O seeder de demonstração só roda com `NODE_ENV=development`. Não use essa
configuração nem a senha de demonstração em produção.

O arquivo `.env`
guarda a configuração da máquina local e está ignorado pelo Git; não o envie
ao repositório. Em produção, configure `DATABASE_URL` no ambiente da aplicação.

## Comandos do banco

Confira se o Sequelize CLI consegue ler a configuração e consultar o banco:

```bash
npm run db:migrate:status
```

Para aplicar as migrations e carregar os dados de demonstração, use:

```bash
npm run db:migrate
npm run db:seed:all
```

## Testes de integração com PostgreSQL

Para incluir os testes de persistência e concorrência em `npm test`, defina
`PEDIDOS_TEST_DATABASE_URL` com a URL de um PostgreSQL de desenvolvimento
e uma conta com permissão para criar bancos. O teste cria um banco isolado
com as migrations e o seeder oficiais e o remove ao concluir.

Para rodar só os cenários da Issue #10, use
`node --test tests/pedido.estoque.postgres.test.js`. A suíte prepara pedidos
diretamente no banco para testar confirmação e cancelamento. Também cobre
um fluxo completo com criação pelo cliente, aplicação de cupons,
confirmação e cancelamento.
