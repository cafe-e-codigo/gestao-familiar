/** SPEC-UI §4.2-3 — skelêtone do PRÓPRIO layout (sem spinner central). */
export function UiSkeleton({ linhas = 3, bloco = false }: { linhas?: number; bloco?: boolean }) {
  return (
    <div>
      <span className="sr-only" role="status">
        Carregando…
      </span>
      <div aria-hidden="true" className="space-y-3">
        {bloco ? (
          <div className="skeleton h-40 w-full" />
        ) : (
          Array.from({ length: linhas }, (_, i) => (
            <div key={i} className="skeleton h-5 w-full" />
          ))
        )}
      </div>
    </div>
  );
}
