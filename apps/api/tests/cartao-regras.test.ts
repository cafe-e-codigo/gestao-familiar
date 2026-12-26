/**
 * Regras puras de cartão/fechamento — testes unitários diretos, sem banco.
 */
import { describe, expect, it } from "vitest";
import { calcularDataFechamento } from "../src/application/index.js";
import {
  paraCartaoComResumo,
  type RowCartao,
} from "../src/adapters/persistence/repositorios.js";

describe("calcularDataFechamento", () => {
  it("mesmo mês antes do vencimento (dia de fechamento >= vencimento) recua um mês", () => {
    expect(calcularDataFechamento("2026-11", 10, "2026-11-05")).toBe("2026-10-10");
  });

  it("mesmo mês depois do vencimento (dia de fechamento < vencimento) mantém a competência", () => {
    expect(calcularDataFechamento("2026-11", 5, "2026-11-12")).toBe("2026-11-05");
  });

  it("mês posterior no vencimento mantém o fechamento na competência", () => {
    expect(calcularDataFechamento("2026-11", 10, "2026-12-07")).toBe("2026-11-10");
    expect(calcularDataFechamento("2026-01", 10, "2026-02-05")).toBe("2026-01-10");
  });

  it("mês anterior no vencimento recua um mês", () => {
    expect(calcularDataFechamento("2026-11", 10, "2026-10-07")).toBe("2026-10-10");
  });

  it("virada de ano ao recuar dezembro -> janeiro anterior", () => {
    expect(calcularDataFechamento("2026-01", 10, "2026-01-05")).toBe("2025-12-10");
  });

  it("virada de ano com vencimento no mesmo mês recua para dezembro do ano anterior", () => {
    expect(calcularDataFechamento("2026-01", 20, "2026-01-10")).toBe("2025-12-20");
  });

  it("trata dataVencimento null, vazia ou só espaços como ausente", () => {
    expect(calcularDataFechamento("2026-11", 10, null)).toBe("2026-11-10");
    expect(calcularDataFechamento("2026-11", 10, "")).toBe("2026-11-10");
    expect(calcularDataFechamento("2026-11", 10, "   ")).toBe("2026-11-10");
  });

  it("limita o dia de fechamento ao último dia real do mês", () => {
    expect(calcularDataFechamento("2026-02", 31, null)).toBe("2026-02-28");
    expect(calcularDataFechamento("2028-02", 31, "")).toBe("2028-02-29");
  });
});

const rowBase = (extras: Partial<RowCartao> = {}): RowCartao => ({
  id: 1,
  usuario_id: 7,
  conta_pagamento_id: 3,
  conta_pagamento_nome: "Banco Principal",
  nome: "Nubank",
  bandeira: "mastercard",
  ultimos_digitos: "1234",
  limite_centavos: "100000",
  dia_fechamento: 27,
  criado_em: "2026-01-01T00:00:00.000Z",
  atualizado_em: "2026-01-01T00:00:00.000Z",
  limite_utilizado_centavos: "0",
  pend_comp: null,
  pend_vencimento: null,
  pend_total_centavos: null,
  pend_pendente_centavos: null,
  ult_paga_comp: null,
  ...extras,
});

describe("paraCartaoComResumo", () => {
  it("sem faturas retorna resumo vazio na competência calendário", () => {
    const resumo = paraCartaoComResumo(rowBase(), "2026-11-28");
    expect(resumo.faturaAtualCompetencia).toBe("2026-12");
    expect(resumo.faturaAtualStatus).toBe("vazia");
    expect(resumo.faturaAtualCents).toBe(0);
    expect(resumo.faturaAtualPendenteCents).toBe(0);
    expect(resumo.limiteDisponivelCents).toBe(100000);
  });

  it("fatura pendente mostra valores e status aberto antes do fechamento", () => {
    const resumo = paraCartaoComResumo(
      rowBase({
        pend_comp: "2026-11",
        pend_vencimento: "2026-12-07",
        pend_total_centavos: "20000",
        pend_pendente_centavos: "15000",
      }),
      "2026-11-26",
    );
    expect(resumo.faturaAtualCompetencia).toBe("2026-11");
    expect(resumo.faturaAtualStatus).toBe("aberta");
    expect(resumo.faturaAtualCents).toBe(20000);
    expect(resumo.faturaAtualPendenteCents).toBe(15000);
  });

  it("fatura pendente fica fechada após a data de fechamento", () => {
    const resumo = paraCartaoComResumo(
      rowBase({
        pend_comp: "2026-11",
        pend_vencimento: "2026-12-07",
        pend_total_centavos: "20000",
        pend_pendente_centavos: "20000",
      }),
      "2026-11-28",
    );
    expect(resumo.faturaAtualCompetencia).toBe("2026-11");
    expect(resumo.faturaAtualStatus).toBe("fechada");
  });

  it("fatura pendente com dataVencimento vazia usa o fechamento da competência", () => {
    const resumo = paraCartaoComResumo(
      rowBase({
        pend_comp: "2026-11",
        pend_vencimento: "",
        pend_total_centavos: "10000",
        pend_pendente_centavos: "10000",
      }),
      "2026-11-26",
    );
    expect(resumo.faturaAtualCompetencia).toBe("2026-11");
    expect(resumo.faturaAtualStatus).toBe("aberta");
  });

  it("fatura paga recente avança para a próxima competência aberta com zero", () => {
    const resumo = paraCartaoComResumo(
      rowBase({ ult_paga_comp: "2026-11" }),
      "2026-11-28",
    );
    expect(resumo.faturaAtualCompetencia).toBe("2026-12");
    expect(resumo.faturaAtualStatus).toBe("aberta");
    expect(resumo.faturaAtualCents).toBe(0);
    expect(resumo.faturaAtualPendenteCents).toBe(0);
  });

  it("fatura paga à frente do calendário prioriza a próxima aberta e cruza o ano", () => {
    const resumo = paraCartaoComResumo(
      rowBase({ ult_paga_comp: "2026-12" }),
      "2026-11-28",
    );
    expect(resumo.faturaAtualCompetencia).toBe("2027-01");
    expect(resumo.faturaAtualStatus).toBe("aberta");
  });

  it("fatura paga antiga retorna a competência calendário aberta", () => {
    const resumo = paraCartaoComResumo(
      rowBase({ ult_paga_comp: "2026-08" }),
      "2026-11-28",
    );
    expect(resumo.faturaAtualCompetencia).toBe("2026-12");
    expect(resumo.faturaAtualStatus).toBe("aberta");
    expect(resumo.faturaAtualCents).toBe(0);
    expect(resumo.faturaAtualPendenteCents).toBe(0);
  });
});
