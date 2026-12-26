import { useLocation, useNavigate } from "react-router-dom";
import { icones } from "@/app/icons";
import { useDate } from "@/composables/useDate";

export function CompetenciaNav({ m }: { m: string }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { formatarCompetenciaBR } = useDate();

  function deslocarMes(delta: number) {
    const [ano, mes] = m.split("-").map(Number);
    const data = new Date(Date.UTC(ano ?? 0, (mes ?? 1) - 1 + delta, 1));
    const proximoAno = data.getUTCFullYear();
    if (proximoAno < 2000 || proximoAno > 2099) return;
    const novoM = `${proximoAno}-${String(data.getUTCMonth() + 1).padStart(2, "0")}`;
    const params = new URLSearchParams(location.search);
    params.set("m", novoM);
    void navigate({ pathname: location.pathname, search: `?${params.toString()}` });
  }

  return (
    <div
      className="nb-chip flex w-full items-center justify-between gap-1 rounded-xl bg-white px-2 py-1 sm:inline-flex sm:w-auto sm:justify-start"
      role="group"
      aria-label="Selecionar competência"
    >
      <button
        type="button"
        className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg p-2 transition hover:bg-zinc-100 sm:min-h-0 sm:min-w-0 sm:p-1.5"
        aria-label="Mês anterior"
        title="Mês anterior"
        onClick={() => deslocarMes(-1)}
      >
        <icones.voltar className="h-4 w-4" aria-hidden="true" />
      </button>
      <span className="min-w-[4.75rem] text-center font-mono-num text-xs font-bold">
        {formatarCompetenciaBR(m)}
      </span>
      <button
        type="button"
        className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg p-2 transition hover:bg-zinc-100 sm:min-h-0 sm:min-w-0 sm:p-1.5"
        aria-label="Próximo mês"
        title="Próximo mês"
        onClick={() => deslocarMes(1)}
      >
        <icones.avancar className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
