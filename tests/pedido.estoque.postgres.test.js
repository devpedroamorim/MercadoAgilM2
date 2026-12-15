import assert from "node:assert/strict";
import { test } from "node:test";
import { Router } from "express";
import { criarModuloPedido } from "../src/factories/pedido.factory.js";
import { criarModuloProduto } from "../src/factories/produto.factory.js";
import { gerarTokenAcesso } from "../src/services/token.service.js";
import { prepararAmbientePostgres, urlTeste } from "./helpers/ambiente-postgres.js";

test("Issue #10: confirmação e cancelamento com estoque em PostgreSQL", {
  skip: !urlTeste && "Configure PEDIDOS_TEST_DATABASE_URL para habilitar o teste com banco real.",
  timeout: 60000,
}, async (t) => {
  const { chamar, dados, dependencias, esperarLock, token, usuarios } =
    await prepararAmbientePostgres(t, (modelos) => {
      const pedidos = Router();
      criarModuloPedido(modelos).configurarRotas(pedidos);
      const produtos = Router();
      criarModuloProduto(modelos).configurarRotas(produtos);
      return { pedidos, produtos };
    });
  const { sequelize } = dependencias;
  const usuarioCliente = usuarios.find(({ role }) => role === "cliente");
  const cliente = token("cliente");
  const trava = 8137029;
  const limiteEstoque = 2_147_483_647;

  await dados.query(`
    CREATE FUNCTION teste_esperar_pedido() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN PERFORM pg_advisory_xact_lock(${trava}); RETURN NEW; END $$`);
  await dados.query(`
    CREATE FUNCTION teste_falhar_pedido() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'Falha simulada na atualização do pedido'; END $$`);

  // Os cenários da Issue #10 partem de pedidos abertos preparados no banco.
  // Assim só dependem das rotas de confirmar e cancelar.
  const { Customer, Product, Order, OrderItem, Coupon, OrderCoupon } = dependencias;
  const { id: customerId } = await Customer.findOne({ where: { user_id: usuarioCliente.id } });
  const catalogo = await Product.findAll({
    where: { name: ["Mouse", "Livro de JavaScript", "Fone Bluetooth"] },
  });
  const mouse = catalogo.find(({ name }) => name === "Mouse");
  const livro = catalogo.find(({ name }) => name === "Livro de JavaScript");
  const fone = catalogo.find(({ name }) => name === "Fone Bluetooth");

  const definirEstoque = (produto, stock) => Product.update({ stock }, { where: { id: produto.id } });
  const estoque = async (produto) => (await Product.findByPk(produto.id)).stock;
  const saldosEVersoes = (...produtos) => Product.findAll({
    attributes: ["id", "stock", "version"],
    where: { id: produtos.map(({ id }) => id) },
    order: [["id", "ASC"]],
    raw: true,
  });
  const statusPedido = async (pedido) => (await Order.findByPk(pedido.id)).status;
  const confirmar = (pedido, status) =>
    chamar("POST", `/pedidos/${pedido.id}/confirmar`, cliente, undefined, status);
  const cancelar = (pedido, status) =>
    chamar("POST", `/pedidos/${pedido.id}/cancelar`, cliente, undefined, status);

  async function prepararPedido(itens) {
    return sequelize.transaction(async (transaction) => {
      const registro = await Order.create({ customer_id: customerId }, { transaction });
      await OrderItem.bulkCreate(itens.map(({ produto, quantity = 1, tax = 0, commission = 0 }) => ({
        order_id: registro.id,
        product_id: produto.id,
        category_id: produto.category_id,
        unit_price: produto.price,
        quantity,
        tax_amount: tax,
        commission_amount: commission,
      })), { transaction });
      return registro;
    });
  }

  await t.test("confirma o pedido de aceite a partir dos itens históricos", async () => {
    await definirEstoque(mouse, 1);
    await definirEstoque(livro, 1);
    const registro = await prepararPedido([
      { produto: mouse, tax: 14.4, commission: 9.6 },
      { produto: livro, commission: 12 },
    ]);
    const aplicados = await Coupon.findAll({ where: { code: ["BEMVINDO10", "PDA15"] } });
    await OrderCoupon.bulkCreate(aplicados.map(({ id }) => ({ order_id: registro.id, coupon_id: id })));

    const { data } = await confirmar(registro, 200);
    assert.deepEqual([data.status, data.total, data.shipping, data.taxes], ["confirmado", 193, 28, 14.4]);
    assert.deepEqual(await Promise.all([estoque(mouse), estoque(livro)]), [0, 0]);
  });

  await t.test("confirma e cancela um pedido criado pelas rotas da main", async () => {
    await Promise.all([definirEstoque(mouse, 1), definirEstoque(livro, 1)]);
    const { data: registro } = await chamar("POST", "/pedidos", cliente, {
      items: [mouse, livro].map(({ id }) => ({ product_id: id, quantity: 1 })),
    }, 201);
    for (const code of ["BEMVINDO10", "PDA15"]) {
      await chamar("POST", `/pedidos/${registro.id}/cupons`, cliente, { code }, 200);
    }

    const { data: confirmado } = await confirmar(registro, 200);
    assert.deepEqual([confirmado.total, confirmado.shipping, confirmado.taxes], [193, 28, 14.4]);
    assert.deepEqual(await Promise.all([estoque(mouse), estoque(livro)]), [0, 0]);
    await cancelar(registro, 200);
    const { data: cancelado } = await chamar("GET", `/pedidos/${registro.id}`, cliente, undefined, 200);
    assert.deepEqual([cancelado.status, cancelado.total, cancelado.shipping, cancelado.taxes],
      ["cancelado", 193, 28, 14.4]);
    assert.deepEqual(await Promise.all([estoque(mouse), estoque(livro)]), [1, 1]);
  });

  await t.test("desconto de 5% sobre R$ 80,30 preserva os centavos da aplicação à confirmação", async () => {
    const produto = await Product.create({
      seller_id: mouse.seller_id, category_id: mouse.category_id,
      name: "Produto de R$ 80,30", price: 80.30, stock: 1,
    });
    const cupom = await Coupon.create({
      code: "CINCO", type: "percentual", value: 5, expires_at: new Date("2099-12-31"),
    });
    const { data: pedido } = await chamar("POST", "/pedidos", cliente, {
      items: [{ product_id: produto.id, quantity: 1 }],
    }, 201);

    const rota = `/pedidos/${pedido.id}`;
    const { data: aplicado } = await chamar("POST", rota + "/cupons", cliente, { code: cupom.code }, 200);
    const { data: aberto } = await chamar("GET", rota, cliente, undefined, 200);
    const { data: confirmado } = await confirmar(pedido, 200);
    const { data: persistido } = await chamar("GET", rota, cliente, undefined, 200);

    assert.equal(aberto.status, "aberto");
    assert.equal(persistido.status, "confirmado");
    for (const detalhe of [aplicado, aberto, confirmado, persistido]) {
      assert.equal(detalhe.discount, 4.02);
      assert.equal(detalhe.total, 102.78);
    }
  });

  await t.test("criação rejeita um subtotal acima do limite monetário", async () => {
    const pedidosDoCliente = { where: { customer_id: customerId } };
    const antes = await Order.count(pedidosDoCliente);
    const { data } = await chamar("POST", "/pedidos", cliente, {
      items: [{ product_id: mouse.id, quantity: 100_000_000 }],
    }, 400);

    assert.deepEqual(data.erros, ["O valor do pedido excede o limite permitido."]);
    assert.equal(await Order.count(pedidosDoCliente), antes);
  });

  await t.test("criação rejeita o mesmo produto em dois itens", async () => {
    const pedidosDoCliente = { where: { customer_id: customerId } };
    const antes = await Order.count(pedidosDoCliente);
    const { data } = await chamar("POST", "/pedidos", cliente, {
      items: [
        { product_id: mouse.id, quantity: 1 },
        { product_id: mouse.id, quantity: 2 },
      ],
    }, 400);

    assert.deepEqual(data.erros, ["Não repita o mesmo produto no pedido. Some as quantidades em um único item."]);
    assert.equal(await Order.count(pedidosDoCliente), antes);
  });

  await t.test("PostgreSQL bloqueia a exclusão física de cupom vinculado a um pedido", async () => {
    const pedido = await prepararPedido([{ produto: mouse }]);
    const cupom = await Coupon.findOne({ where: { code: "BEMVINDO10" } });
    const vinculo = { order_id: pedido.id, coupon_id: cupom.id };
    await OrderCoupon.create(vinculo);

    await assert.rejects(
      dados.query("DELETE FROM coupons WHERE id = $1", [cupom.id]),
      (erro) => ["23001", "23503"].includes(erro.code),
    );

    assert.ok(await Coupon.findByPk(cupom.id));
    assert.equal(await OrderCoupon.count({ where: vinculo }), 1);
  });

  await t.test("somente o cliente dono do pedido pode confirmar ou cancelar", async () => {
    await definirEstoque(mouse, 1);
    const registro = await prepararPedido([{ produto: mouse }]);
    const outro = usuarios.find(({ id, role }) => id !== usuarioCliente.id && role === "cliente");
    const outroCliente = gerarTokenAcesso({ id: outro.id, papel: "cliente" });
    for (const operacao of ["confirmar", "cancelar"]) {
      const rota = `/pedidos/${registro.id}/${operacao}`;
      await chamar("POST", rota, undefined, undefined, 401);
      await chamar("POST", rota, token("admin"), undefined, 403);
      await chamar("POST", rota, outroCliente, undefined, 403);
    }
    assert.equal(await statusPedido(registro), "aberto");
    assert.equal(await estoque(mouse), 1);
  });

  await t.test("duas confirmações concorrentes não consomem a mesma unidade", async () => {
    await definirEstoque(mouse, 1);
    const primeiroPedido = await prepararPedido([{ produto: mouse }]);
    const segundoPedido = await prepararPedido([{ produto: mouse }]);
    await dados.query(`
      CREATE TRIGGER teste_esperar_confirmacao BEFORE UPDATE ON orders FOR EACH ROW
      WHEN (OLD.id = ${primeiroPedido.id} AND NEW.status = 'confirmado')
      EXECUTE FUNCTION teste_esperar_pedido()`);
    const confirmacoes = [];
    let resultados;
    await dados.query("SELECT pg_advisory_lock($1)", [trava]);
    try {
      confirmacoes.push(confirmar(primeiroPedido));
      await esperarLock(`SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND objid = ${trava} AND NOT granted`);
      confirmacoes.push(confirmar(segundoPedido));
      await esperarLock(`SELECT 1 FROM pg_stat_activity WHERE datname = current_database()
        AND wait_event_type = 'Lock' AND query LIKE '%products%FOR UPDATE%'`);
    } finally {
      await dados.query("SELECT pg_advisory_unlock($1)", [trava]);
      resultados = await Promise.all(confirmacoes);
    }
    assert.deepEqual(resultados.map(({ status }) => status), [200, 409]);
    assert.equal(await statusPedido(primeiroPedido), "confirmado");
    assert.equal(await statusPedido(segundoPedido), "aberto");
    assert.equal(await estoque(mouse), 0);
  });

  await t.test("cancelamentos concorrentes devolvem o estoque uma vez", async () => {
    await definirEstoque(mouse, 1);
    const registro = await prepararPedido([{ produto: mouse }]);
    await confirmar(registro, 200);
    const resultados = await Promise.all([cancelar(registro), cancelar(registro)]);
    assert.deepEqual(resultados.map(({ status }) => status).sort(), [200, 409]);
    assert.equal(await statusPedido(registro), "cancelado");
    assert.equal(await estoque(mouse), 1);

    const aberto = await prepararPedido([{ produto: mouse }]);
    await cancelar(aberto, 200);
    assert.equal(await statusPedido(aberto), "cancelado");
    assert.equal(await estoque(mouse), 1);
  });

  await t.test("cancelamento preserva a reposição feita pelo vendedor após a confirmação", async () => {
    const vendedor = await dependencias.Seller.findByPk(mouse.seller_id);
    const acesso = gerarTokenAcesso({ id: vendedor.user_id, papel: "vendedor" });
    const rota = `/produtos/${mouse.id}`;
    for (const quantidade of [1, 3]) {
      await definirEstoque(mouse, 5);
      const registro = await prepararPedido([{ produto: mouse }]);
      await confirmar(registro, 200);
      const { data: atual } = await chamar("GET", rota, null, undefined, 200);
      assert.equal(atual.stock, 4);
      await chamar("PUT", rota, acesso, {
        name: atual.name, price: Number(atual.price), category_id: atual.category_id,
        stock: atual.stock + quantidade, version: atual.version,
      }, 200);
      assert.equal(await estoque(mouse), 4 + quantidade);
      await cancelar(registro, 200);
      assert.equal(await estoque(mouse), 5 + quantidade);
      await cancelar(registro, 409);
      assert.equal(await estoque(mouse), 5 + quantidade);
    }
  });

  await t.test("devolução acima do limite preserva o pedido e todos os saldos até nova tentativa", async () => {
    await Promise.all([definirEstoque(mouse, 3), definirEstoque(livro, 2)]);
    const { data: pedido } = await chamar("POST", "/pedidos", cliente, {
      items: [{ product_id: mouse.id, quantity: 1 }, { product_id: livro.id, quantity: 2 }],
    }, 201);
    await confirmar(pedido, 200);

    const vendedor = await dependencias.Seller.findByPk(livro.seller_id);
    const acesso = gerarTokenAcesso({ id: vendedor.user_id, papel: "vendedor" });
    const rota = `/produtos/${livro.id}`;
    const repor = async (stock) => {
      const { data: atual } = await chamar("GET", rota, null, undefined, 200);
      await chamar("PUT", rota, acesso, {
        name: atual.name, price: Number(atual.price), category_id: atual.category_id,
        stock, version: atual.version,
      }, 200);
    };
    await repor(limiteEstoque - 1);
    const antes = await saldosEVersoes(mouse, livro);
    const resposta = await cancelar(pedido);
    assert.deepEqual(await saldosEVersoes(mouse, livro), antes);
    assert.equal(await statusPedido(pedido), "confirmado");
    assert.deepEqual(await Promise.all([estoque(mouse), estoque(livro)]), [2, limiteEstoque - 1]);
    assert.equal(resposta.status, 409);
    assert.deepEqual(resposta.data, {
      erros: ["A devolução de Livro de JavaScript ultrapassaria o limite de estoque de 2147483647 unidades."],
    });

    await repor(limiteEstoque - 2);
    await cancelar(pedido, 200);
    assert.equal(await statusPedido(pedido), "cancelado");
    await cancelar(pedido, 409);
    assert.deepEqual(await Promise.all([estoque(mouse), estoque(livro)]), [3, limiteEstoque]);
  });

  // Pausa a primeira transação antes de gravar o status e verifica que a segunda
  // realmente esperou pelo pedido ou pelo produto, sem depender de temporizadores.
  async function disputar(registro, primeira, segunda, tabela = "orders") {
    await dados.query(`
      CREATE TRIGGER teste_disputa_${registro.id} BEFORE UPDATE ON orders FOR EACH ROW
      WHEN (OLD.id = ${registro.id})
      EXECUTE FUNCTION teste_esperar_pedido()`);
    const chamadas = [];
    let respostas;
    await dados.query("SELECT pg_advisory_lock($1)", [trava]);
    try {
      chamadas.push(primeira());
      await esperarLock(`SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND objid = ${trava} AND NOT granted`);
      chamadas.push(segunda());
      await esperarLock(`SELECT 1 FROM pg_stat_activity WHERE datname = current_database()
        AND wait_event_type = 'Lock' AND query LIKE '%${tabela}%FOR UPDATE%'`);
    } finally {
      await dados.query("SELECT pg_advisory_unlock($1)", [trava]);
      respostas = await Promise.all(chamadas);
    }
    return respostas.map(({ status }) => status);
  }

  await t.test("cancelamento aguarda a confirmação em curso e devolve apenas a baixa feita", async () => {
    await definirEstoque(mouse, 5);
    const registro = await prepararPedido([{ produto: mouse }]);
    const respostas = await disputar(registro, () => confirmar(registro), () => cancelar(registro));
    assert.deepEqual(respostas, [200, 200]);
    assert.equal(await statusPedido(registro), "cancelado");
    assert.equal(await estoque(mouse), 5);
  });

  await t.test("confirmação aguarda o cancelamento do pedido aberto e não baixa estoque", async () => {
    await definirEstoque(mouse, 5);
    const registro = await prepararPedido([{ produto: mouse }]);
    const respostas = await disputar(registro, () => cancelar(registro), () => confirmar(registro));
    assert.deepEqual(respostas, [200, 409]);
    assert.equal(await statusPedido(registro), "cancelado");
    assert.equal(await estoque(mouse), 5);
  });

  await t.test("duas confirmações do mesmo pedido só baixam a quantidade uma vez", async () => {
    await definirEstoque(mouse, 5);
    const registro = await prepararPedido([{ produto: mouse, quantity: 2 }]);
    const respostas = await disputar(registro, () => confirmar(registro), () => confirmar(registro));
    assert.deepEqual(respostas, [200, 409]);
    assert.equal(await statusPedido(registro), "confirmado");
    assert.equal(await estoque(mouse), 3);
  });

  await t.test("outro pedido pode consumir a unidade devolvida pelo cancelamento concorrente", async () => {
    await definirEstoque(mouse, 1);
    const anterior = await prepararPedido([{ produto: mouse }]);
    const novo = await prepararPedido([{ produto: mouse }]);
    await confirmar(anterior, 200);
    assert.equal(await estoque(mouse), 0);
    const respostas = await disputar(anterior, () => cancelar(anterior), () => confirmar(novo), "products");
    assert.deepEqual(respostas, [200, 200]);
    assert.equal(await statusPedido(anterior), "cancelado");
    assert.equal(await statusPedido(novo), "confirmado");
    assert.equal(await estoque(mouse), 0);
  });

  await t.test("cancelamentos de pedidos distintos disputam a última unidade até o limite de estoque", async () => {
    await definirEstoque(mouse, 2);
    const primeiro = await prepararPedido([{ produto: mouse }]);
    const segundo = await prepararPedido([{ produto: mouse }]);
    await confirmar(primeiro, 200);
    await confirmar(segundo, 200);
    await definirEstoque(mouse, limiteEstoque - 1);

    const respostas = await disputar(primeiro, () => cancelar(primeiro), () => cancelar(segundo), "products");
    assert.deepEqual(respostas, [200, 409]);
    assert.equal(await statusPedido(primeiro), "cancelado");
    assert.equal(await statusPedido(segundo), "confirmado");
    assert.equal(await estoque(mouse), limiteEstoque);
  });

  await t.test("falta de vários itens mantém o estoque e o pedido aberto", async () => {
    await Promise.all([definirEstoque(mouse, 1), definirEstoque(livro, 0), definirEstoque(fone, 2)]);
    const antes = await saldosEVersoes(mouse, livro, fone);
    const registro = await prepararPedido([
      { produto: mouse, quantity: 3 },
      { produto: livro, quantity: 2 },
      { produto: fone, quantity: 1 },
    ]);
    const { data } = await confirmar(registro, 409);
    assert.equal(data.erros.length, 2);
    assert.deepEqual(new Set(data.erros), new Set([
      "Estoque insuficiente: Mouse (pedido 3, disponível 1)",
      "Estoque insuficiente: Livro de JavaScript (pedido 2, disponível 0)",
    ]));
    assert.equal(await statusPedido(registro), "aberto");
    assert.deepEqual(await Promise.all([estoque(mouse), estoque(livro), estoque(fone)]), [1, 0, 2]);
    assert.deepEqual(await saldosEVersoes(mouse, livro, fone), antes);
  });

  await t.test("falha na atualização do pedido reverte toda a baixa", async () => {
    await Promise.all([definirEstoque(mouse, 2), definirEstoque(livro, 2)]);
    const antes = await saldosEVersoes(mouse, livro);
    const registro = await prepararPedido([{ produto: mouse }, { produto: livro }]);
    await dados.query(`
      CREATE TRIGGER teste_falhar_confirmacao BEFORE UPDATE ON orders FOR EACH ROW
      WHEN (OLD.id = ${registro.id} AND NEW.status = 'confirmado')
      EXECUTE FUNCTION teste_falhar_pedido()`);
    await confirmar(registro, 500);
    assert.equal(await statusPedido(registro), "aberto");
    assert.deepEqual(await Promise.all([estoque(mouse), estoque(livro)]), [2, 2]);
    assert.deepEqual(await saldosEVersoes(mouse, livro), antes);
  });

  await t.test("falha no cancelamento reverte a devolução de todos os itens", async () => {
    await Promise.all([definirEstoque(mouse, 3), definirEstoque(livro, 2)]);
    const registro = await prepararPedido([{ produto: mouse, quantity: 2 }, { produto: livro }]);
    await confirmar(registro, 200);
    assert.deepEqual(await Promise.all([estoque(mouse), estoque(livro)]), [1, 1]);
    const antes = await saldosEVersoes(mouse, livro);

    await dados.query(`
      CREATE TRIGGER teste_falhar_cancelamento BEFORE UPDATE ON orders FOR EACH ROW
      WHEN (OLD.id = ${registro.id} AND NEW.status = 'cancelado')
      EXECUTE FUNCTION teste_falhar_pedido()`);
    try {
      await cancelar(registro, 500);
      assert.equal(await statusPedido(registro), "confirmado");
      assert.deepEqual(await Promise.all([estoque(mouse), estoque(livro)]), [1, 1]);
      assert.deepEqual(await saldosEVersoes(mouse, livro), antes);
    } finally {
      await dados.query("DROP TRIGGER teste_falhar_cancelamento ON orders");
    }

    await cancelar(registro, 200);
    assert.equal(await statusPedido(registro), "cancelado");
    assert.deepEqual(await Promise.all([estoque(mouse), estoque(livro)]), [3, 2]);
  });

  await t.test("cupom vencido impede a confirmação sem baixar estoque", async () => {
    await definirEstoque(mouse, 1);
    const registro = await prepararPedido([{ produto: mouse }]);
    const expirado = await Coupon.create({
      code: "TESTE-VENCIDO",
      type: "fixo",
      value: 10,
      expires_at: new Date("2000-01-01T00:00:00Z"),
    });
    await OrderCoupon.create({ order_id: registro.id, coupon_id: expirado.id });

    const { data } = await confirmar(registro, 409);
    assert.deepEqual(data.erros, ["O cupom TESTE-VENCIDO está vencido."]);
    assert.equal(await statusPedido(registro), "aberto");
    assert.equal(await estoque(mouse), 1);
  });
});
