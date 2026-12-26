interface Props {
  checked: boolean;
  onChange: (valor: boolean) => void;
  id?: string;
  label?: string;
  disabled?: boolean;
}

export function UiSwitch({ checked, onChange, id, label, disabled = false }: Props) {
  function alternar() {
    if (disabled) return;
    onChange(!checked);
  }
  return (
    <div className="inline-flex items-center gap-2.5">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-[#1f1f23] shadow-[2px_2px_0_#1f1f23] transition-colors ${
          checked ? "bg-[#a7f3d0]" : "bg-[#ece6d8]"
        } ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
        onClick={alternar}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-[#1f1f23] transition-transform duration-150 ${
            checked ? "translate-x-5" : "translate-x-0.5"
          }`}
          aria-hidden="true"
        />
      </button>
      {label && (
        <label
          htmlFor={id}
          className="cursor-pointer select-none text-xs font-bold text-zinc-900 sm:text-sm"
        >
          {label}
        </label>
      )}
    </div>
  );
}
