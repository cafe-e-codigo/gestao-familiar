/**
 * AuthGateway — implementação da porta nº 4 (SPEC-TECH II §5.2: "login/sessão/
 * logout — implementação em http + persistence de sessão"). Fica na camada de
 * persistência porque fala com as tabelas `usuario`/`sessao` (R3 impede o guard
 * de `adapters/auth/` importar este arquivo — o guard conversa pelo caso de uso).
 *
 * - Argon2id (OWASP Password Storage Cheat Sheet) — hash FORA da tx (INC-7).
 * - Cookie `sessao` guarda o token BRUTO; no banco só o SHA-256 (DDL III §2.2).
 * - TTL 7 dias (decisão 29/09): constante nomeada + limpeza lazy no login.
 */
import { createHash, randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import { JaConfiguradoError } from "../../application";
import type { AuthGateway, Clock } from "../../application";
import type { Conexao } from "./conexao";
import { ehDuplicado } from "./erros-sqlite";

/** Sessão expira em 7 dias (R8 "sessão curta" — decisão do usuário 29/09/2026). */
export const TTL_SESSAO_DIAS = 7;

/** OWASP Password Storage Cheat Sheet: Argon2id m=19456 KiB, t=2, p=1. */
const OPCOES_ARGON2 = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

const sha256hex = (valor: string): string =>
  createHash("sha256").update(valor).digest("hex");

export class AuthGatewaySqlite implements AuthGateway {
  constructor(
    private readonly conexao: Conexao,
    private readonly relogio: Clock,
  ) {}

  async configurado(): Promise<boolean> {
    const row = this.conexao.db.prepare("SELECT COUNT(*) AS n FROM usuario").get() as {
      n: number;
    };
    return row.n > 0;
  }

  async criarUsuarioComCategorias(
    nome: string,
    senha: string,
    categorias: readonly string[],
  ): Promise<number> {
    const senhaHash = await hash(senha, OPCOES_ARGON2); // fora da tx (INC-7)
    const agora = this.relogio.agora();
    const db = this.conexao.db;

    const transacao = db.transaction(() => {
      const existe = db.prepare("SELECT COUNT(*) AS n FROM usuario").get() as { n: number };
      if (existe.n > 0) throw new JaConfiguradoError();

      const usuario = db
        .prepare(
          "INSERT INTO usuario (nome, senha_hash, criado_em, atualizado_em) VALUES (?, ?, ?, ?)",
        )
        .run(nome, senhaHash, agora, agora);
      const usuarioId = Number(usuario.lastInsertRowid);

      const inserirCategoria = db.prepare(
        "INSERT INTO categoria (usuario_id, nome, padrao, criado_em, atualizado_em) VALUES (?, ?, 1, ?, ?)",
      );
      for (const categoria of categorias) {
        inserirCategoria.run(usuarioId, categoria, agora, agora);
      }
      return usuarioId;
    });

    try {
      return transacao.immediate(); // serializa corrida de dois browsers (§8)
    } catch (erro) {
      // Corrida perdedora: o INSERT estourou antes do COUNT (ou vice-versa).
      if (ehDuplicado(erro)) throw new JaConfiguradoError();
      throw erro;
    }
  }

  async login(
    usuario: string,
    senha: string,
  ): Promise<{ usuarioId: number; token: string; expiraEm: string } | null> {
    // Compara contra o valor LIDO do registro (lacuna de contrato 29/09: genérico p/ R9).
    const row = this.conexao.db
      .prepare("SELECT id, senha_hash FROM usuario WHERE nome = ?")
      .get(usuario) as { id: number; senha_hash: string } | undefined;
    if (row === undefined) return null;

    const confere = await verify(row.senha_hash, senha, OPCOES_ARGON2);
    if (!confere) return null;

    const db = this.conexao.db;
    const agora = this.relogio.agora();

    // Limpeza lazy das sessões vencidas (TTL — nunca roda cron, §9).
    db.prepare("DELETE FROM sessao WHERE expira_em < ?").run(agora);

    const token = randomBytes(32).toString("base64url");
    const expiraEm = new Date(
      Date.parse(agora) + TTL_SESSAO_DIAS * 24 * 60 * 60 * 1000,
    ).toISOString();

    db.prepare(
      "INSERT INTO sessao (token_hash, usuario_id, criado_em, expira_em) VALUES (?, ?, ?, ?)",
    ).run(sha256hex(token), row.id, agora, expiraEm);

    return { usuarioId: row.id, token, expiraEm };
  }

  async sessao(token: string): Promise<{ usuarioId: number } | null> {
    const tokenHash = sha256hex(token);
    const row = this.conexao.db
      .prepare("SELECT usuario_id, expira_em FROM sessao WHERE token_hash = ?")
      .get(tokenHash) as { usuario_id: number; expira_em: string } | undefined;
    if (row === undefined) return null;

    if (row.expira_em < this.relogio.agora()) {
      // revogação/expiração = apagar a linha (§9)
      this.conexao.db.prepare("DELETE FROM sessao WHERE token_hash = ?").run(tokenHash);
      return null;
    }
    return { usuarioId: row.usuario_id };
  }

  async logout(token: string): Promise<void> {
    this.conexao.db.prepare("DELETE FROM sessao WHERE token_hash = ?").run(sha256hex(token));
  }
}
