const FORMATO_JWT_SECRET = /^[a-fA-F0-9]{64}$/;

export function obterSegredoJwt(
  segredo = process.env.JWT_SECRET
) {
  if (typeof segredo !== "string" || segredo.length === 0) {
    throw new Error("JWT_SECRET não configurado.");
  }

  if (!FORMATO_JWT_SECRET.test(segredo)) {
    throw new Error(
      "JWT_SECRET inválido. Use 32 bytes aleatórios em hexadecimal."
    );
  }

  return segredo;
}