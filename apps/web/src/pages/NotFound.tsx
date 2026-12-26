import { useNavigate } from "react-router-dom";
import { icones } from "@/app/icons";
import { EmptyState } from "@/components/ui/EmptyState";
import { Button } from "@/components/ui/button";

/** SPEC-UI §4.2-3 — estado vazio/404 de rota inexistente. */
export function NotFound() {
  const navigate = useNavigate();

  return (
    <div className="nb-panel rounded-2xl bg-white">
      <EmptyState
        titulo="Página não encontrada."
        descricao="Este endereço não existe. Volte para a visão geral."
        icone={icones.visaoGeral}
      >
        <div className="mt-4">
          <Button variante="dark" onClick={() => void navigate("/visao-geral", { replace: true })}>
            Ir para Visão geral
          </Button>
        </div>
      </EmptyState>
    </div>
  );
}
