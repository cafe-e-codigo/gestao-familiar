import { useRef, useState, type ChangeEvent, type KeyboardEvent, type RefObject } from "react";
import { extrairCentavosDeDigitos, formatarMascaraBRL } from "@/composables/useMoney";

interface Props {
  value: number | null;
  onChange: (valor: number | null) => void;
  id?: string;
  name?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  erro?: string;
  erroId?: string;
  permitirNegativo?: boolean;
  ariaLabel?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
}

const TECLAS_NAVEGACAO = new Set([
  "Backspace",
  "Delete",
  "Tab",
  "Escape",
  "Enter",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
]);

export function UiMoneyInput({
  value,
  onChange,
  id,
  name,
  placeholder = "0,00",
  required = false,
  disabled = false,
  erro,
  erroId,
  permitirNegativo = false,
  ariaLabel,
  inputRef,
}: Props) {
  const refInterna = useRef<HTMLInputElement | null>(null);
  const ref = inputRef ?? refInterna;
  const [sinalPendenteNegativo, setSinalPendenteNegativo] = useState(false);

  const textoExibido =
    value === null
      ? permitirNegativo && sinalPendenteNegativo
        ? "-"
        : ""
      : formatarMascaraBRL(value);

  function aoPressionarTecla(evento: KeyboardEvent<HTMLInputElement>) {
    if (evento.ctrlKey || evento.metaKey || evento.altKey) return;
    if (TECLAS_NAVEGACAO.has(evento.key)) return;
    if (/^\d$/.test(evento.key)) return;

    if (permitirNegativo && evento.key === "-") {
      evento.preventDefault();
      if (value !== null && value !== 0) {
        const invertido = -value;
        setSinalPendenteNegativo(invertido < 0);
        onChange(invertido);
      } else {
        setSinalPendenteNegativo((v) => !v);
        if (ref.current) {
          ref.current.value = !sinalPendenteNegativo ? "-" : "";
        }
      }
      return;
    }

    evento.preventDefault();
  }

  function aoDigitar(evento: ChangeEvent<HTMLInputElement>) {
    const target = evento.target;
    const texto = target.value;

    if (permitirNegativo && texto === "-") {
      setSinalPendenteNegativo(true);
      onChange(null);
      target.value = "-";
      return;
    }

    const temSinal =
      permitirNegativo &&
      (texto.trimStart().startsWith("-") ||
        (sinalPendenteNegativo && !texto.includes("+")));

    const base = extrairCentavosDeDigitos(texto, { permitirNegativo: false });
    let proximo: number | null = base;
    if (base !== null && temSinal && base > 0) {
      proximo = -base;
    }

    if (proximo === null) {
      setSinalPendenteNegativo(permitirNegativo && texto.trimStart().startsWith("-"));
    } else {
      setSinalPendenteNegativo(proximo < 0);
    }

    onChange(proximo);
    target.value =
      proximo === null
        ? sinalPendenteNegativo && permitirNegativo
          ? "-"
          : ""
        : formatarMascaraBRL(proximo);
  }

  return (
    <div className="relative flex items-center">
      <span
        className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-bold text-zinc-600"
        aria-hidden="true"
      >
        R$
      </span>
      <input
        id={id}
        ref={ref}
        value={textoExibido}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        name={name}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        aria-label={ariaLabel}
        className={`sketch-input font-mono-num w-full py-2.5 pl-10 pr-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none ${
          erro ? "sketch-input-erro" : ""
        } ${disabled ? "sketch-input-disabled" : ""}`}
        aria-invalid={erro ? "true" : undefined}
        aria-describedby={erro && erroId ? erroId : undefined}
        aria-errormessage={erro && erroId ? erroId : undefined}
        onKeyDown={aoPressionarTecla}
        onChange={aoDigitar}
      />
    </div>
  );
}
