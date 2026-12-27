import Link from "next/link";
import { ControleTamanhoLetra } from "./TamanhoLetra";

export function Marca() {
  return (
    <span aria-hidden="true" className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-sol">
      <svg viewBox="0 0 24 24" className="size-6" fill="#872F12">
        <path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" />
      </svg>
    </span>
  );
}

export function Cabecalho({ titulo, subtitulo, direita }: { titulo: string; subtitulo?: string; direita?: React.ReactNode }) {
  return (
    <header className="bg-terra-700 text-white">
      <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
        <Link href="/" className="flex min-w-0 flex-1 items-center gap-3" aria-label="Página inicial">
          <Marca />
          <span className="min-w-0">
            <span className="block truncate text-lg leading-tight font-bold">{titulo}</span>
            {subtitulo && <span className="block truncate text-sm text-white/90">{subtitulo}</span>}
          </span>
        </Link>
        {direita}
      </div>
      <div className="h-2 bg-sol" />
    </header>
  );
}

export function CabecalhoComLetra(props: { titulo: string; subtitulo?: string }) {
  return <Cabecalho {...props} direita={<ControleTamanhoLetra claro />} />;
}
