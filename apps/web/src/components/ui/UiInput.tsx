import { useState, type ChangeEvent, type InputHTMLAttributes, type RefObject } from "react";
import { icones } from "@/app/icons";

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "type"> {
  value: string | number | null | undefined;
  onChange: (valor: string | number) => void;
  id?: string;
  type?: "text" | "password" | "number" | "date" | "month" | "email";
  prefixo?: string;
  mono?: boolean;
  mostrarToggleSenha?: boolean;
  erro?: string;
  erroId?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
}

export function UiInput({
  value,
  onChange,
  id,
  type = "text",
  placeholder,
  autoComplete,
  name,
  inputMode,
  maxLength,
  min,
  max,
  required = false,
  disabled = false,
  erro,
  erroId,
  prefixo,
  mono = false,
  mostrarToggleSenha = true,
  inputRef,
  className,
  ...props
}: Props) {
  const [senhaVisivel, setSenhaVisivel] = useState(false);
  const tipoEfetivo = type === "password" && mostrarToggleSenha && senhaVisivel ? "text" : type;
  const ehMonoespacado =
    mono || type === "number" || type === "date" || type === "month";
  const temToggleSenha = type === "password" && mostrarToggleSenha;

  function aoDigitar(evento: ChangeEvent<HTMLInputElement>) {
    const target = evento.target;
    if (type === "number") {
      onChange(target.value === "" ? "" : Number(target.value));
      return;
    }
    onChange(target.value);
  }

  return (
    <div className="relative flex items-center">
      {prefixo && (
        <span
          className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-bold text-zinc-600"
          aria-hidden="true"
        >
          {prefixo}
        </span>
      )}
      <input
        id={id}
        ref={inputRef}
        value={value ?? ""}
        type={tipoEfetivo}
        name={name}
        placeholder={placeholder}
        autoComplete={autoComplete}
        inputMode={inputMode}
        maxLength={maxLength}
        min={min}
        max={max}
        required={required}
        disabled={disabled}
        className={`sketch-input w-full py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none ${
          prefixo ? "pl-10" : "px-3"
        } ${temToggleSenha ? "pr-10" : "pr-3"} ${ehMonoespacado ? "font-mono-num" : ""} ${
          erro ? "sketch-input-erro" : ""
        } ${disabled ? "sketch-input-disabled" : ""} ${className ?? ""}`}
        aria-invalid={erro ? "true" : undefined}
        aria-describedby={erro && erroId ? erroId : undefined}
        aria-errormessage={erro && erroId ? erroId : undefined}
        onChange={aoDigitar}
        {...props}
      />
      {temToggleSenha && (
        <button
          type="button"
          className="absolute inset-y-0 right-1.5 my-auto flex h-8 w-8 items-center justify-center rounded-lg text-zinc-600 transition hover:bg-amber-100 hover:text-zinc-950"
          aria-label={senhaVisivel ? "Ocultar senha" : "Mostrar senha"}
          aria-pressed={senhaVisivel}
          onClick={() => setSenhaVisivel((v) => !v)}
        >
          {senhaVisivel ? (
            <icones.olhoFechado className="h-4 w-4" aria-hidden="true" />
          ) : (
            <icones.olhoAberto className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      )}
    </div>
  );
}
