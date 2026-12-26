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
  UseGuards,
} from "@nestjs/common";
import {
  criarConversaBodySchema,
  enviarMensagemSchema,
  idParamSchema,
} from "orcamento-familiar-contracts";
import type {
  CancelarPropostaResposta,
  ConfirmarPropostaResposta,
  ConversaDetalhe,
  ConversaResumo,
  EnviarMensagem,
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
import { AtorParam, ZodBody, ZodParam } from "../validacao.js";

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
    const turno = await this.casos.enviarMensagem(ator, params.id, body.conteudo);
    return {
      conversa: paraConversaDto(turno.conversa),
      mensagemUsuario: paraMensagemDto(turno.mensagemUsuario),
      mensagemAssistente: paraMensagemDto(turno.mensagemAssistente),
      propostas: turno.propostas.map(paraPropostaDto),
    };
  }

  @Post("propostas/:id/confirmar")
  @HttpCode(200)
  async confirmarProposta(
    @AtorParam() ator: Ator,
    @ZodParam(idParamSchema) params: { id: number },
  ): Promise<ConfirmarPropostaResposta> {
    const res = await this.casos.confirmarProposta(ator, params.id);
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
