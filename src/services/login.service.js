import { loginSchema } from "../schemas/auth.schema.js";
import { verificarSenha } from "./senha.service.js";
import { gerarTokenAcesso } from "./token.service.js";

// Hash bcrypt fictício, com custo 12.
// Não é uma credencial real e não pertence a nenhum usuário.
// Mantém a comparação bcrypt mesmo quando o usuário
// não existe ou não possui um hash válido.
export const HASH_FICTICIO =
  "$2b$12$fhJDL7UIk4aOMv5G/ba71O2Cy7OtGqs2TkO5OHWuByffajaGl9XQ6";

export class ErroLogin extends Error {
  constructor(mensagem, status = 401) {
    super(mensagem);
    this.name = "ErroLogin";
    this.status = status;
  }
}

// Recebe a função de consulta ao banco por dependência.
export function criarServicoLogin({ buscarPorEmail }) {
  if (typeof buscarPorEmail !== "function") {
    throw new Error(
      "A função buscarPorEmail é obrigatória."
    );
  }

  return async function realizarLogin(credenciais) {
    // 1. Validar e normalizar os dados.
    const validacao = loginSchema.safeParse(credenciais);

    if (!validacao.success) {
      throw new ErroLogin(
        "Dados de login inválidos.",
        400
      );
    }

    const { email, senha } = validacao.data;

    // 2. Consultar o usuário.
    const usuario = await buscarPorEmail(email);

    // 3. Verificar se existe um hash bcrypt real.
    // Não aceita hash ausente, vazio, malformado
    // ou igual ao hash fictício.
    const possuiHashReal =
      typeof usuario?.password_hash === "string" &&
      /^\$2[aby]\$(0[4-9]|[12]\d|3[01])\$[./A-Za-z0-9]{53}$/.test(
        usuario.password_hash
      ) &&
      usuario.password_hash !== HASH_FICTICIO;

    // 4. Utilizar hash real ou fictício.
    // A comparação acontece mesmo quando não
    // existe usuário ou hash real.
    const hashParaComparar = possuiHashReal
      ? usuario.password_hash
      : HASH_FICTICIO;

    let senhaCorreta = false;

    try {
      senhaCorreta = await verificarSenha(
        senha,
        hashParaComparar
      );
    } catch {
      senhaCorreta = false;
    }

    // 5. Impedir autenticação sem conta,
    // hash real e senha correta.
    // Todos esses casos retornam o mesmo HTTP 401.
    if (!usuario || !possuiHashReal || !senhaCorreta) {
      throw new ErroLogin(
        "E-mail ou senha inválidos.",
        401
      );
    }

    // 6. Gerar JWT somente após autenticação válida.
    const token = gerarTokenAcesso({
      id: usuario.id,
      papel: usuario.role
    });

    // 7. Nunca devolver senha ou hash na resposta.
    return {
      token,
      usuario: {
        id: usuario.id,
        email: usuario.email,
        papel: usuario.role
      }
    };
  };
}