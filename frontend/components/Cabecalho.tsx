import Image from "next/image";
import Link from "next/link";
import marca from "./marca-ccterra.png";
import { ControleTamanhoLetra } from "./TamanhoLetra";

export function Marca() {
  // Logotipo do Projeto Cientista Chefe Terra. Decorativo: o link ao redor já tem nome acessível.
  // Importado estaticamente: vai para /_next/static e fica guardado para uso sem internet.
  return (
    <Image src={marca} alt="" width={40} height={40} unoptimized priority className="size-10 shrink-0 rounded-full" />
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
