import { computed, watch } from "vue";
import { useRoute } from "vue-router";
import { useCompetenciaStore } from "@/stores/competencia";

/**
 * SPEC-UI §5.2/§5.4 — `useCompetencia()`:
 * resolve `?m=` da rota ANTES de qualquer chamada de API (regex estrito;
 * ausente/inválido → mês atual do cliente) e devolve a competência vigente.
 *
 * P0: `m` só escopa os cards (`GET /relatorios/resumo?m=`); a lista de
 * `/lancamentos` em P0 é chamada sem `?m=` (veredito Vision→Lex A3).
 * `/contas` e `/login` são imunes.
 */
export function useCompetencia() {
  const rota = useRoute();
  const competencia = useCompetenciaStore();

  function resolver() {
    competencia.resolver(rota.query.m);
  }
  resolver();
  watch(() => rota.query.m, resolver);

  return {
    m: computed(() => competencia.m),
    explicito: computed(() => competencia.explicito),
    ehValida: computed(() => competencia.ehValida),
  };
}
