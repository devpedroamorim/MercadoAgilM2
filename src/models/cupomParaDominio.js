import { CupomDesconto } from "./CupomDesconto.js";

export function cupomParaDominio({ id, code, type, value, expires_at, minimum_value, cumulative }) {
  const cupom = new CupomDesconto({
    codigo: code,
    tipo: type,
    valor: Number(value),
    validade: new Date(expires_at),
    valorMinimo: Number(minimum_value),
    cumulativo: cumulative,
  });
  cupom.id = id;
  return cupom;
}
