import { z } from 'zod';
import { CATEGORIAS } from '../config/regras.js';
import { arredondar } from '../models/dinheiro.js';
import { cnpjValido, soDigitos, texto } from './validacoes.js';

export const produtoSchema = z.object({
  nome: texto('o nome do produto').trim().min(2, 'O nome do produto precisa ter pelo menos 2 letras.'),
  preco: z.coerce
    .number({ invalid_type_error: 'O preço precisa ser um número, ex.: 120.50.' })
    .positive('O preço precisa ser maior que zero.')
    .transform(arredondar),
  categoria: z.enum(CATEGORIAS, {
    errorMap: () => ({ message: `Categoria inválida. Use: ${CATEGORIAS.join(', ')}.` }),
  }),
  vendedorCnpj: texto('o CNPJ do vendedor')
    .transform(soDigitos)
    .refine(cnpjValido, 'CNPJ do vendedor inválido.'),
  estoque: z.coerce
    .number({ invalid_type_error: 'O estoque precisa ser um número inteiro.' })
    .int('O estoque precisa ser um número inteiro.')
    .nonnegative('O estoque não pode ser negativo.'),
});// Schema Zod do Produto: valida nome, preço positivo e categoria permitida.

// Schemas da API HTTP, VendedorId fica de fora pq vem do token.
export const produtoHttpSchema = z.object({
  name: z.string({ error: 'Informe o nome do produto.' }).trim().min(2, 'O nome do produto precisa ter pelo menos 2 letras.').max(255, 'O nome do produto pode ter no máximo 255 caracteres.'),
  price: z.number({ error: 'O preço precisa ser um número.' }).positive('O preço precisa ser maior que zero.').max(9999999999.99, 'O preço excede o limite permitido.').multipleOf(0.01, 'O preço aceita no máximo 2 casas decimais.'),
  stock: z.number({ error: 'O estoque precisa ser um número.' }).int('O estoque precisa ser um número inteiro.').nonnegative('O estoque não pode ser negativo.').max(2147483647, 'O estoque excede o limite permitido.'),
  category_id: z.number({ error: 'Informe a categoria.' }).int('A categoria precisa ser um número inteiro.').positive('A categoria precisa ser maior que zero.').max(2147483647, 'Categoria inválida.')
}).strict();

export const atualizarProdutoHttpSchema = produtoHttpSchema.extend({
  version: z.number().int().positive().max(2147483647),
});

// :id da URL chega como texto
export const idSchema = z.coerce.number({ error: 'ID inválido.' }).int('ID inválido.').positive('ID inválido.').max(2147483647, 'ID inválido.');
