/**
 * Auth — SPEC-TECH Seção II §9 + SPEC-PROD R8 + SPEC-UI §2.5/§7.
 *
 * Lacuna de contrato resolvida por composição (R8 × SPEC-UI §2.5 × DDL 0001,
 * 29/09/2026, orquestrador): primeiro-acesso = `{senha}` LITERAL; o servidor
 * grava `usuario.nome = NOME_USUARIO_PADRAO` (constante nomeada no domínio);
 * login = `{usuario, senha}` e valida `usuario` contra o VALOR LIDO do registro
 * (sem literal duplicado; pronto para R9 multiusuário).
 */
import { z } from "zod";

/** Política de senha (OWASP Password Storage Cheat Sheet — mínimo 8; vazia sempre recusada). */
const senhaSchema = z
  .string()
  .min(8, "a senha precisa de pelo menos 8 caracteres")
  .max(128)
  .regex(/\S/, "a senha não pode conter apenas espaços");

/** `GET /auth/status` → público (veredito Spidey→Stark A4). */
export const authStatusSchema = z.object({
  configurado: z.boolean(),
});

/** `POST /auth/primeiro-acesso` → público, one-shot (SPEC-PROD R8:99 — corpo literal). */
export const primeiroAcessoSchema = z
  .object({
    senha: senhaSchema,
  })
  .strict();

/** `POST /auth/login` → público (SPEC-UI §2.5:114 "usuário + senha"). */
export const loginSchema = z
  .object({
    usuario: z.string().min(1).max(80),
    senha: z.string().min(1).max(128),
  })
  .strict();

/** `GET /auth/sessao` → 200 com sessão válida; 401 sem sessão (§8, semântica do Spidey (b)). */
export const sessaoSchema = z.object({
  autenticado: z.literal(true),
});

export type AuthStatus = z.infer<typeof authStatusSchema>;
export type PrimeiroAcesso = z.infer<typeof primeiroAcessoSchema>;
export type Login = z.infer<typeof loginSchema>;
export type Sessao = z.infer<typeof sessaoSchema>;
