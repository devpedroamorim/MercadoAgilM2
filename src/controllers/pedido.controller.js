import { ErroPedido } from "../services/pedido.service.js";

//Erros de regra (ErroPedido) viram a resposta com a lista "erros", qualquer outro erro segue para o middleware global
// Bloco feito para não precisar reescrever o bloco try catch em toda rota
function criarHandler(executar) {
    return async function handler(req, res, next) {
        try {
            return await executar(req, res);
        } catch (erro) {
            if (erro instanceof ErroPedido) {
                return res.status(erro.status).json({ erros: erro.erros });
            }

            return next(erro);
        }
    };
}

export function criarPedidoController(servico) {
    if(!servico) {
        throw new Error("O serviço de pedidos e obrigatório.");
    }

    return {
        // POST /pedidos
        criar: criarHandler(async (req, res) => {
            const pedido = await servico.criar(req.body, req.usuario.id);
            return res.status(201).json(pedido);
        }),

        // GET /pedidos
        listar: criarHandler(async (req, res) => {
            const pedidos = await servico.listar(req.usuario);
            return res.status(200).json(pedidos);
        }),

        // GET /pedidos/:id
        buscar: criarHandler(async (req, res) => {
            const pedido = await servico.buscar(req.params.id, req.usuario);
            return res.status(200).json(pedido);
        }),

        // POST /pedidos/:id/cupons
        aplicarCupom: criarHandler(async (req, res) => {
            const pedido = await servico.aplicarCupom(
                req.params.id, 
                req.body, 
                req.usuario.id
            );
            return res.status(200).json(pedido);
        }),

        // DELETE /pedidos/:id/cupons/:code
        removerCupom: criarHandler(async (req, res) => {
            const pedido = await servico.removerCupom(
                req.params.id, { code: req.params.code }, req.usuario.id
            );
            return res.status(200).json(pedido);
        }),

        confirmar: criarHandler(async (req, res) => {
            return res.status(200).json(await servico.confirmar(req.params.id, req.usuario.id));
        }),

        cancelar: criarHandler(async (req, res) => {
            return res.status(200).json(await servico.cancelar(req.params.id, req.usuario.id));
        })
    };
}

