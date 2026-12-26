import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ErroApi } from "@/api/http";
import {
  contas,
  type ExtratoContaDto,
  type FormatoExportacaoExtrato,
  type ParametrosExtratoConta,
  type StatusExtrato,
  type TipoLancamento,
} from "@/api/modules/contas";
import { useDate } from "@/composables/useDate";
import { useInvalidacaoStore } from "@/stores/invalidacao";
import { toast } from "@/stores/toast";

export function useExtratoConta(contaId: number) {
  const { hojeCalendario } = useDate();
  const { token } = useInvalidacaoStore();

  const [modo, setModo] = useState<"mes" | "periodo">("mes");
  const [hoje] = useState(hojeCalendario());
  const [m, setM] = useState(hoje.slice(0, 7));
  const [dataInicio, setDataInicio] = useState(`${hoje.slice(0, 7)}-01`);
  const [dataFim, setDataFim] = useState(hoje);
  const [status, setStatus] = useState<StatusExtrato>("todos");
  const [tipo, setTipo] = useState<TipoLancamento | "">("");

  const [dados, setDados] = useState<ExtratoContaDto | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<ErroApi | null>(null);
  const [exportandoFormato, setExportandoFormato] = useState<FormatoExportacaoExtrato | null>(null);

  const parametrosAtuais = useMemo<ParametrosExtratoConta>(() => {
    const base: ParametrosExtratoConta = {
      status,
      ...(tipo ? { tipo } : {}),
    };
    if (modo === "mes") return { ...base, m };
    return { ...base, dataInicio, dataFim };
  }, [modo, m, dataInicio, dataFim, status, tipo]);

  const periodoValido = useMemo(() => {
    if (modo === "mes") return /^\d{4}-\d{2}$/.test(m);
    return (
      /^\d{4}-\d{2}-\d{2}$/.test(dataInicio) &&
      /^\d{4}-\d{2}-\d{2}$/.test(dataFim) &&
      dataInicio <= dataFim
    );
  }, [modo, m, dataInicio, dataFim]);

  const sequencia = useRef(0);

  const carregar = useCallback(async () => {
    if (!Number.isInteger(contaId) || contaId <= 0 || !periodoValido) return;
    const minhaVez = ++sequencia.current;
    setCarregando(true);
    setErro(null);
    try {
      const resposta = await contas.extrato(contaId, parametrosAtuais);
      if (minhaVez !== sequencia.current) return;
      setDados(resposta);
    } catch (falha) {
      if (minhaVez !== sequencia.current) return;
      setDados(null);
      setErro(falha instanceof ErroApi ? falha : new ErroApi(0, null, true));
    } finally {
      if (minhaVez === sequencia.current) setCarregando(false);
    }
  }, [contaId, parametrosAtuais, periodoValido]);

  useEffect(() => {
    void carregar();
  }, [carregar, token]);

  const exportar = useCallback(
    async (formato: FormatoExportacaoExtrato) => {
      if (!Number.isInteger(contaId) || contaId <= 0 || !periodoValido) return;
      if (exportandoFormato !== null) return;
      setExportandoFormato(formato);
      try {
        await contas.baixarExtrato(contaId, parametrosAtuais, formato);
        toast.mostrar(`Extrato ${formato.toUpperCase()} exportado.`, "sucesso");
      } catch (falha) {
        const erroApi = falha instanceof ErroApi ? falha : new ErroApi(0, null, true);
        toast.mostrar(erroApi.detail ?? "Não foi possível exportar o extrato.", "erro");
      } finally {
        setExportandoFormato(null);
      }
    },
    [contaId, parametrosAtuais, periodoValido, exportandoFormato],
  );

  const deslocarMes = useCallback((delta: number) => {
    const [ano, mes] = m.split("-").map(Number);
    if (!ano || !mes) return;
    const d = new Date(Date.UTC(ano, mes - 1 + delta, 1));
    const proximoAno = d.getUTCFullYear();
    if (proximoAno < 2000 || proximoAno > 2099) return;
    setM(`${proximoAno}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }, [m]);

  const aplicarAtalhoDias = useCallback((dias: number) => {
    const fimStr = hojeCalendario();
    const fimDate = new Date(`${fimStr}T12:00:00Z`);
    const iniDate = new Date(fimDate.getTime() - dias * 86_400_000);
    setDataInicio(iniDate.toISOString().slice(0, 10));
    setDataFim(fimStr);
    setModo("periodo");
  }, [hojeCalendario]);

  const aplicarAnoAtual = useCallback(() => {
    const fimStr = hojeCalendario();
    setDataInicio(`${fimStr.slice(0, 4)}-01-01`);
    setDataFim(fimStr);
    setModo("periodo");
  }, [hojeCalendario]);

  return {
    modo,
    setModo,
    m,
    setM,
    dataInicio,
    setDataInicio,
    dataFim,
    setDataFim,
    status,
    setStatus,
    tipo,
    setTipo,
    dados,
    carregando,
    erro,
    periodoValido,
    exportandoFormato,
    carregar,
    exportar,
    deslocarMes,
    aplicarAtalhoDias,
    aplicarAnoAtual,
  };
}
