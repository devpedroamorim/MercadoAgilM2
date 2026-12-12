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

const produtoExemplo = {
  id: 1,
  name: "Mouse",
  price: 120,
  stock: 20,
  seller_id: 1,
  category_id: 1,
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
    { product_id: 2, quantity: 1, unit_price: 80 },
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
          cpf: "52998224725",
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
          "Disponível para o vendedor proprietário. O vendedor do produto não pode ser alterado por esta rota.",
        security: [{ BearerAuth: [] }],
        requestBody: requestBody("ProdutoInput", {
          name: "Mouse sem fio",
          price: 150,
          stock: 25,
          category_id: 1,
        }),
        responses: {
          200: {
            description: "Produto atualizado.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Produto" },
                example: { ...produtoExemplo, name: "Mouse sem fio", price: 150, stock: 25 },
              },
            },
          },
          400: { $ref: "#/components/responses/BadRequest" },
          401: { $ref: "#/components/responses/Unauthorized" },
          403: { $ref: "#/components/responses/Forbidden" },
          404: { $ref: "#/components/responses/NotFound" },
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
          code: "BEMVINDO10",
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
                example: cupomExemplo,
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
          "Disponível para cliente autenticado. O servidor consulta preços e estoque; não envie valores financeiros.",
        security: [{ BearerAuth: [] }],
        requestBody: requestBody("PedidoInput", {
          items: [
            { product_id: 1, quantity: 1 },
            { product_id: 2, quantity: 1 },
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
        required: ["id", "name", "price", "stock", "seller_id", "category_id"],
        properties: {
          id: { type: "integer", example: 1 },
          name: { type: "string", example: "Mouse" },
          price: { type: "number", format: "double", example: 120 },
          stock: { type: "integer", example: 20 },
          seller_id: { type: "integer", example: 1 },
          category_id: { type: "integer", example: 1 },
        },
      },
      ProdutoInput: {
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
          value: { type: "number", minimum: 0 },
          expires_at: {
            type: "string",
            format: "date-time",
            description: "Precisa ser uma data futura.",
          },
          minimum_value: { type: "number", minimum: 0, default: 0 },
          cumulative: { type: "boolean", default: false },
        },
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
                product_id: { type: "integer", minimum: 1 },
                quantity: { type: "integer", minimum: 1 },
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
      Mensagem: {
        type: "object",
        required: ["message"],
        properties: { message: { type: "string" } },
      },
    },
  },
};
