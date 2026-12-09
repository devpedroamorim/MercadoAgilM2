export function arredondar(valor) {
  const centavos = Number(valor) * 100;
  return Math.round(centavos + Math.abs(centavos) * Number.EPSILON) / 100;
}

const UNIDADES_POR_TAXA = 10000n;

// As taxas das categorias e os percentuais de cupons têm até quatro casas
// quando expressos como fração. Multiplicar inteiros evita perder o meio centavo.
export function aplicarTaxa(valor, taxa) {
  const centavos = BigInt(Math.round(valor * 100));
  const unidadesTaxa = BigInt(Math.round(taxa * Number(UNIDADES_POR_TAXA)));
  return Number((centavos * unidadesTaxa + UNIDADES_POR_TAXA / 2n) / UNIDADES_POR_TAXA) / 100;
}

export const formatarReal = (valor) =>
  Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
