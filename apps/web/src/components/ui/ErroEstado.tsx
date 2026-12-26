import type { ReactNode } from "react";
import { ErroApi } from "@/api/http";
import { icones } from "@/app/icons";
import { Button } from "./button";

/**
 * SPEC-UI §4.2-3 / §7 — estado de erro: mensagem + "Tentar novamente".
 * 5xx e rede/timeout mostram mensagem genérica — NUNCA `detail` técnico.
 */
export function ErroEstado({
  falha = null,
  titulo,
  tentarNovamente = true,
  onTentar,
  acoes,
  className,
}: {
  falha?: ErroApi | null;
  titulo?: string;
  tentarNovamente?: boolean;
  onTentar?: () => void;
  acoes?: ReactNode;
  className?: string;
}) {
  let mensagem = "Não foi possível carregar os dados.";
  if (falha) {
    if (falha.ehRede) mensagem = "Sem conexão com o servidor. Verifique e tente de novo.";
    else if (falha.status >= 500 || falha.status === 0)
      mensagem = "Falha do servidor. Tente novamente em instantes.";
    else mensagem = falha.detail ?? "Não foi possível concluir a operação.";
  }
  const tituloExibido = titulo ?? "Algo deu errado";
  const Alerta = icones.alerta;

  return (
    <div
      className={`nb-panel min-w-0 rounded-2xl bg-rose-50 p-4 text-center sm:p-6 ${className ?? ""}`}
      role="alert"
      aria-live="assertive"
    >
      <span className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-rose-200">
        <Alerta className="h-5 w-5 text-rose-950" aria-hidden="true" />
      </span>
      <p className="font-display text-lg font-bold text-rose-950">{tituloExibido}</p>
      <p className="mx-auto mt-1 max-w-md text-sm font-medium text-zinc-700">{mensagem}</p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        {acoes}
        {tentarNovamente && (
          <Button variante="light" onClick={onTentar}>
            Tentar novamente
          </Button>
        )}
      </div>
    </div>
  );
}
