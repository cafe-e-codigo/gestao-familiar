import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { icones } from "@/app/icons";

interface Props {
  value: File | null;
  onChange: (arquivo: File | null) => void;
  id?: string;
  accept?: string;
  titulo?: string;
  subtitulo?: string;
  erro?: string;
}

export function UiFileDropzone({
  value,
  onChange,
  id,
  accept,
  titulo = "Clique para escolher ou solte o arquivo aqui",
  subtitulo = "Formatos aceitos: .pdf ou .xlsx (máximo 10 MB)",
  erro,
}: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [arrastando, setArrastando] = useState(false);

  const tamanhoFormatado = (() => {
    if (!value) return "";
    if (value.size < 1024) return `${value.size} B`;
    if (value.size < 1024 * 1024) return `${(value.size / 1024).toFixed(1)} KB`;
    return `${(value.size / (1024 * 1024)).toFixed(2)} MB`;
  })();

  function aoSelecionar(evento: ChangeEvent<HTMLInputElement>) {
    onChange(evento.target.files?.[0] ?? null);
  }

  function aoSoltar(evento: DragEvent<HTMLDivElement>) {
    setArrastando(false);
    const arq = evento.dataTransfer?.files?.[0] ?? null;
    if (arq) onChange(arq);
  }

  function limpar() {
    if (inputRef.current) inputRef.current.value = "";
    onChange(null);
  }

  return (
    <div>
      <div
        className={`sketch-hachure relative rounded-xl border-2 border-dashed p-4 text-center transition ${
          erro
            ? "border-rose-600 bg-rose-50"
            : arrastando
              ? "border-[#1f1f23] bg-[#a7f3d0]/40"
              : "border-[#1f1f23] bg-white hover:bg-[#faf7f0]"
        }`}
        onDragOver={(evento) => {
          evento.preventDefault();
          setArrastando(true);
        }}
        onDragLeave={(evento) => {
          evento.preventDefault();
          setArrastando(false);
        }}
        onDrop={(evento) => {
          evento.preventDefault();
          aoSoltar(evento);
        }}
      >
        <input
          id={id}
          ref={inputRef}
          type="file"
          accept={accept}
          className="sr-only"
          onChange={aoSelecionar}
        />

        {!value ? (
          <div
            className="flex cursor-pointer flex-col items-center gap-2 py-1"
            onClick={() => inputRef.current?.click()}
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#1f1f23] bg-[#fde68a] shadow-[2px_2px_0_#1f1f23]">
              <icones.upload className="h-5 w-5 text-[#1f1f23]" aria-hidden="true" />
            </span>
            <span className="text-xs font-bold text-zinc-950 underline-offset-2 hover:underline">
              {titulo}
            </span>
            <p className="text-[11px] text-zinc-600">{subtitulo}</p>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 text-left">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-[#1f1f23] bg-[#a7f3d0]">
                <icones.confirmar className="h-4 w-4 text-[#1f1f23]" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-zinc-950">{value.name}</p>
                <p className="font-mono-num text-[11px] text-zinc-600">{tamanhoFormatado}</p>
              </div>
            </div>
            <button
              type="button"
              className="nb-chip shrink-0 bg-white px-2.5 py-1 text-xs font-bold text-zinc-900 hover:bg-rose-100"
              onClick={limpar}
            >
              Trocar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
