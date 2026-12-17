# MercadoÁgil M2 — Front-end

Interface do marketplace em React, TypeScript, React Router e Tailwind CSS. O Vite serve a aplicação em desenvolvimento. A interface usa a API Express para autenticação, catálogo, pedidos e relatórios. Somente a API acessa o PostgreSQL.

## Executar localmente

Use Node.js 24 e npm. Comece na raiz do repositório. Antes da primeira execução, siga o [guia da API](../README.md) para configurar o PostgreSQL, as migrações e os dados de demonstração. Mantenha `DATABASE_URL` e `JWT_SECRET` no arquivo `.env` da raiz. Nunca coloque esses valores em variáveis `VITE_*`, pois elas ficam disponíveis no navegador.

**Terminal 1 — API**

```sh
npm ci
node --env-file=.env index.js
```

**Terminal 2 — interface**

```sh
cd frontend
npm ci
npm run dev
```

Abra [localhost:5173](http://localhost:5173). Depois da instalação inicial, repita apenas o comando de inicialização de cada serviço. Se a porta 5173 já estiver ocupada, reutilize a instância do projeto ou encerre-a antes de iniciar outra.

### Conexão com a API

Por padrão, o navegador envia requisições para `/api`. Em desenvolvimento, o proxy do Vite remove esse prefixo e encaminha as chamadas para `http://localhost:3000`. Assim, `/api/produtos` chega à API como `/produtos`.

Para usar outra origem, defina `VITE_API_URL` em `frontend/.env.local` e reinicie o Vite. A API precisa permitir a origem da interface quando os domínios ou portas forem diferentes. Em produção, configure a URL antes do build ou encaminhe `/api` no servidor web. O proxy de desenvolvimento não acompanha os arquivos estáticos. Configure também o retorno de `index.html` nas rotas da interface para permitir acesso por link direto.

### Catálogo de demonstração

Para exibir os nomes de lojas e categorias da carga de demonstração, defina `VITE_DEMO_CATALOG=true` em `frontend/.env.local` e reinicie o Vite. Em outras bases, deixe a opção desativada. Os rótulos em `src/utils/catalog.ts` dependem dos IDs da demonstração e não concedem acesso aos produtos.

## Perfis e fluxos

| Perfil | Funcionalidades |
| --- | --- |
| Visitante | Consultar catálogo público e detalhes, criar conta ou entrar. |
| Cliente | Montar carrinho, criar pedido, aplicar ou remover cupons antes da confirmação e acompanhar compras. |
| Vendedor | Consultar o catálogo visual da loja, cadastrar e gerenciar os próprios produtos e consultar repasses. |
| Administrador | Consultar indicadores, pedidos e catálogo geral, além de gerenciar cupons. |

### Catálogo do vendedor

**Meus produtos** oferece a gestão do estoque. **Catálogo** apresenta os produtos da mesma loja em cartões com ilustrações, pesquisa, filtros e ordenação. As duas telas usam a identidade do vendedor autenticado.

| Método e rota | Comportamento |
| --- | --- |
| `GET /produtos/meus` | Retorna a loja e seus produtos. Uma loja sem produtos recebe uma lista vazia. |
| `GET /produtos/meus/:id` | Verifica se o produto pertence ao vendedor antes de retornar os detalhes. |
| `DELETE /pedidos/:id/cupons/:code` | Remove o vínculo do cupom com o pedido aberto do cliente e retorna os valores recalculados. |

A interface do vendedor não recorre ao catálogo geral se a consulta privada falhar. As rotas públicas de vitrine continuam disponíveis para visitantes. A API valida o JWT e a propriedade dos recursos privados.

### Revisão de pedidos

Ao continuar a compra, o cliente cria um pedido aberto. Na revisão, pode remover cada cupom individualmente e aplicar outro. O resumo exibe desconto, frete e total retornados pela API. A remoção preserva o cupom oficial e fica indisponível após confirmação ou cancelamento.

## Organização

| Caminho | Responsabilidade |
| --- | --- |
| `src/App.tsx` | Rotas e acesso por perfil. |
| `src/pages/` e `src/components/` | Telas, navegação, cartões e diálogos. |
| `src/contexts/` | Sessão e carrinho. |
| `src/services/api.ts` | Requisições via Fetch, envio do JWT e tratamento de erros. |
| `src/services/market.ts` e `catalogAccess.ts` | Operações do marketplace e seleção das rotas de catálogo. |
| `src/types/` e `src/utils/` | Tipos, apresentação dos dados e funções compartilhadas. |

## Validação

Na pasta `frontend/`, execute os comandos abaixo. O build gera os arquivos em `dist/`.

```sh
node --test tests/catalogAccess.test.mjs
npm run lint
npm run build
```

Na raiz do repositório, execute o teste HTTP específico ou a suíte completa.

```sh
node --test tests/mercadoagil-local-v23.test.js
npm test
```

O teste HTTP específico usa modelos simulados. Os testes de integração com PostgreSQL exigem bancos exclusivos de teste configurados por `TEST_DATABASE_URL` e `PEDIDOS_TEST_DATABASE_URL`. Confira os testes ignorados no resumo da execução.

### Conferência manual

1. Entre com dois vendedores em sessões separadas. Compare os cartões de **Catálogo** com os registros de **Meus produtos** em cada conta.
2. Abra o detalhe de um produto da outra loja pela interface do vendedor. A consulta privada deve ser recusada.
3. Como cliente, aplique um cupom válido a um pedido aberto, remova-o e recarregue a página. Confira os valores e a persistência da remoção.
4. Confirme o pedido e verifique que a opção de remover cupons não aparece mais.
