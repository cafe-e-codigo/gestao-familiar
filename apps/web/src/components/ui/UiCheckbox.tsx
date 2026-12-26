interface Props {
  checked: boolean;
  onChange: (valor: boolean) => void;
  id?: string;
  label?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

export function UiCheckbox({
  checked,
  onChange,
  id,
  label,
  ariaLabel,
  disabled = false,
}: Props) {
  return (
    <label
      htmlFor={id}
      className={`group inline-flex min-h-[28px] select-none items-center gap-2.5 ${
        disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
      }`}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel ?? label}
        className="peer sr-only"
        onChange={(evento) => onChange(evento.target.checked)}
      />
      <span
        className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[6px] border-2 border-[#1f1f23] shadow-[2px_2px_0_#1f1f23] transition peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#047857] ${
          checked ? "bg-[#a7f3d0]" : "bg-white group-hover:bg-[#faf7f0]"
        }`}
        aria-hidden="true"
      >
        <svg className="h-3.5 w-3.5 text-[#1f1f23]" viewBox="0 0 16 16" fill="none">
          <path
            d="M3 8.5L6.5 12L13 4.5"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`sketch-check-path ${checked ? "sketch-check-path--ativo" : ""}`}
          />
        </svg>
      </span>
      {label && <span className="text-xs font-bold text-zinc-900 sm:text-sm">{label}</span>}
    </label>
  );
}
