# Edição de Produto e estoque da PR #30

**Atualização da Rodada 6 · implementação local autorizada por Irlan, com delegação de Produtos.**
O [contrato de edição](contratos-api.md#put-produtosid) exige a versão original no PUT.
A autorização cobre a implementação local. A publicação e o merge seguem pendentes.
O registro histórico ao final descreve a investigação anterior à autorização.

## Validação da correção

O PUT compara ID e versão na mesma gravação e devolve a nova versão em caso
de sucesso. Confirmação e cancelamento atualizam saldo e versão na transação
do pedido. A migration inicializa as linhas existentes e os novos produtos em 1.

| Referência | SHA |
| --- | --- |
| Branch local e HEAD publicado da PR #30 | `5331c9a77db4baae7ff438f38b01874b6141c39f` |
| main remota | `88ffd9e60f07ce69c78e40ef9937482c7598c423` |
| Integração publicada usada na cópia descartável | `c363eb23e3a147c4e67ab14bb1ab58f0bf1f1010` |
| Patch local dos 11 arquivos rastreados | `cc63e6fb843e03e8de11bf1c27c6c4ad86c514dc` |
| Objeto Git da migration | `9a407533806d186208b3a66d3b6fb85acdc786e5` |
| Objeto Git do teste HTTP de versão | `07043a3d0090b51d6858f3561cf7f603a1f83e50` |
| Objeto Git do roteiro avulso | `048cc80ac7291856e873a3413c769100a225dedf` |

Os 14 arquivos foram conferidos por `git hash-object` nas duas cópias antes
do registro final da evidência no guia da #11. O
`git diff --check` passou. Em Node 24.20.0 e PostgreSQL 16.16, com
`PEDIDOS_TEST_DATABASE_URL` em loopback, `npm test -- --test-concurrency=1`
resultou em 199 aprovados no workspace e 203 na integração, ambos com zero
falhas e zero ignorados. As disputas concorrentes dos testes usam conexões
distintas. O comando executa um arquivo por vez para evitar a disputa de
recursos durante as migrations. Os resultados são de execução local.
O roteiro `node scripts/validar-pr30.mjs` passou nos três cenários
da integração, inclusive os quatro relatórios da #11. O pedido manteve
R$ 193,00 de total, R$ 28,00 de frete, R$ 14,40 de tributos e repasses de
R$ 110,40 e R$ 68,00. O histórico de preço foi preservado e o cancelado
saiu dos relatórios. A suíte também confirmou R$ 100,04 de desconto no CLI
legado. O GitHub retornou zero status individuais e zero execuções de
Actions nas consultas de PR e push para a revisão publicada.

Na integração publicada, o teste B original retornou 200 no PUT e produziu
5 → 4 → 5 → 6 → 6. Com a correção local, o PUT retornou 409 e a sequência
foi 5 → 4 → 4 → 5 → 5, com versões 1 → 2 → 2 → 3 → 3. A suíte cobre
recuperação com novo GET, dois PUTs concorrentes, retorno ao saldo original,
rollback, falta de vários itens, versão inválida e o P2. A reversão seguida
da reaplicação da migration preservou oito produtos preexistentes e os
inicializou em versão 1. POST e GET também confirmaram versão 1 no cadastro.

## Transição dos consumidores

Os testes HTTP, o roteiro `scripts/validar-pr30.mjs` e o guia da #11 usam
a versão da leitura que abriu a edição. Clientes externos e coleções de
testes precisam confirmar a migração. A #32 de Swagger está separada
e precisa refletir a versão obrigatória e as respostas 400 e 409.
Aplique a migration antes da API, coordene a troca de todos os escritores
e clientes e suspenda edições durante a troca se houver instâncias com o
contrato antigo. Em uma reversão, mantenha a coluna enquanto houver código
que a consulte e diferencie edição recusada por versão de falta de estoque.

## Resposta atual ao revisor

> Reproduzi o P1 na integração da PR com a main. O PUT antigo retornava 200
> e o estoque terminava em 6. Com a versão original exigida no PUT, a mesma
> edição recebe 409 sem alterar o produto. O saldo fica em 4 após a recusa
> e volta a 5 uma única vez no cancelamento. A cópia integrada `c363eb2`
> com o diff local passou em 203 testes com PostgreSQL, zero falhas e zero
> ignorados. O roteiro da #11 também passou. A mudança aguarda publicação
> e a confirmação da transição dos clientes externos e do Swagger da #32.

## Registro histórico de 14/12/2026

Alexsandre (Produtos, #7) é o contato para validar o contrato e os consumidores.
Irlan (Pedidos, #10) acompanha a integração, os testes e a resposta à
[revisão da PR #30](https://github.com/devpedroamorim/MercadoAgilM2/pull/30#pullrequestreview-6313134361).
Naquele momento, a decisão ainda estava pendente e o PUT aceitava edições sem versão.

## Mensagem para Produtos

> Alexsandre, reproduzimos o problema quando uma venda acontece enquanto o vendedor edita o produto.
> Ele abriu com 5, a venda deixou 4 e o formulário antigo gravou 5 de novo. Ao cancelar, ficou 6.
> Podemos devolver `version` no GET e exigir no PUT a versão que veio quando a edição começou?
> Se o produto mudou, a API devolveria 409 sem gravar nenhum campo. Sem versão ou com versão
> inválida, devolveria 400. O vendedor poderia guardar o rascunho, consultar o saldo atual e
> confirmar de novo só o que quer mudar. Quais clientes ou coleções de teste precisamos
> atualizar junto com vocês para fazer essa mudança?

## Contrato proposto para aceite de PO e QA

| Operação | Resultado proposto |
| --- | --- |
| GET /produtos/:id | Manter os campos atuais e incluir `version`, inteiro positivo. Cada produto começa em 1. |
| PUT do proprietário | Enviar `name`, `price`, `category_id`, `stock` e a `version` da leitura original. Em sucesso, 200 com o produto e a nova versão. O POST continua sem exigir versão. |
| PUT antigo | 409 e `{"erros":["Produto alterado desde a consulta. Recarregue e revise os dados antes de salvar."]}`. Preservar a linha inteira, inclusive versão, categoria, preço, nome e saldo. |
| PUT sem versão ou com valor inválido | 400 e `{"erros":["Informe a versão válida do produto obtida na consulta."]}`. Nenhuma gravação, inclusive quando há `stock`. |
| Acesso e existência | Manter 401 sem autenticação, 403 sem permissão e 404 para produto ou categoria inexistente. |
| Confirmação com falta de estoque | Manter o 409 de Pedidos com todos os itens em falta. Exemplo observado em cenário independente, `{"erros":["Estoque insuficiente: Mouse (pedido 5, disponível 4)"]}`. O comprador revisa as quantidades. |

No conflito de **edição**, o cliente deve mostrar o texto do erro e preservar o rascunho.
Oferecer nova consulta, mostrar o saldo 4 e reaplicar só os campos revisados pelo vendedor.
Se ele quiser repor três unidades, deve confirmar 7 sobre a leitura de 4 com a versão nova.
Não trocar a versão silenciosamente nem reenviar o saldo antigo. Não foi encontrado formulário
de vendedor na árvore auditada. O aceite aqui cobre a API.

## Impacto e ordem de implantação, após aprovação

- O [schema estrito](../src/schemas/produtoSchema.js#L25) é compartilhado por
  [POST e PUT](../src/routes/produto.routes.js#L11) e pelo [serviço](../src/services/produto.service.js#L48).
  Na API atual, enviar `version: 1` retornou 400 por campo desconhecido, sem alteração.
  O mesmo corpo sem versão retornou 200. Migrar o cliente antes do servidor também quebra a edição.
- Atualizar em conjunto o contrato, o [Swagger da #32](https://github.com/devpedroamorim/MercadoAgilM2/blob/1232b637f5e664a6bd565bc52834f1f986cc1df9/src/swagger/openapi.js#L206),
  o [PUT de reposição](../tests/pedido.estoque.postgres.test.js#L235), as chamadas e expectativas
  do [serviço de Produtos](../tests/produto.service.test.js#L93), o passo de edição do
  [guia #11](dados-issue-11.md) e o roteiro local `scripts/validar-pr30.mjs` (linha 36).
  Esses consumidores usam o formato antigo. Clientes externos ainda precisam ser identificados.
- Adicionar `products.version` com valor inicial 1 para registros existentes e novos.
  Separar a validação do PUT. O [repositório de Produtos](../src/repositories/produto.repository.js#L68)
  hoje grava por ID. Condicionar o UPDATE ao ID e à versão original, incrementando a versão no
  próprio UPDATE. Distinguir produto ausente de edição obsoleta se nenhuma linha for gravada.
  No [estoque](../src/repositories/estoque.repository.js#L46), avançar a versão na mesma
  transação da baixa ou devolução. Um cancelamento repetido não avança a versão.
- Coordenar a troca dos escritores e clientes, suspendendo edições durante a transição se necessário.
  Uma instância antiga ainda pode sobrescrever o saldo. Não aceitar PUT sem versão como alternativa.
  Em reversão, conservar a coluna, suspender edições inseguras e conferir os saldos afetados.
  Reverter o aplicativo não corrige dados já gravados.

## Evidência local da rodada

| Referência | Revisão |
| --- | --- |
| main remota | `88ffd9e60f07ce69c78e40ef9937482c7598c423` |
| feat/pedidos e PR #30 | `20d17f5cea4dad792b14323aae587824a599b974` |
| Integração do GitHub, primeiro e segundo pais acima | `fe5da8b80e9224ba00441a55ef57a6e12256a7c9` |
| Diff contra a main | 15 arquivos, +768/−16, `git patch-id --stable` igual a `a78fb204eba33aa59685ca06a729fa8440b50029` |
| Único acréscimo à cópia testada | [Teste B local](../tests/produto.versao.postgres.test.js#L14), objeto Git `99940298f0736c67fbcae60918d8e1caa0069801` |

Os metadados da PR ainda indicavam `92cbe9d` como base. O primeiro pai da integração
coincidiu com a referência remota atual `88ffd9e`. A PR está aberta, fora de rascunho,
e o GitHub indica integração possível com a main. O P1 continua aberto. A #32 segue
separada. Ao resolver o conflito de README apontado pelo revisor, preservar a seção
de `PEDIDOS_TEST_DATABASE_URL`. O `git diff --check` passou na integração e no workspace.

Node 24.20.0, npm 11.19.0 e PostgreSQL 16.16. O [helper](../tests/helpers/ambiente-postgres.js)
criou bancos descartáveis e executou migrations e seed oficiais com Express em loopback.
No HEAD da PR e na integração foram encontrados zero check-runs, status individuais ou execuções
de Actions consultadas. Os números abaixo são locais. [Checks da PR](https://github.com/devpedroamorim/MercadoAgilM2/pull/30/checks).

| Execução | Aprovados | Falhas | Ignorados |
| --- | ---: | ---: | ---: |
| `npm test` na integração publicada | 191 | 0 | 0 |
| `node scripts/validar-pr30.mjs` com o roteiro local apontado à integração | 2 | 1 (B) | 0 |
| `npm test` na mesma árvore com o teste B local | 191 | 1 (B) | 0 |

| Cenário | Observado no PostgreSQL e na API | Pendente para aceite |
| --- | --- | --- |
| B | GET com 5 e sem versão. Confirmação 200, PUT antigo 200, cancelamento 200 e repetição 409. Saldos **5 → 4 → 5 → 6 → 6**. PUT gravou também Mouse editado, R$ 149,90 e categoria 2. Pedido confirmado após PUT e cancelado ao final. | PUT 409, **5 → 4 → 4 → 5 → 5**, versões 1 → 2 → 2 → 3 → 3. A falha na [primeira comparação do fluxo](../tests/produto.versao.postgres.test.js#L73) impediu as asserções posteriores. |
| Recuperação | Nova leitura seguida de edição deliberada preservou 4. [Reposições de 1 e 3](../tests/pedido.estoque.postgres.test.js#L225) passaram isoladamente. | Recuperar após um conflito real, revisar e salvar com nova versão. |
| Dois PUTs da mesma leitura | Sob bloqueio de linha, os dois UPDATEs ficaram em espera. Ao liberar, ambos receberam 200 para preços 141 e 142. Ficou R$ 142,00 e saldo 5. | Um 200 e um 409. Preservar a edição vencedora e incrementar uma única vez. |
| Saldo voltou ao inicial | Confirmar e cancelar devolveram 200 e o saldo fez 5 → 4 → 5. PUT da leitura anterior recebeu 200 e gravou R$ 128,00. Pedido cancelado. | A versão anterior deve continuar obsoleta e o PUT deve receber 409. |
| Falha transacional e falta de itens | [Testes de Pedidos](../tests/pedido.estoque.postgres.test.js#L310) passaram. Falha 500 ao confirmar manteve pedido aberto e saldos 2 e 2. Falha 500 ao cancelar manteve confirmado e 1 e 1. Em falta, 409 listou Mouse e Livro e preservou 1, 0 e 2. | Conferir também a versão após rollback e recusa. |
| Sem versão | PUT aceito, inclusive no teste B. Não há versão na leitura ou no modelo. | Verificar 400, mensagem e ausência de alterações para versão ausente ou inválida. |

O [CLI](../tests/pedido.test.js#L15) preservou R$ 100,04 sobre R$ 1.000,00 a 10,004%.
A [API](../tests/pedido.estoque.postgres.test.js#L102) preservou R$ 4,02 sobre R$ 80,30 a 5%.
O roteiro do [guia #11](dados-issue-11.md) passou nos quatro relatórios com R$ 193,00,
frete de R$ 28,00, tributos de R$ 14,40 e repasses de R$ 110,40 e R$ 68,00. O preço
histórico ficou em R$ 120,00 após edição para R$ 149,90. O cancelado saiu dos relatórios.

## Como repetir

Em uma cópia isolada, confira os dois pais antes de testar. Use `PEDIDOS_TEST_DATABASE_URL`
somente no processo, apontando para um PostgreSQL local com permissão de criar bancos.
O [README](../README.md#testes-de-integração-com-postgresql) detalha os pré-requisitos.
No PowerShell, defina `$origem` com o caminho absoluto do workspace que contém o teste
e o roteiro locais. Entre em um diretório novo e vazio.

```powershell
git clone --no-checkout --single-branch --branch main https://github.com/devpedroamorim/MercadoAgilM2.git .
git fetch origin refs/pull/30/merge:refs/remotes/origin/pr30-merge
git ls-remote origin refs/heads/main refs/pull/30/head refs/pull/30/merge
git show -s --format='%H %P' origin/pr30-merge
git switch --detach origin/pr30-merge
git diff --check HEAD^1 HEAD
git diff HEAD^1 HEAD | git patch-id --stable
npm ci --ignore-scripts --no-audit --no-fund --prefer-offline
if (-not $env:PEDIDOS_TEST_DATABASE_URL) { throw 'Configure o PostgreSQL de teste' }
npm test
node (Join-Path $origem 'scripts/validar-pr30.mjs')
Copy-Item -LiteralPath (Join-Path $origem 'tests/produto.versao.postgres.test.js') -Destination tests/
git hash-object tests/produto.versao.postgres.test.js
npm test
git diff --check
```

O roteiro adicional e a última suíte terminam com código 1 nesta revisão. Se os pais
mudarem, registre os novos SHAs em separado. As duas sondagens de concorrência e retorno
ao saldo inicial foram avulsas. Para repeti-las, leia o Mouse antes de confirmar e cancelar,
reutilize o corpo original com preço 128 e consulte o produto e o pedido. Depois leia de novo,
retenha o produto com `SELECT ... FOR UPDATE` em uma transação separada, dispare dois PUTs
do proprietário com a mesma leitura e preços 141 e 142. Aguarde dois UPDATEs de `products`
do banco descartável em `pg_stat_activity` com `wait_event_type = 'Lock'` antes de liberar
a transação. Confira os dois HTTPs e a linha final. A ordem dos preços pode variar.

## Resposta ao revisor, ainda sem publicação

> Obrigado pela reprodução. Confirmei o P1 em PostgreSQL na integração `fe5da8b`
> da main `88ffd9e` com a PR `20d17f5`. A suíte original passou com 191 testes.
> Incluí localmente o cenário HTTP com a leitura anterior à compra. Foram 191 aprovados,
> uma falha e zero ignorados. O PUT retornou 200 e o saldo fez 5 → 4 → 5 → 6 → 6.
> O segundo cancelamento retornou 409 e manteve o saldo. A proposta para Produtos
> é exigir a versão original no PUT e rejeitar a edição obsoleta com 409, preservando
> 5 → 4 → 4 → 5 → 5. Aguardamos a decisão do time para implementar e validar esse
> resultado, incluindo concorrência e recuperação. O P1 continua aberto. Na integração
> com a #32 vamos preservar as instruções de `PEDIDOS_TEST_DATABASE_URL`.
