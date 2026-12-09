import { z } from "zod";

export const codigoCupomSchema = z.string().trim().min(3).max(255).toUpperCase();
export const idCupomSchema = z.string().regex(/^\d+$/)
  .transform(Number).pipe(z.number().int().positive().max(2147483647));

const dinheiro = z.number().min(0).max(9999999999.99).multipleOf(0.01);

export const cupomSchema = z.strictObject({
  code: codigoCupomSchema,
  type: z.enum(["percentual", "fixo", "frete"]),
  value: dinheiro,
  expires_at: z.iso.datetime({ offset: true }).transform((data) => new Date(data))
    .refine((data) => data > new Date(), "A validade precisa ser futura."),
  minimum_value: dinheiro.default(0),
  cumulative: z.boolean().default(false),
}).refine(({ type, value }) => type !== "percentual" || value <= 100, {
  path: ["value"],
  message: "Cupom percentual não pode passar de 100%.",
}).refine(({ type, value }) => type !== "frete" || value === 0, {
  path: ["value"],
  message: "Cupom de frete deve ter valor zero.",
});
