export function criarProdutoController(servico) {
    if(!servico) {
        throw new Error("O serviço de produtos é obrigatório.");
    }

    return {
        // GET /produtos
        async listar(req, res) {
            const produtos = await servico.listar();
            return res.status(200).json(produtos);
        },

        async listarMeus(req, res) {
            return res.status(200).json(await servico.listarMeus(req.usuario.id));
        },

        async buscarMeu(req, res) {
            return res.status(200).json(await servico.buscarMeu(req.params.id, req.usuario.id));
        },

        // GET /produtos/:id
        async buscar(req, res) {
            const produto = await servico.buscar(req.params.id);
            return res.status(200).json(produto);
        },

        // POST /produtos
        async criar(req, res) {
            const produto = await servico.criar(req.body, req.usuario.id);
            return res.status(201).json(produto);
        },

        // PUT /produtos/:id
        async atualizar(req, res) {
            const produto = await servico.atualizar(req.params.id, req.body, req.usuario.id);
            return res.status(200).json(produto);
        },

        // DELETE /produtos/:id
        async excluir(req, res) {
            await servico.excluir(req.params.id, req.usuario.id);
            return res.status(200).json({ message: "Produto excluído com sucesso."});
        }
    };
}
