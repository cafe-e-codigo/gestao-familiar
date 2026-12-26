/**
 * AssistenteController — borda HTTP do Assistente de IA & Radar (/api/assistente/*).
 * Alinhado com scripts/openapi-generate.ts e regra ESLint @ZodBody/@ZodParam.
 */
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Post,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import {
  confirmarPropostaBodySchema,
  criarConversaBodySchema,
  enviarMensagemSchema,
  idParamSchema,
} from "orcamento-familiar-contracts";
import type {
  CancelarPropostaResposta,
  ConfirmarPropostaBody,
  ConfirmarPropostaResposta,
  ConversaDetalhe,
  ConversaResumo,
  EnviarMensagem,
  EventoAssistenteStream,
  MensagemIa as MensagemIaDto,
  PropostaHitl as PropostaHitlDto,
  RadarResposta,
  TurnoAssistenteResposta,
} from "orcamento-familiar-contracts";
import { AssistenteCasos } from "../../../application/index.js";
import type {
  Ator,
  ConversaIa,
  MensagemIa,
  PropostaHitl,
} from "../../../application/index.js";
import { AssistenteSegurancaGuard } from "../assistente-seguranca.guard.js";
import {
  formatarExcecaoParaLog,
  traduzirParaProblem,
} from "../exception-filter.js";
import { AtorParam, ZodBody, ZodBodyOpcional, ZodParam } from "../validacao.js";

const paraConversaDto = (c: ConversaIa): ConversaResumo => ({
  id: c.id,
  titulo: c.titulo,
  criadoEm: c.criadoEm,
  atualizadoEm: c.atualizadoEm,
});

const paraMensagemDto = (m: MensagemIa): MensagemIaDto => ({
  id: m.id,
  conversaId: m.conversaId,
  papel: m.papel,
  conteudo: m.conteudo,
  modelo: m.modelo,
  tokensEntrada: m.tokensEntrada,
  tokensSaida: m.tokensSaida,
  custoEstimadoCentavos: m.custoEstimadoCentavos,
  latenciaMs: m.latenciaMs,
  criadoEm: m.criadoEm,
});

const paraPropostaDto = (p: PropostaHitl): PropostaHitlDto => ({
  id: p.id,
  conversaId: p.conversaId,
  acao: p.acao,
  payloadSnapshot: p.payloadSnapshot,
  payloadHash: p.payloadHash,
  resumoLegivel: p.resumoLegivel,
  destaqueAtencao: p.destaqueAtencao,
  status: p.status,
  chaveIdempotencia: p.chaveIdempotencia,
  expiraEm: p.expiraEm,
  executadaEm: p.executadaEm,
  criadoEm: p.criadoEm,
});

const paraTurnoDto = (turno: {
  conversa: ConversaIa;
  mensagemUsuario: MensagemIa;
  mensagemAssistente: MensagemIa;
  propostas: PropostaHitl[];
}): TurnoAssistenteResposta => ({
  conversa: paraConversaDto(turno.conversa),
  mensagemUsuario: paraMensagemDto(turno.mensagemUsuario),
  mensagemAssistente: paraMensagemDto(turno.mensagemAssistente),
  propostas: turno.propostas.map(paraPropostaDto),
});

@Controller("assistente")
@UseGuards(AssistenteSegurancaGuard)
export class AssistenteController {
  constructor(private readonly casos: AssistenteCasos) {}

  @Get("radar")
  async radar(@AtorParam() ator: Ator): Promise<RadarResposta> {
    return this.casos.radar(ator);
  }

  @Get("conversas")
  async listarConversas(@AtorParam() ator: Ator): Promise<{ itens: ConversaResumo[] }> {
    const conversas = await this.casos.listarConversas(ator);
    return { itens: conversas.map(paraConversaDto) };
  }

  @Post("conversas")
  async criarConversa(
    @AtorParam() ator: Ator,
    @ZodBody(criarConversaBodySchema) body: { titulo?: string },
  ): Promise<ConversaResumo> {
    const conversa = await this.casos.criarConversa(ator, body.titulo);
    return paraConversaDto(conversa);
  }

  @Get("conversas/:id")
  async obterConversa(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
  ): Promise<ConversaDetalhe> {
    const detalhe = await this.casos.obterConversa(ator, params.id);
    return {
      conversa: paraConversaDto(detalhe.conversa),
      mensagens: detalhe.mensagens.map(paraMensagemDto),
      propostas: detalhe.propostas.map(paraPropostaDto),
    };
  }

  @Delete("conversas/:id")
  @HttpCode(204)
  async removerConversa(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
  ): Promise<void> {
    await this.casos.removerConversa(ator, params.id);
  }

  @Post("conversas/:id/mensagens")
  @HttpCode(200)
  async enviarMensagem(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
    @ZodBody(enviarMensagemSchema) body: EnviarMensagem,
  ): Promise<TurnoAssistenteResposta> {
    const turno = await this.casos.enviarMensagem(
      ator,
      params.id,
      body.conteudo,
      body.contexto,
    );
    return paraTurnoDto(turno);
  }

  @Post("conversas/:id/mensagens/stream")
  @HttpCode(200)
  async enviarMensagemStream(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
    @ZodBody(enviarMensagemSchema) body: EnviarMensagem,
    @Res() resposta: Response,
  ): Promise<void> {
    resposta.status(200);
    resposta.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
    resposta.setHeader("Cache-Control", "no-cache");
    resposta.setHeader("X-Accel-Buffering", "no");

    let encerrado = false;
    const escrever = (evento: EventoAssistenteStream): void => {
      if (encerrado || resposta.writableEnded || resposta.destroyed) return;
      resposta.write(`${JSON.stringify(evento)}\n`);
    };

    try {
      const turno = await this.casos.enviarMensagem(
        ator,
        params.id,
        body.conteudo,
        body.contexto,
        (progresso) => {
          escrever({ tipo: "progresso", ...progresso });
        },
      );
      escrever({ tipo: "final", turno: paraTurnoDto(turno) });
    } catch (erro) {
      const problem = traduzirParaProblem(
        erro,
        `/api/assistente/conversas/${params.id}/mensagens/stream`,
      );
      if (problem.status >= 500) {
        console.error("[erro-5xx-stream]", formatarExcecaoParaLog(erro));
      }
      escrever({
        tipo: "erro",
        status: problem.status,
        detail: problem.detail ?? null,
        code: problem.code ?? null,
        ...(problem.errors !== undefined ? { errosCampo: problem.errors } : {}),
      });
    } finally {
      encerrado = true;
      if (!resposta.writableEnded) {
        resposta.end();
      }
    }
  }

  @Post("propostas/:id/confirmar")
  @HttpCode(200)
  async confirmarProposta(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
    @ZodBodyOpcional(confirmarPropostaBodySchema) body: ConfirmarPropostaBody,
  ): Promise<ConfirmarPropostaResposta> {
    const res = await this.casos.confirmarProposta(ator, params.id, body.payload);
    return {
      proposta: paraPropostaDto(res.proposta),
      resultado: res.resultado,
    };
  }

  @Post("propostas/:id/cancelar")
  @HttpCode(200)
  async cancelarProposta(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
  ): Promise<CancelarPropostaResposta> {
    const proposta = await this.casos.cancelarProposta(ator, params.id);
    return {
      proposta: paraPropostaDto(proposta),
    };
  }
}
