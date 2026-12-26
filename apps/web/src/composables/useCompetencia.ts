import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { competencia, ehCompetenciaValida, mesAtual } from "@/stores/competencia";

/**
 * SPEC-UI §5.2/§5.4 — resolve `?m=` da rota ANTES de qualquer chamada de API
 * (regex estrito; ausente/inválido → mês atual do cliente).
 */
export function useCompetencia() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const bruto = params.get("m");
  const valido = ehCompetenciaValida(bruto);
  const m = valido ? bruto : mesAtual();

  useEffect(() => {
    competencia.resolver(bruto);
  }, [bruto]);

  return {
    m,
    explicito: valido,
    ehValida: ehCompetenciaValida(m),
  };
}
