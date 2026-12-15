const erro = (mensagem) => ({
  description: mensagem,
  content: {
    "application/json": {
      schema: { $ref: "#/components/schemas/Erro" },
      example: { erros: [mensagem] },
    },
  },
});

const requestBody = (schema, example) => ({
  required: true,
  content: {
    "application/json": {
      schema: { $ref: `#/components/schemas/${schema}` },
      example,
    },
  },
});

const idParameter = {
  name: "id",
  in: "path",
  required: true,
  description: "Identificador inteiro positivo.",
  schema: { type: "integer", minimum: 1, maximum: 2147483647 },
  example: 1,
};

const versaoProduto = {
  type: "integer",
  minimum: 1,
  maximum: 2147483647,
  description: "Versão atual do produto, retornada pela API.",
};

const produtoInput = {
  type: "object",
  additionalProperties: false,
  required: ["name", "price", "stock", "category_id"],
  properties: {
    name: { type: "string", minLength: 2, maxLength: 255 },
    price: {
      type: "number",
      exclusiveMinimum: 0,
      maximum: 9999999999.99,
      multipleOf: 0.01,
    },
    stock: { type: "integer", minimum: 0, maximum: 2147483647 },
    category_id: { type: "integer", minimum: 1, maximum: 2147483647 },
  },
};

const produtoExemplo = {
  id: 1,
  name: "Mouse",
  price: 120,
  stock: 20,
  seller_id: 1,
  category_id: 1,
  version: 1,
};

const cupomExemplo = {
  id: 1,
  code: "BEMVINDO10",
  type: "percentual",
  value: 10,
  expires_at: "2027-12-31T23:59:59-03:00",
  minimum_value: 50,
  cumulative: true,
};

const pedidoExemplo = {
  id: 1,
  customer_id: 1,
  status: "aberto",
  items: [
    { product_id: 1, quantity: 1, unit_price: 120 },
    { product_id: 4, quantity: 1, unit_price: 80 },
  ],
  coupons: [],
  subtotal: 200,
  discount: 0,
  shipping: 28,
  total: 228,
  taxes: 14.4,
};

export const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "MercadoÁgil M2 API",
    version: "1.0.0",
    description:
      "API REST do marketplace MercadoÁgil. Rotas protegidas usam JWT Bearer. Os erros seguem o formato { erros: [\"mensagem\"] }.",
  },
  servers: [{ url: "/", description: "Servidor atual" }],
  tags: [
    { name: "Autenticação" },
    { name: "Produtos" },
    { name: "Cupons" },
    { name: "Pedidos" },
    { name: "Relatórios" },
  ],
  paths: {
    "/auth/registro": {
      post: {
        tags: ["Autenticação"],
        summary: "Registrar cliente ou vendedor",
        description:
          "O cadastro de administrador é feito exclusivamente pelo seeder.",
        requestBody: requestBody("Cadastro", {
          role: "cliente",
          email: "cliente@email.com",
          password: "Senha123!",
          name: "Maria",
          cpf: "12345678143",
          state: "BA",
        }),
        responses: {
          201: {
            description: "Conta criada.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/UsuarioCriado" },
                example: {
                  id: 1,
                  email: "cliente@email.com",
                  role: "cliente",
                },
              },
            },
          },
          400: { $ref: "#/components/responses/BadRequest" },
          409: { $ref: "#/components/responses/Conflict" },
        },
      },
    },
    "/auth/login": {
      post: {
        tags: ["Autenticação"],
        summary: "Autenticar e obter token JWT",
        requestBody: requestBody("Login", {
          email: "cliente@email.com",
          password: "Senha123!",
        }),
        responses: {
          200: {
            description: "Token JWT emitido.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Token" },
                example: { token: "jwt_token" },
              },
            },
          },
          400: { $ref: "#/components/responses/BadRequest" },
          401: { $ref: "#/components/responses/Unauthorized" },
          429: erro("Muitas tentativas de login. Tente novamente mais tarde."),
        },
      },
    },
    "/produtos": {
      get: {
        tags: ["Produtos"],
        summary: "Listar produtos",
        description: "Consulta pública. Sem registros, retorna um array vazio.",
        responses: {
          200: {
            description: "Produtos cadastrados.",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: { $ref: "#/components/schemas/Produto" },
                },
                example: [produtoExemplo],
              },
            },
          },
        },
      },
      post: {
        tags: ["Produtos"],
        summary: "Cadastrar produto",
        description: "Disponível para vendedor autenticado.",
        security: [{ BearerAuth: [] }],
        requestBody: requestBody("ProdutoInput", {
          name: "Mouse",
          price: 120,
          stock: 20,
          category_id: 1,
        }),
        responses: {
          201: {
            description: "Produto criado.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Produto" },
                example: produtoExemplo,
              },
            },
          },
          400: { $ref: "#/components/responses/BadRequest" },
          401: { $ref: "#/components/responses/Unauthorized" },
          403: { $ref: "#/components/responses/Forbidden" },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
    },
    "/produtos/{id}": {
      parameters: [idParameter],
      get: {
        tags: ["Produtos"],
        summary: "Consultar produto",
        responses: {
          200: {
            description: "Produto encontrado.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Produto" },
                example: produtoExemplo,
              },
            },
          },
          400: { $ref: "#/components/responses/BadRequest" },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
      put: {
        tags: ["Produtos"],
        summary: "Atualizar produto próprio",
        description:
          "Disponível para o vendedor proprietário. Envie a versão obtida em GET /produtos/{id}. " +
          "A API incrementa a versão ao salvar e retorna 409 se o produto mudou desde a consulta. O vendedor do produto é preservado.",
        security: [{ BearerAuth: [] }],
        requestBody: requestBody("ProdutoAtualizacaoInput", {
          name: "Mouse sem fio",
          price: 150,
          stock: 25,
          category_id: 1,
          version: 1,
        }),
        responses: {
          200: {
            description: "Produto atualizado.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Produto" },
                example: { ...produtoExemplo, name: "Mouse sem fio", price: 150, stock: 25, version: 2 },
              },
            },
          },
          400: { $ref: "#/components/responses/BadRequest" },
          401: { $ref: "#/components/responses/Unauthorized" },
          403: { $ref: "#/components/responses/Forbidden" },
          404: { $ref: "#/components/responses/NotFound" },
          409: erro("Produto alterado desde a consulta. Recarregue e revise os dados antes de salvar."),
        },
      },
      delete: {
        tags: ["Produtos"],
        summary: "Excluir produto próprio",
        description:
          "Disponível para o vendedor proprietário. Produtos associados a pedidos não podem ser excluídos.",
        security: [{ BearerAuth: [] }],
        responses: {
          200: {
            description: "Produto excluído.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Mensagem" },
                example: { message: "Produto excluído com sucesso." },
              },
            },
          },
          400: { $ref: "#/components/responses/BadRequest" },
          401: { $ref: "#/components/responses/Unauthorized" },
          403: { $ref: "#/components/responses/Forbidden" },
          404: { $ref: "#/components/responses/NotFound" },
          409: { $ref: "#/components/responses/Conflict" },
        },
      },
    },
    "/cupons": {
      post: {
        tags: ["Cupons"],
        summary: "Cadastrar cupom",
        description: "Disponível apenas para administrador.",
        security: [{ BearerAuth: [] }],
        requestBody: requestBody("CupomInput", {
          code: "SWAGGER10",
          type: "percentual",
          value: 10,
          expires_at: "2027-12-31T23:59:59-03:00",
          minimum_value: 50,
          cumulative: true,
        }),
        responses: {
          201: {
            description: "Cupom criado.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Cupom" },
                example: { ...cupomExemplo, id: 4, code: "SWAGGER10" },
              },
            },
          },
          400: { $ref: "#/components/responses/BadRequest" },
          401: { $ref: "#/components/responses/Unauthorized" },
          403: { $ref: "#/components/responses/Forbidden" },
          409: { $ref: "#/components/responses/Conflict" },
        },
      },
      get: {
        tags: ["Cupons"],
        summary: "Listar cupons",
        description: "Disponível apenas para administrador.",
        security: [{ BearerAuth: [] }],
        responses: {
          200: {
            description: "Cupons cadastrados.",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: { $ref: "#/components/schemas/Cupom" },
                },
                example: [cupomExemplo],
              },
            },
          },
          401: { $ref: "#/components/responses/Unauthorized" },
          403: { $ref: "#/components/responses/Forbidden" },
        },
      },
    },
    "/cupons/{id}": {
      parameters: [idParameter],
      delete: {
        tags: ["Cupons"],
        summary: "Excluir cupom",
        description:
          "Disponível apenas para administrador. Cupons associados a pedidos não podem ser excluídos.",
        security: [{ BearerAuth: [] }],
        responses: {
          200: {
            description: "Cupom excluído.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Mensagem" },
                example: { message: "Cupom excluído com sucesso." },
              },
            },
          },
          400: { $ref: "#/components/responses/BadRequest" },
          401: { $ref: "#/components/responses/Unauthorized" },
          403: { $ref: "#/components/responses/Forbidden" },
          404: { $ref: "#/components/responses/NotFound" },
          409: { $ref: "#/components/responses/Conflict" },
        },
      },
    },
    "/pedidos": {
      post: {
        tags: ["Pedidos"],
        summary: "Criar pedido aberto",
        description:
          "Disponível para cliente autenticado. Envie os IDs dos produtos e as quantidades. A API consulta os preços ao criar o pedido aberto e verifica o estoque na confirmação.",
        security: [{ BearerAuth: [] }],
        requestBody: requestBody("PedidoInput", {
          items: [
            { product_id: 1, quantity: 1 },
            { product_id: 4, quantity: 1 },
          ],
        }),
        responses: {
          201: {
            description: "Pedido aberto criado.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Pedido" },
                example: pedidoExemplo,
              },
            },
          },
          400: { $ref: "#/components/responses/BadRequest" },
          401: { $ref: "#/components/responses/Unauthorized" },
          403: { $ref: "#/components/responses/Forbidden" },
          404: { $ref: "#/components/responses/NotFound" },
          409: erro("Produto ou cliente removido durante a criação do pedido."),
        },
      },
      get: {
        tags: ["Pedidos"],
        summary: "Listar pedidos",
        description:
          "Cliente consulta somente os próprios pedidos; administrador consulta todos.",
        security: [{ BearerAuth: [] }],
        responses: {
          200: {
            description: "Pedidos visíveis para o usuário autenticado.",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: { $ref: "#/components/schemas/PedidoResumo" },
                },
                example: [{
                  id: 1,
                  customer_id: 1,
                  status: "aberto",
                  subtotal: 200,
                  discount: 0,
                  shipping: 28,
                  total: 228,
                  taxes: 14.4,
                }],
              },
            },
          },
          401: { $ref: "#/components/responses/Unauthorized" },
          403: { $ref: "#/components/responses/Forbidden" },
        },
      },
    },
    "/pedidos/{id}": {
      parameters: [idParameter],
      get: {
        tags: ["Pedidos"],
        summary: "Consultar pedido",
        description: "Disponível para o cliente proprietário ou administrador.",
        security: [{ BearerAuth: [] }],
        responses: {
          200: {
            description: "Pedido encontrado.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Pedido" },
                example: pedidoExemplo,
              },
            },
          },
          400: { $ref: "#/components/responses/BadRequest" },
          401: { $ref: "#/components/responses/Unauthorized" },
          403: { $ref: "#/components/responses/Forbidden" },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
    },
    "/pedidos/{id}/cupons": {
      parameters: [idParameter],
      post: {
        tags: ["Pedidos"],
        summary: "Aplicar cupom a pedido aberto",
        description: "Disponível para o cliente proprietário do pedido.",
        security: [{ BearerAuth: [] }],
        requestBody: requestBody("AplicarCupom", { code: "BEMVINDO10" }),
        responses: {
          200: {
            description: "Cupom aplicado.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Pedido" },
                example: { ...pedidoExemplo, discount: 20, total: 208, coupons: ["BEMVINDO10"] },
              },
            },
          },
          400: { $ref: "#/components/responses/BadRequest" },
          401: { $ref: "#/components/responses/Unauthorized" },
          403: { $ref: "#/components/responses/Forbidden" },
          404: { $ref: "#/components/responses/NotFound" },
          409: { $ref: "#/components/responses/Conflict" },
        },
      },
    },
    "/pedidos/{id}/confirmar": {
      parameters: [idParameter],
      post: {
        tags: ["Pedidos"],
        summary: "Confirmar pedido aberto",
        description:
          "Disponível para o cliente proprietário. Revalida os cupons, verifica os itens em estoque e confirma o pedido na mesma transação. " +
          "Para reproduzir o pedido de R$ 193,00, entre com um cliente do Nordeste e crie um pedido com um Mouse (ID 1) e um Livro de JavaScript (ID 4). " +
          "Aplique primeiro BEMVINDO10 e depois PDA15 em duas chamadas a POST /pedidos/{id}/cupons. Em seguida, confirme o pedido.",
        security: [{ BearerAuth: [] }],
        responses: {
          200: {
            description: "Pedido confirmado com baixa no estoque.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Pedido" },
                example: {
                  ...pedidoExemplo,
                  status: "confirmado",
                  coupons: ["BEMVINDO10", "PDA15"],
                  discount: 35,
                  total: 193,
                },
              },
            },
          },
          400: { $ref: "#/components/responses/BadRequest" },
          401: { $ref: "#/components/responses/Unauthorized" },
          403: { $ref: "#/components/responses/Forbidden" },
          404: { $ref: "#/components/responses/NotFound" },
          409: {
            description: "Estoque insuficiente, cupom inválido ou pedido fora do estado aberto.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Erro" },
                example: {
                  erros: [
                    "Estoque insuficiente: Mouse (pedido 3, disponível 1)",
                    "Estoque insuficiente: Livro de JavaScript (pedido 2, disponível 0)",
                  ],
                },
              },
            },
          },
        },
      },
    },
    "/pedidos/{id}/cancelar": {
      parameters: [idParameter],
      post: {
        tags: ["Pedidos"],
        summary: "Cancelar pedido",
        description:
          "Disponível para o cliente proprietário. Devolve o estoque de pedidos confirmados uma única vez e preserva o estoque de pedidos abertos.",
        security: [{ BearerAuth: [] }],
        responses: {
          200: {
            description: "Pedido cancelado.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["id", "status"],
                  properties: {
                    id: { type: "integer" },
                    status: { type: "string", const: "cancelado" },
                  },
                },
                example: { id: 1, status: "cancelado" },
              },
            },
          },
          400: { $ref: "#/components/responses/BadRequest" },
          401: { $ref: "#/components/responses/Unauthorized" },
          403: { $ref: "#/components/responses/Forbidden" },
          404: { $ref: "#/components/responses/NotFound" },
          409: {
            ...erro("Este pedido já está cancelado."),
            description: "Pedido já cancelado ou devolução de estoque recusada.",
          },
        },
      },
    },
    "/relatorios/faturamento": {
      get: {
        tags: ["Relatórios"],
        summary: "Consultar faturamento",
        description: "Disponível para administradores. Considera somente pedidos confirmados e retorna valores zerados quando não há nenhum.",
        security: [{ BearerAuth: [] }],
        responses: {
          200: {
            description: "Faturamento, quantidade de pedidos confirmados e ticket médio.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/RelatorioFaturamento" },
                example: { revenue: 193, order_count: 1, average_ticket: 193 },
              },
            },
          },
          401: { $ref: "#/components/responses/Unauthorized" },
          403: { $ref: "#/components/responses/Forbidden" },
        },
      },
    },
    "/relatorios/por-categoria": {
      get: {
        tags: ["Relatórios"],
        summary: "Consultar faturamento por categoria",
        description: "Disponível para administradores. Soma o valor bruto dos itens de pedidos confirmados e ordena as categorias do maior faturamento para o menor.",
        security: [{ BearerAuth: [] }],
        responses: {
          200: {
            description: "Faturamento bruto por categoria.",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: { $ref: "#/components/schemas/RelatorioCategoria" },
                },
                example: [
                  { category_id: 1, category_name: "eletronicos", revenue: 120 },
                  { category_id: 2, category_name: "livros", revenue: 80 },
                ],
              },
            },
          },
          401: { $ref: "#/components/responses/Unauthorized" },
          403: { $ref: "#/components/responses/Forbidden" },
        },
      },
    },
    "/relatorios/repasse": {
      get: {
        tags: ["Relatórios"],
        summary: "Consultar repasse por vendedor",
        description: "Considera somente pedidos confirmados. O administrador vê todos os repasses. O vendedor vê apenas o próprio repasse, identificado pelo token.",
        security: [{ BearerAuth: [] }],
        responses: {
          200: {
            description: "Valores brutos, comissões e repasses líquidos dos vendedores visíveis para a conta autenticada.",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: { $ref: "#/components/schemas/RelatorioRepasse" },
                },
                example: [
                  { seller_id: 1, store_name: "TechBahia", gross_value: 120, commission: 9.6, net_value: 110.4 },
                ],
              },
            },
          },
          401: { $ref: "#/components/responses/Unauthorized" },
          403: { $ref: "#/components/responses/Forbidden" },
        },
      },
    },
    "/relatorios/top-produtos": {
      get: {
        tags: ["Relatórios"],
        summary: "Consultar os produtos mais vendidos",
        description: "Disponível para administradores. Retorna até três produtos, ordenados pela quantidade vendida em pedidos confirmados.",
        security: [{ BearerAuth: [] }],
        responses: {
          200: {
            description: "Produtos mais vendidos e suas quantidades.",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  maxItems: 3,
                  items: { $ref: "#/components/schemas/RelatorioProduto" },
                },
                example: [
                  { product_id: 1, name: "Mouse", quantity_sold: 1 },
                  { product_id: 4, name: "Livro de JavaScript", quantity_sold: 1 },
                ],
              },
            },
          },
          401: { $ref: "#/components/responses/Unauthorized" },
          403: { $ref: "#/components/responses/Forbidden" },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      BearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
    responses: {
      BadRequest: erro("Dados inválidos."),
      Unauthorized: erro("Usuário não autenticado."),
      Forbidden: erro("Usuário sem permissão."),
      NotFound: erro("Registro não encontrado."),
      Conflict: erro("Violação de uma regra de negócio."),
    },
    schemas: {
      Erro: {
        type: "object",
        required: ["erros"],
        properties: {
          erros: { type: "array", items: { type: "string" } },
        },
      },
      UsuarioCriado: {
        type: "object",
        required: ["id", "email", "role"],
        properties: {
          id: { type: "integer", example: 1 },
          email: { type: "string", format: "email" },
          role: { type: "string", enum: ["cliente", "vendedor"] },
        },
      },
      Cadastro: {
        oneOf: [
          {
            type: "object",
            additionalProperties: false,
            required: ["role", "email", "password", "name", "cpf", "state"],
            properties: {
              role: { const: "cliente" },
              email: { type: "string", format: "email" },
              password: { type: "string", format: "password" },
              name: { type: "string" },
              cpf: { type: "string", description: "CPF válido." },
              state: { type: "string", minLength: 2, maxLength: 2, example: "BA" },
            },
          },
          {
            type: "object",
            additionalProperties: false,
            required: ["role", "email", "password", "store_name", "cnpj"],
            properties: {
              role: { const: "vendedor" },
              email: { type: "string", format: "email" },
              password: { type: "string", format: "password" },
              store_name: { type: "string" },
              cnpj: { type: "string", description: "CNPJ válido." },
            },
          },
        ],
        discriminator: { propertyName: "role" },
      },
      Login: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: { type: "string", format: "email" },
          password: { type: "string", format: "password" },
        },
      },
      Token: {
        type: "object",
        required: ["token"],
        properties: { token: { type: "string" } },
      },
      Produto: {
        type: "object",
        required: ["id", "name", "price", "stock", "seller_id", "category_id", "version"],
        properties: {
          id: { type: "integer", example: 1 },
          name: { type: "string", example: "Mouse" },
          price: { type: "number", format: "double", example: 120 },
          stock: { type: "integer", example: 20 },
          seller_id: { type: "integer", example: 1 },
          category_id: { type: "integer", example: 1 },
          version: versaoProduto,
        },
      },
      ProdutoInput: produtoInput,
      ProdutoAtualizacaoInput: {
        ...produtoInput,
        required: [...produtoInput.required, "version"],
        properties: {
          ...produtoInput.properties,
          version: versaoProduto,
        },
      },
      Cupom: {
        type: "object",
        required: ["id", "code", "type", "value", "expires_at", "minimum_value", "cumulative"],
        properties: {
          id: { type: "integer", example: 1 },
          code: { type: "string", example: "BEMVINDO10" },
          type: { type: "string", enum: ["percentual", "fixo", "frete"] },
          value: { type: "number", minimum: 0 },
          expires_at: { type: "string", format: "date-time" },
          minimum_value: { type: "number", minimum: 0 },
          cumulative: { type: "boolean" },
        },
      },
      CupomInput: {
        type: "object",
        additionalProperties: false,
        required: ["code", "type", "value", "expires_at"],
        properties: {
          code: { type: "string", minLength: 3, maxLength: 255 },
          type: { type: "string", enum: ["percentual", "fixo", "frete"] },
          value: {
            type: "number",
            minimum: 0,
            maximum: 9999999999.99,
            multipleOf: 0.01,
            description: "Para cupom percentual, use de 0 a 100. Para cupom fixo, informe o valor em reais. Para cupom de frete, use 0.",
          },
          expires_at: {
            type: "string",
            format: "date-time",
            description: "Precisa ser uma data futura.",
          },
          minimum_value: {
            type: "number",
            minimum: 0,
            maximum: 9999999999.99,
            multipleOf: 0.01,
            default: 0,
          },
          cumulative: { type: "boolean", default: false },
        },
        oneOf: [
          { properties: { type: { const: "percentual" }, value: { maximum: 100 } } },
          { properties: { type: { const: "fixo" } } },
          { properties: { type: { const: "frete" }, value: { const: 0 } } },
        ],
      },
      Pedido: {
        type: "object",
        required: ["id", "customer_id", "status", "items", "coupons", "subtotal", "discount", "shipping", "total", "taxes"],
        properties: {
          id: { type: "integer", example: 1 },
          customer_id: { type: "integer", example: 1 },
          status: { type: "string", enum: ["aberto", "confirmado", "cancelado"] },
          items: {
            type: "array",
            items: {
              type: "object",
              required: ["product_id", "quantity", "unit_price"],
              properties: {
                product_id: { type: "integer" },
                quantity: { type: "integer" },
                unit_price: { type: "number", format: "double" },
              },
            },
          },
          coupons: { type: "array", items: { type: "string" } },
          subtotal: { type: "number", format: "double" },
          discount: { type: "number", format: "double" },
          shipping: { type: "number", format: "double" },
          total: { type: "number", format: "double" },
          taxes: { type: "number", format: "double" },
        },
      },
      PedidoResumo: {
        type: "object",
        required: ["id", "customer_id", "status", "subtotal", "discount", "shipping", "total", "taxes"],
        properties: {
          id: { type: "integer", example: 1 },
          customer_id: { type: "integer", example: 1 },
          status: { type: "string", enum: ["aberto", "confirmado", "cancelado"] },
          subtotal: { type: "number", format: "double" },
          discount: { type: "number", format: "double" },
          shipping: { type: "number", format: "double" },
          total: { type: "number", format: "double" },
          taxes: { type: "number", format: "double" },
        },
      },
      PedidoInput: {
        type: "object",
        additionalProperties: false,
        required: ["items"],
        properties: {
          items: {
            type: "array",
            minItems: 1,
            items: {
              type: "object",
              additionalProperties: false,
              required: ["product_id", "quantity"],
              properties: {
                product_id: { type: "integer", minimum: 1, maximum: 2147483647 },
                quantity: { type: "integer", minimum: 1, maximum: 2147483647 },
              },
            },
          },
        },
      },
      AplicarCupom: {
        type: "object",
        additionalProperties: false,
        required: ["code"],
        properties: { code: { type: "string", minLength: 1, maxLength: 255 } },
      },
      RelatorioFaturamento: {
        type: "object",
        required: ["revenue", "order_count", "average_ticket"],
        properties: {
          revenue: { type: "number" },
          order_count: { type: "integer" },
          average_ticket: { type: "number" },
        },
      },
      RelatorioCategoria: {
        type: "object",
        required: ["category_id", "category_name", "revenue"],
        properties: {
          category_id: { type: "integer" },
          category_name: { type: "string" },
          revenue: { type: "number" },
        },
      },
      RelatorioRepasse: {
        type: "object",
        required: ["seller_id", "store_name", "gross_value", "commission", "net_value"],
        properties: {
          seller_id: { type: "integer" },
          store_name: { type: "string" },
          gross_value: { type: "number" },
          commission: { type: "number" },
          net_value: { type: "number" },
        },
      },
      RelatorioProduto: {
        type: "object",
        required: ["product_id", "name", "quantity_sold"],
        properties: {
          product_id: { type: "integer" },
          name: { type: "string" },
          quantity_sold: { type: "integer" },
        },
      },
      Mensagem: {
        type: "object",
        required: ["message"],
        properties: { message: { type: "string" } },
      },
    },
  },
};
