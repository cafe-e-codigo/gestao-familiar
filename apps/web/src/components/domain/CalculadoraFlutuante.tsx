import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { icones } from "@/app/icons";
import { formatarMoedaCopia } from "@/composables/useCalculadoraMotor";
import { useCalculadoraStore } from "@/stores/calculadora";
import { toast } from "@/stores/toast";

export function CalculadoraFlutuante() {
  const calc = useCalculadoraStore();
  const painelRef = useRef<HTMLElement | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const offsetRef = useRef({ x: 0, y: 0 });

  const limitarPosicao = useCallback(
    (x: number, y: number): { x: number; y: number } => {
      const largura = painelRef.current?.offsetWidth ?? (calc.minimizada ? 240 : 284);
      const altura = painelRef.current?.offsetHeight ?? (calc.minimizada ? 48 : 420);
      const maxX = Math.max(8, window.innerWidth - largura - 8);
      const maxY = Math.max(8, window.innerHeight - altura - 8);
      return {
        x: Math.min(Math.max(8, x), maxX),
        y: Math.min(Math.max(8, y), maxY),
      };
    },
    [calc.minimizada],
  );

  const garantirPosicaoInicial = useCallback(() => {
    if (typeof window === "undefined") return;
    const posicao = calc.posicao;
    if (posicao === null) {
      const largura = 284;
      const altura = 420;
      const x = Math.max(12, window.innerWidth - largura - 24);
      const y = Math.max(76, window.innerHeight - altura - 24);
      calc.definirPosicao(x, y);
    } else {
      const ajustada = limitarPosicao(posicao.x, posicao.y);
      if (ajustada.x !== posicao.x || ajustada.y !== posicao.y) {
        calc.definirPosicao(ajustada.x, ajustada.y);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calc.aberta, calc.minimizada]);

  useEffect(() => {
    if (calc.aberta) garantirPosicaoInicial();
  }, [calc.aberta, calc.minimizada, garantirPosicaoInicial]);

  const aoRedimensionar = useCallback(() => {
    if (!calc.aberta || !calc.posicao) return;
    const ajustada = limitarPosicao(calc.posicao.x, calc.posicao.y);
    calc.definirPosicao(ajustada.x, ajustada.y);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calc.aberta, calc.posicao, limitarPosicao]);

  useEffect(() => {
    window.addEventListener("resize", aoRedimensionar);
    return () => window.removeEventListener("resize", aoRedimensionar);
  }, [aoRedimensionar]);

  function iniciarArraste(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const alvo = e.currentTarget;
    const atual = calc.posicao ?? { x: 24, y: 80 };
    offsetRef.current = { x: e.clientX - atual.x, y: e.clientY - atual.y };
    setArrastando(true);
    alvo.setPointerCapture(e.pointerId);
  }

  function moverArraste(e: PointerEvent<HTMLDivElement>) {
    if (!arrastando) return;
    const prox = limitarPosicao(
      e.clientX - offsetRef.current.x,
      e.clientY - offsetRef.current.y,
    );
    calc.definirPosicao(prox.x, prox.y);
  }

  function encerrarArraste(e: PointerEvent<HTMLDivElement>) {
    if (!arrastando) return;
    setArrastando(false);
    const alvo = e.currentTarget;
    if (alvo.hasPointerCapture(e.pointerId)) alvo.releasePointerCapture(e.pointerId);
  }

  async function copiarResultado() {
    const texto = formatarMoedaCopia(calc.valorNumericoAtual());
    try {
      await navigator.clipboard.writeText(texto);
      toast.mostrar(`Copiado: ${texto}`, "sucesso");
    } catch {
      toast.mostrar("Não foi possível copiar automaticamente.", "erro");
    }
  }

  function aoTeclar(e: KeyboardEvent<HTMLElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (/^\d$/.test(e.key)) {
      e.preventDefault();
      calc.digitarNumero(e.key);
      return;
    }
    if (e.key === "," || e.key === ".") {
      e.preventDefault();
      calc.digitarVirgula();
      return;
    }
    if (e.key === "+" || e.key === "-" || e.key === "*" || e.key === "/") {
      e.preventDefault();
      calc.escolherOperador(e.key);
      return;
    }
    if (e.key === "%") {
      e.preventDefault();
      calc.aplicarPorcento();
      return;
    }
    if (e.key === "Enter" || e.key === "=") {
      e.preventDefault();
      calc.igual();
      return;
    }
    if (e.key === "Backspace") {
      e.preventDefault();
      calc.apagarUltimo();
      return;
    }
    if (e.key === "Delete") {
      e.preventDefault();
      calc.limparTudo();
    }
  }

  if (!calc.aberta) return null;

  const pos = calc.posicao ?? { x: 24, y: 80 };

  return (
    <aside
      ref={painelRef}
      tabIndex={0}
      aria-label="Calculadora flutuante"
      className={`fixed z-[60] rounded-2xl border-2 border-zinc-900 bg-[#faf7f0] shadow-[4px_4px_0_0_#18181b] outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
        calc.minimizada ? "w-60" : "w-[284px]"
      }`}
      style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
      onKeyDown={aoTeclar}
    >
      <div
        className="flex cursor-grab select-none touch-none items-center justify-between gap-2 rounded-t-[14px] border-b-2 border-zinc-900 bg-[#fde68a] px-3 py-2 active:cursor-grabbing"
        onPointerDown={iniciarArraste}
        onPointerMove={moverArraste}
        onPointerUp={encerrarArraste}
        onPointerCancel={encerrarArraste}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <icones.calculadora className="h-4 w-4 shrink-0 text-zinc-900" aria-hidden="true" />
          <span className="truncate text-xs font-bold text-zinc-950">
            {calc.minimizada ? calc.visorFormatado : "Calculadora"}
          </span>
        </div>

        <div className="flex items-center gap-1" onPointerDown={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="rounded-md border border-zinc-900/40 bg-white/80 p-1 text-zinc-900 transition hover:bg-white"
            aria-label={calc.minimizada ? "Expandir calculadora" : "Minimizar calculadora"}
            onClick={() => calc.alternarMinimizada()}
          >
            <icones.minimizar className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="rounded-md border border-zinc-900/40 bg-white/80 p-1 text-zinc-900 transition hover:bg-rose-100"
            aria-label="Fechar calculadora"
            onClick={() => calc.fechar()}
          >
            <icones.fechar className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {!calc.minimizada && (
        <div className="space-y-2.5 p-3">
          {calc.historico.length > 0 && (
            <div className="max-h-16 space-y-0.5 overflow-y-auto rounded-lg border border-zinc-900/25 bg-white/60 px-2 py-1 text-[11px]">
              {calc.historico.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="flex w-full items-center justify-between gap-2 rounded px-1 py-0.5 text-left transition hover:bg-[#f2ede1]"
                  title="Clique para usar este resultado"
                  onClick={() => calc.usarResultado(item.resultado)}
                >
                  <span className="truncate text-zinc-600">{item.expressao} =</span>
                  <span className="shrink-0 font-mono-num font-bold text-zinc-900">
                    {item.formatado}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="rounded-xl border-2 border-zinc-900 bg-white px-3 py-2 text-right">
            <p className="min-h-[16px] truncate font-mono-num text-[11px] font-semibold text-zinc-500">
              {calc.expressaoAtiva}
            </p>
            <p
              className={`truncate font-mono-num text-2xl font-bold leading-tight ${
                calc.erro ? "text-base text-rose-700" : "text-zinc-950"
              }`}
            >
              {calc.visorFormatado}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-white px-2.5 py-1.5 text-[11px] font-bold text-zinc-900 transition hover:bg-[#f2ede1] active:translate-y-px"
              onClick={() => void copiarResultado()}
            >
              <icones.copiar className="h-3.5 w-3.5" aria-hidden="true" />
              Copiar resultado
            </button>
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-lg border-2 border-zinc-900 bg-white px-2.5 py-1.5 text-zinc-900 transition hover:bg-[#f2ede1] active:translate-y-px"
              aria-label="Apagar último dígito"
              onClick={() => calc.apagarUltimo()}
            >
              <icones.apagar className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1.5 font-mono-num text-sm font-bold">
            <button type="button" className="calc-btn bg-rose-100 text-rose-950" onClick={() => calc.limparTudo()}>C</button>
            <button type="button" className="calc-btn bg-[#f2ede1] text-zinc-900" onClick={() => calc.limparEntrada()}>CE</button>
            <button type="button" className="calc-btn bg-[#f2ede1] text-zinc-900" onClick={() => calc.aplicarPorcento()}>%</button>
            <button type="button" className="calc-btn bg-[#e9d5ff] text-purple-950" onClick={() => calc.escolherOperador("/")}>÷</button>

            <button type="button" className="calc-btn bg-white" onClick={() => calc.digitarNumero("7")}>7</button>
            <button type="button" className="calc-btn bg-white" onClick={() => calc.digitarNumero("8")}>8</button>
            <button type="button" className="calc-btn bg-white" onClick={() => calc.digitarNumero("9")}>9</button>
            <button type="button" className="calc-btn bg-[#e9d5ff] text-purple-950" onClick={() => calc.escolherOperador("*")}>×</button>

            <button type="button" className="calc-btn bg-white" onClick={() => calc.digitarNumero("4")}>4</button>
            <button type="button" className="calc-btn bg-white" onClick={() => calc.digitarNumero("5")}>5</button>
            <button type="button" className="calc-btn bg-white" onClick={() => calc.digitarNumero("6")}>6</button>
            <button type="button" className="calc-btn bg-[#e9d5ff] text-purple-950" onClick={() => calc.escolherOperador("-")}>−</button>

            <button type="button" className="calc-btn bg-white" onClick={() => calc.digitarNumero("1")}>1</button>
            <button type="button" className="calc-btn bg-white" onClick={() => calc.digitarNumero("2")}>2</button>
            <button type="button" className="calc-btn bg-white" onClick={() => calc.digitarNumero("3")}>3</button>
            <button type="button" className="calc-btn bg-[#e9d5ff] text-purple-950" onClick={() => calc.escolherOperador("+")}>+</button>

            <button type="button" className="calc-btn bg-[#f2ede1]" onClick={() => calc.trocarSinal()}>±</button>
            <button type="button" className="calc-btn bg-white" onClick={() => calc.digitarNumero("0")}>0</button>
            <button type="button" className="calc-btn bg-white" onClick={() => calc.digitarVirgula()}>,</button>
            <button type="button" className="calc-btn bg-[#a7f3d0] text-emerald-950" onClick={() => calc.igual()}>=</button>
          </div>
        </div>
      )}
    </aside>
  );
}
