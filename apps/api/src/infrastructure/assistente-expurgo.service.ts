/**
 * AssistenteExpurgoService — expurgo periódico em lotes (90d chat, 7d propostas
 * encerradas/expiradas, 365d auditoria), respeitando OnModuleDestroy / shutdown hooks.
 */
import { Injectable } from "@nestjs/common";
import type { OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { Conexao } from "../adapters/persistence/conexao.js";

const DIA_MS = 24 * 60 * 60 * 1000;
const INTERVALO_EXPURGO_MS = 6 * 60 * 60 * 1000;
const TAMANHO_LOTE = 500;

export interface ResultadoExpurgo {
  mensagensRemovidas: number;
  propostasRemovidas: number;
  auditoriasRemovidas: number;
}

@Injectable()
export class AssistenteExpurgoService implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private encerrado = false;

  constructor(private readonly conexao: Conexao) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      if (this.encerrado) return;
      this.executarLote().catch((erro: unknown) => {
        console.error("[assistente-expurgo] falha ao executar lote:", erro);
      });
    }, INTERVALO_EXPURGO_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    this.encerrado = true;
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async executarLote(agoraMs = Date.now()): Promise<ResultadoExpurgo> {
    const corteMensagens = new Date(agoraMs - 90 * DIA_MS).toISOString();
    const cortePropostas = new Date(agoraMs - 7 * DIA_MS).toISOString();
    const corteAuditoria = new Date(agoraMs - 365 * DIA_MS).toISOString();

    const msgRes = await this.conexao.query(
      `DELETE FROM ia_mensagem
        WHERE id IN (
          SELECT id
            FROM ia_mensagem
           WHERE criado_em < $1
           ORDER BY id ASC
           LIMIT $2
        )`,
      [corteMensagens, TAMANHO_LOTE],
    );

    if (this.encerrado) {
      return {
        mensagensRemovidas: msgRes.rowCount ?? 0,
        propostasRemovidas: 0,
        auditoriasRemovidas: 0,
      };
    }

    const propRes = await this.conexao.query(
      `DELETE FROM ia_proposta_hitl
        WHERE id IN (
          SELECT id
            FROM ia_proposta_hitl
           WHERE criado_em < $1
             AND status <> 'pendente'
           ORDER BY id ASC
           LIMIT $2
        )`,
      [cortePropostas, TAMANHO_LOTE],
    );

    if (this.encerrado) {
      return {
        mensagensRemovidas: msgRes.rowCount ?? 0,
        propostasRemovidas: propRes.rowCount ?? 0,
        auditoriasRemovidas: 0,
      };
    }

    const audRes = await this.conexao.query(
      `DELETE FROM ia_auditoria
        WHERE id IN (
          SELECT id
            FROM ia_auditoria
           WHERE criado_em < $1
           ORDER BY id ASC
           LIMIT $2
        )`,
      [corteAuditoria, TAMANHO_LOTE],
    );

    return {
      mensagensRemovidas: msgRes.rowCount ?? 0,
      propostasRemovidas: propRes.rowCount ?? 0,
      auditoriasRemovidas: audRes.rowCount ?? 0,
    };
  }
}
