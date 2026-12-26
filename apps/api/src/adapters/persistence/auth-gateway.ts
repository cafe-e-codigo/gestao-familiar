/**
 * AuthGatewayPostgres — implementação PostgreSQL da porta de autenticação.
 * - Argon2id (OWASP Password Storage) — hash FORA da tx (INC-7).
 * - Cookie `sessao` guarda o token BRUTO; no banco só o SHA-256.
 * - TTL 7 dias + limpeza lazy no login.
 */
import { createHash, randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import { JaConfiguradoError } from "../../application/index.js";
import type { AuthGateway, Clock } from "../../application/index.js";
import type { Conexao } from "./conexao.js";
import { ehDuplicado } from "./erros-postgres.js";

/** Sessão expira em 7 dias. */
export const TTL_SESSAO_DIAS = 7;

/** OWASP Password Storage Cheat Sheet: Argon2id m=19456 KiB, t=2, p=1. */
const OPCOES_ARGON2 = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

/** Hash fictício Argon2id para mitigar timing side-channel quando usuário não existe. */
const HASH_DUMMY_ARGON2 =
  "$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

const sha256hex = (valor: string): string =>
  createHash("sha256").update(valor).digest("hex");

export class AuthGatewayPostgres implements AuthGateway {
  constructor(
    private readonly conexao: Conexao,
    private readonly relogio: Clock,
  ) {}

  async configurado(): Promise<boolean> {
    const res = await this.conexao.query<{ n: number }>(
      "SELECT COUNT(*)::int AS n FROM usuario",
    );
    return Number(res.rows[0]?.n ?? 0) > 0;
  }

  async criarUsuarioComCategorias(
    nome: string,
    senha: string,
    categorias: readonly string[],
  ): Promise<number> {
    const senhaHash = await hash(senha, OPCOES_ARGON2);
    const agora = this.relogio.agora();

    try {
      return await this.conexao.transacao(async (client) => {
        await client.query("LOCK TABLE usuario IN EXCLUSIVE MODE");
        const existe = await client.query<{ n: number }>(
          "SELECT COUNT(*)::int AS n FROM usuario",
        );
        if (Number(existe.rows[0]?.n ?? 0) > 0) {
          throw new JaConfiguradoError();
        }

        const usuario = await client.query<{ id: number }>(
          "INSERT INTO usuario (nome, senha_hash, criado_em, atualizado_em) VALUES ($1, $2, $3, $4) RETURNING id",
          [nome, senhaHash, agora, agora],
        );
        const usuarioId = Number(usuario.rows[0]!.id);

        for (const categoria of categorias) {
          await client.query(
            "INSERT INTO categoria (usuario_id, nome, padrao, criado_em, atualizado_em) VALUES ($1, $2, 1, $3, $4)",
            [usuarioId, categoria, agora, agora],
          );
        }
        return usuarioId;
      });
    } catch (erro) {
      if (ehDuplicado(erro)) throw new JaConfiguradoError();
      throw erro;
    }
  }

  async login(
    usuario: string,
    senha: string,
  ): Promise<{ usuarioId: number; token: string; expiraEm: string } | null> {
    const res = await this.conexao.query<{ id: number; senha_hash: string }>(
      "SELECT id, senha_hash FROM usuario WHERE nome = $1",
      [usuario],
    );
    const row = res.rows[0];
    if (row === undefined) {
      try {
        await verify(HASH_DUMMY_ARGON2, senha, OPCOES_ARGON2);
      } catch {
        // tempo constante aproximado mesmo sem registro
      }
      return null;
    }

    const confere = await verify(row.senha_hash, senha, OPCOES_ARGON2);
    if (!confere) return null;

    const agora = this.relogio.agora();
    await this.conexao.query("DELETE FROM sessao WHERE expira_em < $1", [agora]);

    const token = randomBytes(32).toString("base64url");
    const expiraEm = new Date(
      Date.parse(agora) + TTL_SESSAO_DIAS * 24 * 60 * 60 * 1000,
    ).toISOString();

    await this.conexao.query(
      "INSERT INTO sessao (token_hash, usuario_id, criado_em, expira_em) VALUES ($1, $2, $3, $4)",
      [sha256hex(token), row.id, agora, expiraEm],
    );

    return { usuarioId: Number(row.id), token, expiraEm };
  }

  async sessao(token: string): Promise<{ usuarioId: number } | null> {
    const tokenHash = sha256hex(token);
    const res = await this.conexao.query<{ usuario_id: number; expira_em: string }>(
      "SELECT usuario_id, expira_em FROM sessao WHERE token_hash = $1",
      [tokenHash],
    );
    const row = res.rows[0];
    if (row === undefined) return null;

    if (row.expira_em < this.relogio.agora()) {
      await this.conexao.query("DELETE FROM sessao WHERE token_hash = $1", [tokenHash]);
      return null;
    }
    return { usuarioId: Number(row.usuario_id) };
  }

  async logout(token: string): Promise<void> {
    await this.conexao.query("DELETE FROM sessao WHERE token_hash = $1", [sha256hex(token)]);
  }
}
