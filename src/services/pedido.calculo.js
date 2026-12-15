import { FRETE_GRATIS_ACIMA, MAX_CUPONS_POR_PEDIDO, REGIAO_POR_UF, TAXA_FRETE_POR_REGIAO, TETO_DESCONTO_PERCENTUAL, VALOR_POR_UNIDADE_FRETE } from "../config/regras.js";
import { aplicarTaxa, arredondar, formatarReal } from "../models/dinheiro.js";

const soma = (valores) => arredondar(valores.reduce((acc, valor) => acc + valor, 0));
const ESCALA_TAXA = 10000n; // As taxas são armazenadas com quatro casas decimais.

const valorBrutoEmCentavos = ({ unit_price, quantity }) =>
    BigInt(Math.round(unit_price * 100)) * BigInt(quantity);

function calcularEncargo(centavos, taxa) {
    const taxaInteira = BigInt(Math.round(taxa * Number(ESCALA_TAXA)));
    const encargo = (centavos * taxaInteira + ESCALA_TAXA / 2n) / ESCALA_TAXA;
    return Number(encargo) / 100;
}

export function calcularItens(itens) {
    return itens.map((item) => {
        const valorBruto = valorBrutoEmCentavos(item);

        return {
            product_id: item.product_id,
            category_id: item.category_id,
            quantity: item.quantity,
            unit_price: item.unit_price,
            tax_amount: calcularEncargo(valorBruto, item.tax_rate),
            commission_amount: calcularEncargo(valorBruto, item.commission_rate)
        };
    });
}

export function calcularSubtotal(itens) {
    const centavos = itens.reduce((total, item) => total + valorBrutoEmCentavos(item), 0n);
    return Number(centavos) / 100;
}

export function validarCupons(cupons, subtotal, agora = new Date()) {
    const excesso = cupons.length > MAX_CUPONS_POR_PEDIDO ? [`No máximo ${MAX_CUPONS_POR_PEDIDO} cupons por pedido.`] : [];

    const vencidos = cupons.filter((cupom) => !(cupom.expires_at > agora)).map((cupom) => `O cupom ${cupom.code} está vencido.`);

    const abaixoDoMinimo =  cupons.filter((cupom) => subtotal < cupom.minimum_value).map((cupom) => `O cupom ${cupom.code} exige subtotal mínimo de ${formatarReal(cupom.minimum_value)}.`);

    const naoCumulativos = cupons.length > 1 ? cupons.filter((cupom) => !cupom.cumulative).map((cupom) =>`O cupom ${cupom.code} não é cumulativo e só pode ser usado sozinho.`) : [];

    return [...excesso, ...vencidos, ...abaixoDoMinimo, ...naoCumulativos];
}

// calcula subtota, desconto, frete, total e tributos do pedido
export function calcularValores({ itens, cupons = [], uf }) {
    const subtotal = calcularSubtotal(itens);

    // definir o teto de descontos
    const teto = aplicarTaxa(subtotal, TETO_DESCONTO_PERCENTUAL);

    const aplicar = (lista, valorDe, jaDescontado) => lista.reduce((acumulado, cupom) => {
        const folga = arredondar(Math.min(teto, subtotal) - acumulado);
        const valor = arredondar(Math.max(0, Math.min(valorDe(cupom), folga)));
        return arredondar(acumulado + valor);
    }, jaDescontado);

    const descontoPercentual = aplicar(
        cupons.filter((cupom) => cupom.type === "percentual"), 
        (cupom) => aplicarTaxa(subtotal, cupom.value / 100),
        0
    );

    const desconto = aplicar(
        cupons.filter((cupom) => cupom.type === "fixo"),
        (cupom) => cupom.value,
        descontoPercentual
    );

    const subtotalComDescontos = arredondar(subtotal - desconto);

    // Frete: taxa da região mais valor por unidade.
    const regiao = REGIAO_POR_UF[uf];

    if(!regiao) {
        throw new Error(`UF sem região de frete: ${uf}.`);
    }

    const unidades = itens.reduce((acc, item) => acc + item.quantity, 0);
    const freteCalculado = unidades ? arredondar(TAXA_FRETE_POR_REGIAO[regiao] + unidades * VALOR_POR_UNIDADE_FRETE) : 0;

    const freteGratis = cupons.some((cupom) => cupom.type === "frete") || subtotalComDescontos >= FRETE_GRATIS_ACIMA;

    const frete = freteGratis ? 0 : freteCalculado;

    return {
        subtotal,
        discount: desconto,
        shipping: frete,
        total: arredondar(subtotalComDescontos + frete),
        taxes: soma(itens.map((item) => item.tax_amount))
    };
}
