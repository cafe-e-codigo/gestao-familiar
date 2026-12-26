/**
 * Testes do catálogo de capacidades do assistente e consistência entre
 * catálogo, contracts, definições de tools e roteamento de execução de leitura.
 */
import { readFileSync } from 'node:fs';
import { toolSchemasEntrada } from 'orcamento-familiar-contracts';
import { describe, expect, it } from 'vitest';
import {
  DEFINICOES_TOOLS,
  TOOLS_ESCRITA,
} from '../src/application/assistente-casos.js';
import {
  CAPACIDADES_SISTEMA,
  buscarCapacidades,
  gerarMapaCapacidadesCompacto,
  montarBlocoCapacidadesRelacionadas,
  normalizarTexto,
} from '../src/application/catalogo-capacidades.js';

describe('Catálogo de capacidades — normalização e busca determinística', () => {
  it('normaliza caixa, acentos e pontuação', () => {
    expect(normalizarTexto('IGP-M, Inflação ÁÉÍÓÚ!')).toBe(
      'igp m inflacao aeiou',
    );
    expect(normalizarTexto('  Consultar   CARTEIRA  ')).toBe(
      'consultar carteira',
    );
    expect(normalizarTexto('!!!')).toBe('');
  });

  it('encontra indicadores e risco para pergunta de IGP-M acumulado 12 meses, com indicadores primeiro', () => {
    const resultados = buscarCapacidades(
      'acumulado do igpm dos últimos 12 meses',
    );
    const ids = resultados.map((r) => r.capacidade.id);
    expect(ids).toContain('consultar_indicadores_mercado');
    expect(ids).toContain('consultar_risco_carteira');
    expect(ids[0]).toBe('consultar_indicadores_mercado');
    const indicadores = resultados.find(
      (r) => r.capacidade.id === 'consultar_indicadores_mercado',
    );
    const risco = resultados.find(
      (r) => r.capacidade.id === 'consultar_risco_carteira',
    );
    expect(indicadores!.pontuacao).toBeGreaterThanOrEqual(risco!.pontuacao);
  });

  it('reconhece sinônimos e ignora caixa/acentos', () => {
    expect(buscarCapacidades('INFLACAO').map((r) => r.capacidade.id)).toEqual(
      buscarCapacidades('inflação').map((r) => r.capacidade.id),
    );
    expect(buscarCapacidades('inflação').map((r) => r.capacidade.id)).toContain(
      'consultar_indicadores_mercado',
    );
    expect(
      buscarCapacidades('volatilidade').map((r) => r.capacidade.id),
    ).toContain('consultar_risco_carteira');
    expect(
      buscarCapacidades('renda fixa').map((r) => r.capacidade.id),
    ).toContain('consultar_carteira_investimentos');
  });

  it('retorna lista vazia sem correspondência ou com consulta vazia', () => {
    expect(buscarCapacidades('')).toEqual([]);
    expect(buscarCapacidades('   ')).toEqual([]);
    expect(buscarCapacidades('xyzabc qwerty blablau')).toEqual([]);
  });

  it('gera bloco de capacidades relacionadas e mapa compacto a partir do catálogo', () => {
    const bloco = montarBlocoCapacidadesRelacionadas(
      'acumulado do igpm dos últimos 12 meses',
    );
    expect(bloco).toContain(
      'Capacidades do sistema relacionadas a este pedido',
    );
    expect(bloco).toContain('consultar_indicadores_mercado');
    expect(bloco).toContain('consultar_risco_carteira');

    const semMatch = montarBlocoCapacidadesRelacionadas('xyzabc qwerty');
    expect(semMatch).toContain(
      'Capacidades do sistema relacionadas a este pedido',
    );
    expect(semMatch).toContain('Nenhuma capacidade correspondente');

    const mapa = gerarMapaCapacidadesCompacto();
    for (const capacidade of CAPACIDADES_SISTEMA) {
      expect(mapa).toContain(capacidade.id);
    }
  });
});

describe('Catálogo de capacidades — consistência com tools existentes', () => {
  it('catálogo, contratos, definições de tools e roteamento de leitura/escrita são equivalentes', () => {
    const catalogoIds = [
      ...new Set(CAPACIDADES_SISTEMA.map((c) => c.id)),
    ].sort();
    expect(catalogoIds).toHaveLength(CAPACIDADES_SISTEMA.length);

    const schemaIds = Object.keys(toolSchemasEntrada).sort();
    expect(catalogoIds).toEqual(schemaIds);

    const definicoesIds = DEFINICOES_TOOLS.map((d) => d.nome).sort();
    expect(catalogoIds).toEqual(definicoesIds);

    for (const capacidade of CAPACIDADES_SISTEMA) {
      expect(capacidade.titulo.trim()).not.toBe('');
      expect(capacidade.descricao.trim()).not.toBe('');
      expect(capacidade.argumentos.trim()).not.toBe('');
      expect(capacidade.palavrasChave.length).toBeGreaterThan(0);
      expect(['leitura', 'escrita']).toContain(capacidade.tipo);
    }

    const fonte = readFileSync(
      new URL('../src/application/assistente-casos.ts', import.meta.url),
      'utf8',
    );
    const inicio = fonte.indexOf('private async executarToolLeitura');
    const fim = fonte.indexOf('private async executarAcaoProposta');
    expect(inicio).toBeGreaterThan(-1);
    expect(fim).toBeGreaterThan(inicio);
    const trechoExecucao = fonte.slice(inicio, fim);
    const roteadas = [
      ...new Set(
        [...trechoExecucao.matchAll(/case ['"]([a-z0-9_]+)['"]:/g)].map(
          (m) => m[1]!,
        ),
      ),
    ].sort();

    const leituraCatalogo = CAPACIDADES_SISTEMA.filter(
      (c) => c.tipo === 'leitura',
    )
      .map((c) => c.id)
      .sort();
    const escritaCatalogo = CAPACIDADES_SISTEMA.filter(
      (c) => c.tipo === 'escrita',
    )
      .map((c) => c.id)
      .sort();

    expect(roteadas).toEqual(leituraCatalogo);
    expect([...TOOLS_ESCRITA].sort()).toEqual(escritaCatalogo);
  });
});
