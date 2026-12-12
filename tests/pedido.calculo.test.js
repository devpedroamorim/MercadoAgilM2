import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calcularItens,
  calcularSubtotal,
  calcularValores,
  validarCupons
} from "../src/services/pedido.calculo.js";

// Mouse (eletrônicos: 12% de tributo, 8% de comissão) e Livro (0% e 15%).
const mouse = { product_id: 1, category_id: 1, quantity: 1, unit_price: 120, tax_rate: 0.12, commission_rate: 0.08 };
const livro = { product_id: 2, category_id: 2, quantity: 1, unit_price: 80, tax_rate: 0, commission_rate: 0.15 };

const futuro = new Date("2030-01-01T00:00:00-03:00");
const passado = new Date("2020-01-01T00:00:00-03:00");

const cupom = (code, type, value, minimum_value, cumulative, expires_at = futuro) => ({
  code, type, value, expires_at, minimum_value, cumulative
});

const bemvindo = cupom("BEMVINDO10", "percentual", 10, 50, true);
const pda = cupom("PDA15", "fixo", 15, 100, true);
const fretezero = cupom("FRETEZERO", "frete", 0, 150, false);

const valores = (itensBrutos, cupons, uf) =>
  calcularValores({ itens: calcularItens(itensBrutos), cupons, uf });

test("calcularItens: tributo e comissão incidem sobre a linha inteira", () => {
  const itens = calcularItens([{ ...mouse, quantity: 2 }, livro]);

  assert.equal(itens[0].tax_amount, 28.8);
  assert.equal(itens[0].commission_amount, 19.2);
  assert.equal(itens[1].tax_amount, 0);
  assert.equal(itens[1].commission_amount, 12);
  assert.equal(itens[0].category_id, 1);
  assert.equal(itens[0].unit_price, 120);
});

test("calcularItens arredonda meio centavo para cima em tributos e comissões", () => {
  const [item] = calcularItens([{ ...mouse, unit_price: 80.30, tax_rate: 0.05, commission_rate: 0.05 }]);
  assert.equal(item.tax_amount, 4.02);
  assert.equal(item.commission_amount, 4.02);
});

test("calcularSubtotal soma preço vezes quantidade", () => {
  assert.equal(calcularSubtotal(calcularItens([{ ...mouse, quantity: 3 }, livro])), 440);
});

test("pedido de exemplo da rubrica, sem cupom", () => {
  assert.deepEqual(valores([mouse, livro], [], "BA"), {
    subtotal: 200, discount: 0, shipping: 28, total: 228, taxes: 14.4
  });
});

test("pedido de exemplo com BEMVINDO10", () => {
  assert.deepEqual(valores([mouse, livro], [bemvindo], "BA"), {
    subtotal: 200, discount: 20, shipping: 28, total: 208, taxes: 14.4
  });
});

test("pedido de exemplo com BEMVINDO10 e PDA15: total de R$ 193,00", () => {
  assert.deepEqual(valores([mouse, livro], [bemvindo, pda], "BA"), {
    subtotal: 200, discount: 35, shipping: 28, total: 193, taxes: 14.4
  });
});

test("descontos somam no máximo 30% do subtotal", () => {
  const gigante = cupom("METADE", "percentual", 50, 0, true);
  const resultado = valores([{ ...mouse, unit_price: 100 }], [gigante], "SP");

  assert.equal(resultado.discount, 30);
});

test("o teto de 30% vale para percentual e fixo juntos", () => {
  const dez = cupom("DEZ", "percentual", 10, 0, true);
  const vinteCinco = cupom("FIXO25", "fixo", 25, 0, true);
  const resultado = valores([{ ...mouse, unit_price: 100 }], [dez, vinteCinco], "SP");

  assert.equal(resultado.discount, 30);
});

test("o teto de 30% arredonda meio centavo para cima", () => {
  const fixo = cupom("FIXO30", "fixo", 30, 0, false);
  const resultado = valores([{ ...mouse, unit_price: 80.05 }], [fixo], "SP");
  assert.equal(resultado.discount, 24.02);
});

test("o total nunca fica negativo", () => {
  const enorme = cupom("ENORME", "fixo", 100, 0, true);
  const resultado = valores([{ ...mouse, unit_price: 10 }], [enorme], "SP");

  assert.equal(resultado.discount, 3);
  assert.ok(resultado.total >= 0);
});

test("frete: taxa da região mais R$ 1,50 por unidade", () => {
  const barato = { ...mouse, unit_price: 50 }; // subtotal sempre abaixo de R$ 300
  assert.equal(valores([{ ...barato, quantity: 3 }], [], "RS").shipping, 26.5); // Sul: 22
  assert.equal(valores([{ ...barato, quantity: 2 }], [], "AM").shipping, 38);   // Norte: 35
  assert.equal(valores([barato], [], "GO").shipping, 31.5);                     // Centro-Oeste: 30
});

test("frete grátis a partir de R$ 300 depois dos descontos", () => {
  assert.equal(valores([{ ...mouse, unit_price: 300 }], [], "SP").shipping, 0);
  assert.equal(valores([{ ...mouse, unit_price: 299.99 }], [], "SP").shipping, 21.5);
});

test("o limite do frete grátis considera o subtotal já com desconto", () => {
  // 320 com 10% de desconto vira 288, abaixo de 300.
  assert.equal(valores([{ ...mouse, unit_price: 320 }], [bemvindo], "SP").shipping, 21.5);
});

test("cupom de frete zera o frete", () => {
  const resultado = valores([mouse, livro], [fretezero], "BA");

  assert.equal(resultado.shipping, 0);
  assert.equal(resultado.discount, 0);
  assert.equal(resultado.total, 200);
});

test("UF sem região de frete é um erro", () => {
  assert.throws(() => valores([mouse], [], "XX"), /UF sem região/);
});

test("validarCupons aceita cupons válidos e cumulativos", () => {
  assert.deepEqual(validarCupons([bemvindo, pda], 200), []);
});

test("validarCupons recusa mais de 2 cupons", () => {
  const problemas = validarCupons([bemvindo, pda, fretezero], 200);
  assert.equal(problemas[0], "No máximo 2 cupons por pedido.");
});

test("validarCupons recusa cupom vencido", () => {
  const problemas = validarCupons([cupom("VELHO", "fixo", 5, 0, true, passado)], 200);
  assert.match(problemas[0], /vencido/);
});

test("validarCupons exige o subtotal mínimo", () => {
  assert.match(validarCupons([pda], 99.99)[0], /subtotal mínimo/);
  assert.deepEqual(validarCupons([pda], 100), []);
});

test("cupom não cumulativo só vale sozinho", () => {
  assert.deepEqual(validarCupons([fretezero], 200), []);
  assert.match(validarCupons([bemvindo, fretezero], 200)[0], /não é cumulativo/);
});

test("validarCupons devolve todos os problemas de uma vez", () => {
  const ruim = cupom("RUIM", "fixo", 5, 500, true, passado);
  assert.equal(validarCupons([ruim], 200).length, 2);
});
