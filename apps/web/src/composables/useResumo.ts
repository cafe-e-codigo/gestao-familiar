import { useCallback, useEffect, useRef, useState } from "react";
import type { Resumo } from "orcamento-familiar-contracts";
import { ErroApi } from "@/api/http";
import { relatorios } from "@/api/modules/relatorios";
import { useInvalidacaoStore } from "@/stores/invalidacao";

/**
 * SPEC-UI §5.2 — estado de servidor por leitura.
 * Os agregados vêm TODOS do servidor (`GET /relatorios/resumo?m=`).
 */
export function useResumo(m: string, contaId?: number, habilitado = true) {
  const { token } = useInvalidacaoStore();
  const [dados, setDados] = useState<Resumo | null>(null);
  const [carregando, setCarregando] = useState(habilitado);
  const [erro, setErro] = useState<ErroApi | null>(null);
  const sequencia = useRef(0);

  const carregar = useCallback(async () => {
    if (!habilitado) return;
    const minhaVez = ++sequencia.current;
    setCarregando(true);
    setErro(null);
    try {
      const resposta = await relatorios.resumo(m, contaId);
      if (minhaVez !== sequencia.current) return;
      setDados(resposta);
    } catch (falha) {
      if (minhaVez !== sequencia.current) return;
      setDados(null);
      setErro(falha instanceof ErroApi ? falha : new ErroApi(0, null, true));
    } finally {
      if (minhaVez === sequencia.current) setCarregando(false);
    }
  }, [m, contaId, habilitado]);

  useEffect(() => {
    void carregar();
  }, [carregar, token]);

  return { dados, carregando, erro, carregar };
}
