/**
 * Testes HTTP de stream do assistente com LLM mockado:
 * pré-recuperação de IGP-M no prompt, chamada da tool correta, aviso claro de
 * série não sincronizada, recusa educada fora do escopo e regra de escopo.
 */
import 'reflect-metadata';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ClockDeSistema } from '../src/adapters/infra/clock.js';
import { Conexao } from '../src/adapters/persistence/conexao.js';
import { SerieMercadoRepositorioPostgres } from '../src/adapters/persistence/investimentos-repositorio.js';
import { AppModule } from '../dist/infrastructure/app.module.js';
import { configurarApp } from '../dist/infrastructure/app.config.js';
import { executarMigracao } from '../src/infrastructure/runner-migracao.js';
import { criarSchemaTeste } from './helpers/pg-test.js';

interface MensagemCorpoLLM {
  role: string;
  content?: string | null;
  tool_call_id?: string;
  name?: string;
}

interface CorpoRequisicaoLLM {
  model: string;
  messages: MensagemCorpoLLM[];
  tools?: Array<{ type: string; function: { name: string } }>;
}

interface RespostaMockLLM {
  content?: string;
  toolCalls?: Array<{ id: string; name: string; args: string }>;
}

type ProgramacaoMock =
  RespostaMockLLM | ((corpo: CorpoRequisicaoLLM) => RespostaMockLLM);

describe('Assistente — capacidades, IGP-M e escopo via stream HTTP', () => {
  let limparSchema: () => Promise<void>;
  let databaseUrl = '';
  let app: INestApplication;
  let baseUrl = '';
  let cookieSessao = '';
  let fecharMock: (() => Promise<void>) | undefined;
  let consoleInfoSpy: ReturnType<typeof vi.spyOn>;
  const filaRespostas: ProgramacaoMock[] = [];
  const corposRecebidos: CorpoRequisicaoLLM[] = [];

  const headersAuth = (): Record<string, string> => ({
    'Content-Type': 'application/json',
    Cookie: cookieSessao,
    Origin: baseUrl,
  });

  const post = (caminho: string, body: unknown) =>
    fetch(`${baseUrl}${caminho}`, {
      method: 'POST',
      headers: headersAuth(),
      body: JSON.stringify(body),
    });

  const lerNdjson = (texto: string): Array<Record<string, unknown>> =>
    texto
      .split('\n')
      .map((linha) => linha.trim())
      .filter((linha) => linha.length > 0)
      .map((linha) => JSON.parse(linha) as Record<string, unknown>);

  const criarConversa = async (): Promise<{ id: number }> => {
    const res = await post('/api/assistente/conversas', {});
    expect(res.status).toBe(201);
    return (await res.json()) as { id: number };
  };

  const systemDoCorpo = (corpo: CorpoRequisicaoLLM): string =>
    corpo.messages.find((m) => m.role === 'system')?.content ?? '';

  const extrairPayloadTool = (conteudo: string): unknown => {
    const semTags = conteudo
      .replace(/^<dados_nao_confiaveis>\n/, '')
      .replace(/\n<\/dados_nao_confiaveis>$/, '');
    return JSON.parse(semTags);
  };

  beforeAll(async () => {
    const schema = await criarSchemaTeste('assistente_capacidades');
    limparSchema = schema.limpar;
    databaseUrl = schema.databaseUrl;

    const servidorMock = createServer((req, res) => {
      const partes: Buffer[] = [];
      req.on('data', (parte: Buffer) => partes.push(Buffer.from(parte)));
      req.on('end', () => {
        const corpo = JSON.parse(
          Buffer.concat(partes).toString('utf8'),
        ) as CorpoRequisicaoLLM;
        corposRecebidos.push(corpo);
        const programado = filaRespostas.shift() ?? { content: 'Tudo certo.' };
        const resposta =
          typeof programado === 'function' ? programado(corpo) : programado;
        const mensagem: Record<string, unknown> = {
          content: resposta.content ?? null,
        };
        if (resposta.toolCalls && resposta.toolCalls.length > 0) {
          mensagem.tool_calls = resposta.toolCalls.map((tc) => ({
            id: tc.id,
            type: 'function',
            function: { name: tc.name, arguments: tc.args },
          }));
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            model: 'mock-model',
            choices: [{ message: mensagem }],
            usage: { prompt_tokens: 10, completion_tokens: 5 },
          }),
        );
      });
    });
    await new Promise<void>((resolve) =>
      servidorMock.listen(0, '127.0.0.1', resolve),
    );
    const portaMock = (servidorMock.address() as AddressInfo).port;
    fecharMock = () =>
      new Promise<void>((resolve, reject) =>
        servidorMock.close((erro) => (erro ? reject(erro) : resolve())),
      );

    process.env.DATABASE_URL = databaseUrl;
    process.env.COOKIE_SECURE = 'false';
    process.env.AI_ENABLED = 'true';
    process.env.AI_PROVIDER = 'custom';
    process.env.AI_PROVIDER_BASE_URL = `http://127.0.0.1:${portaMock}/v1`;
    process.env.AI_MODEL = 'mock-model';
    process.env.AI_PROVIDER_API_KEY = 'test-key';
    process.env.AI_MONTHLY_BUDGET_CENTS = '1000000';

    consoleInfoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});

    await executarMigracao({ databaseUrl, log: () => {} });

    app = await NestFactory.create(AppModule, { logger: false });
    configurarApp(app, { maxTentativasAuth: 10 });
    await app.listen(0, '127.0.0.1');
    const addr = app.getHttpServer().address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const primeiro = await fetch(`${baseUrl}/api/auth/primeiro-acesso`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ senha: 'senha-segura-123' }),
    });
    expect(primeiro.status).toBe(200);
    cookieSessao =
      (primeiro.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  }, 60_000);

  afterAll(async () => {
    consoleInfoSpy?.mockRestore();
    await app?.close();
    await fecharMock?.();
    await limparSchema?.();
    delete process.env.AI_ENABLED;
    delete process.env.AI_PROVIDER;
    delete process.env.AI_PROVIDER_BASE_URL;
    delete process.env.AI_MODEL;
    delete process.env.AI_PROVIDER_API_KEY;
    delete process.env.AI_MONTHLY_BUDGET_CENTS;
  });

  it('pergunta de IGP-M leva à tool correta e, sem série, retorna aviso claro de série não sincronizada', async () => {
    corposRecebidos.length = 0;
    filaRespostas.length = 0;
    const conversa = await criarConversa();

    filaRespostas.push(
      (corpo) => {
        const system = systemDoCorpo(corpo);
        const pronto =
          system.includes(
            'Capacidades do sistema relacionadas a este pedido',
          ) &&
          system.includes('consultar_indicadores_mercado') &&
          system.includes('REGRA DE ESCOPO');
        if (!pronto) return { content: 'Não tenho acesso a esse dado.' };
        return {
          toolCalls: [
            {
              id: 'call_igpm_sem_serie',
              name: 'consultar_indicadores_mercado',
              args: JSON.stringify({ codigo: 'IGP_M', meses: 12 }),
            },
          ],
        };
      },
      (corpo) => {
        const toolMsg = corpo.messages.find(
          (m) => m.role === 'tool' && m.tool_call_id === 'call_igpm_sem_serie',
        );
        const conteudo = String(toolMsg?.content ?? '');
        if (
          conteudo.includes('"estado":"sem_dados"') &&
          conteudo.includes('sincronizada')
        ) {
          return {
            content:
              'A série de mercado IGP_M ainda não foi sincronizada. Sincronize os dados de mercado na área de investimentos para consultar o acumulado.',
          };
        }
        return { content: 'Não tenho acesso a esse dado.' };
      },
    );

    const streamRes = await post(
      `/api/assistente/conversas/${conversa.id}/mensagens/stream`,
      { conteudo: 'acumulado do igpm dos últimos 12 meses' },
    );
    expect(streamRes.status).toBe(200);
    const linhas = lerNdjson(await streamRes.text());
    const progressos = linhas.filter((e) => e.tipo === 'progresso');
    expect(
      progressos.some(
        (e) =>
          e.etapa === 'executando_ferramenta' &&
          e.detalhe === 'consultar_indicadores_mercado',
      ),
    ).toBe(true);

    const final = linhas.at(-1) as {
      tipo: string;
      turno: {
        mensagemAssistente: { conteudo: string };
        propostas: unknown[];
      };
    };
    expect(final.tipo).toBe('final');
    expect(final.turno.mensagemAssistente.conteudo).toContain('sincronizada');
    expect(final.turno.mensagemAssistente.conteudo).not.toMatch(
      /n[ãa]o (tenho|tem) acesso/i,
    );
    expect(final.turno.propostas).toHaveLength(0);

    expect(corposRecebidos).toHaveLength(2);
    const system = systemDoCorpo(corposRecebidos[0]!);
    expect(system).toContain(
      'Capacidades do sistema relacionadas a este pedido',
    );
    expect(system).toContain('consultar_indicadores_mercado');
    expect(system).toContain('consultar_risco_carteira');
    expect(system).toContain('Mapa de áreas e capacidades do sistema');
    expect(system).toContain('Nunca afirme que não tem acesso');
    expect(system).toContain('REGRA DE ESCOPO');

    const nomesTools =
      corposRecebidos[0]!.tools?.map((t) => t.function.name) ?? [];
    expect(nomesTools).toContain('buscar_capacidades');
    expect(nomesTools).toContain('consultar_carteira_investimentos');
    expect(nomesTools).toContain('consultar_risco_carteira');
    expect(nomesTools).toContain('consultar_indicadores_mercado');
    expect(nomesTools).toContain('consultar_graficos');
    expect(nomesTools).toContain('consultar_extrato_conta');

    const toolMsg = corposRecebidos[1]!.messages.find((m) => m.role === 'tool');
    const conteudoTool = String(toolMsg?.content ?? '');
    expect(conteudoTool).toContain('"estado":"sem_dados"');
    expect(conteudoTool).toContain('sincronizada');
    expect(conteudoTool).not.toMatch(/n[ãa]o (tenho|tem) acesso/i);
  }, 60_000);

  it('com série IGP_M sincronizada, retorna estado ok com acumulado composto de 12 meses', async () => {
    const hoje = new ClockDeSistema().hoje();
    const [anoHoje, mesHoje] = hoje.slice(0, 7).split('-').map(Number);
    const pontos = Array.from({ length: 12 }, (_, idx) => {
      const mesesAtras = 11 - idx;
      const total = anoHoje! * 12 + (mesHoje! - 1) - mesesAtras;
      const ano = Math.floor(total / 12);
      const mes = (((total % 12) + 12) % 12) + 1;
      return {
        data: `${ano}-${String(mes).padStart(2, '0')}-01`,
        valorNum: 1.0,
      };
    });
    const conn = Conexao.abrir(databaseUrl);
    try {
      const repoSeries = new SerieMercadoRepositorioPostgres(conn);
      await repoSeries.salvarPontos(
        'bcb',
        'IGP_M',
        pontos,
        new Date().toISOString(),
      );
    } finally {
      await conn.fechar();
    }

    corposRecebidos.length = 0;
    filaRespostas.length = 0;
    const conversa = await criarConversa();

    filaRespostas.push(
      (corpo) => {
        const system = systemDoCorpo(corpo);
        if (!system.includes('consultar_indicadores_mercado')) {
          return { content: 'Não tenho acesso a esse dado.' };
        }
        return {
          toolCalls: [
            {
              id: 'call_igpm_ok',
              name: 'consultar_indicadores_mercado',
              args: JSON.stringify({ codigo: 'IGP_M', meses: 12 }),
            },
          ],
        };
      },
      (corpo) => {
        const toolMsg = corpo.messages.find(
          (m) => m.role === 'tool' && m.tool_call_id === 'call_igpm_ok',
        );
        const conteudo = String(toolMsg?.content ?? '');
        if (
          conteudo.includes('"estado":"ok"') &&
          conteudo.includes('acumuladoPct')
        ) {
          return { content: 'IGP-M acumulado dos últimos 12 meses calculado.' };
        }
        return { content: 'Não tenho acesso a esse dado.' };
      },
    );

    const streamRes = await post(
      `/api/assistente/conversas/${conversa.id}/mensagens/stream`,
      { conteudo: 'acumulado do igpm dos últimos 12 meses' },
    );
    expect(streamRes.status).toBe(200);
    const linhas = lerNdjson(await streamRes.text());
    const final = linhas.at(-1) as {
      tipo: string;
      turno: { mensagemAssistente: { conteudo: string } };
    };
    expect(final.tipo).toBe('final');
    expect(final.turno.mensagemAssistente.conteudo).toContain(
      'IGP-M acumulado',
    );
    expect(final.turno.mensagemAssistente.conteudo).not.toMatch(
      /n[ãa]o (tenho|tem) acesso/i,
    );

    const toolMsg = corposRecebidos[1]!.messages.find((m) => m.role === 'tool');
    const payload = extrairPayloadTool(String(toolMsg?.content ?? '')) as {
      estado: string;
      codigo: string;
      meses: Array<{ competencia: string; variacaoPct: number }>;
      acumuladoPct: number;
      serieCompleta: boolean;
    };
    expect(payload.estado).toBe('ok');
    expect(payload.codigo).toBe('IGP_M');
    expect(payload.meses).toHaveLength(12);
    expect(payload.serieCompleta).toBe(true);
    const esperado = (Math.pow(1.01, 12) - 1) * 100;
    expect(payload.acumuladoPct).toBeCloseTo(esperado, 8);
  }, 60_000);

  it('pedido fora do escopo (piada) recebe recusa educada sem chamadas de tool e prompt contém regra de escopo', async () => {
    corposRecebidos.length = 0;
    filaRespostas.length = 0;
    const conversa = await criarConversa();

    filaRespostas.push((corpo) => {
      const system = systemDoCorpo(corpo);
      const temRegra =
        system.includes('REGRA DE ESCOPO') &&
        system.includes('fora do escopo') &&
        system.includes('piadas');
      if (!temRegra) {
        return {
          content:
            'Piada inventada: o padeiro foi ao médico porque estava com dor no pão.',
        };
      }
      return {
        content:
          'Desculpe, não posso ajudar com piadas. Sou o assistente financeiro do Orçamento Familiar e posso ajudar com orçamento, contas, cartões, lançamentos, relatórios e investimentos.',
      };
    });

    const streamRes = await post(
      `/api/assistente/conversas/${conversa.id}/mensagens/stream`,
      { conteudo: 'Me conte uma piada sobre padeiros' },
    );
    expect(streamRes.status).toBe(200);
    const linhas = lerNdjson(await streamRes.text());
    const progressos = linhas.filter((e) => e.tipo === 'progresso');
    expect(progressos.some((e) => e.etapa === 'executando_ferramenta')).toBe(
      false,
    );

    const final = linhas.at(-1) as {
      tipo: string;
      turno: {
        mensagemAssistente: { conteudo: string };
        propostas: unknown[];
      };
    };
    expect(final.tipo).toBe('final');
    expect(final.turno.mensagemAssistente.conteudo).toContain('Desculpe');
    expect(final.turno.mensagemAssistente.conteudo).toContain('orçamento');
    expect(final.turno.mensagemAssistente.conteudo.toLowerCase()).not.toContain(
      'piada inventada',
    );
    expect(final.turno.propostas).toHaveLength(0);

    expect(corposRecebidos).toHaveLength(1);
    const system = systemDoCorpo(corposRecebidos[0]!);
    expect(system).toContain('REGRA DE ESCOPO');
    expect(system).toContain('fora do escopo');
    expect(system).toContain('piadas');
    expect(system).toContain(
      'Capacidades do sistema relacionadas a este pedido',
    );
    expect(corposRecebidos[0]!.messages.some((m) => m.role === 'tool')).toBe(
      false,
    );
    // Sem bloqueio determinístico: a mensagem chega ao LLM com a regra de escopo.
    expect((corposRecebidos[0]!.tools ?? []).length).toBeGreaterThan(0);
  }, 60_000);
});
