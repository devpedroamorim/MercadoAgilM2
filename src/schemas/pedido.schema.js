import { z } from "zod";

const LIMITE_INTEIRO = 2147483647; // .max para integer no PostgreSQL

const itemPedidoSchema = z.strictObject({
    product_id: z.number({ error: "Informe o produto." }).int("O produto precisa ser um número inteiro.").positive("O produto precisa ser maior que zero.").max(LIMITE_INTEIRO, "Produto inválido."),
    quantity: z.number({ error: "Informe a quantidade." }).int("A quantidade precisa ser um número inteiro.").positive("A quantidade precisa ser maior que zero.").max(LIMITE_INTEIRO, "A quantidade excede o limite permitido.")
}, { error: "Cada item aceita somente product_id e quantity." });

// POST /pedidos
export const criarPedidoSchema = z.strictObject({
    items: z.array(itemPedidoSchema, { error: "Informe os itens do pedido." }).min(1, "O pedido precisa ter pelo menos um item.").refine((itens) => new Set(itens.map((item) => item.product_id)).size === itens.length, "Não repita o mesmo produto no pedido. Some as quantidades em um único item.")
}, { error: "Envie somente items." });

// POST /pedidos/:id/cupons
export const aplicarCupomSchema = z.strictObject({
    code: z.string({ error: "Informe o código do cupom." }).trim().min(1, "Informe o código do cupom.").max(255, "Código de cupom inválido.").transform((codigo) => codigo.toUpperCase())
}, { error: "Envie somente code." });