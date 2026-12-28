import Image from "next/image";
import Link from "next/link";
import marca from "./marca-ccterra.png";
import { ControleTamanhoLetra } from "./TamanhoLetra";

export function Marca() {
  // Logotipo do Projeto Cientista Chefe Terra. Decorativo: o link ao redor já tem nome acessível.
  // Importado estaticamente: vai para /_next/static e fica guardado para uso sem internet.
  // Prioridade baixa e sem pré-carga: em rede móvel lenta, não disputa a banda com os scripts da página
  // (medição da Fase 6); o tamanho é fixo, então a chegada posterior não desloca nada.
  return (
    <Image src={marca} alt="" width={40} height={40} unoptimized loading="eager" fetchPriority="low" className="size-10 shrink-0 rounded-full" />
  );
}

export function Cabecalho({
  titulo,
  subtitulo,
  direita,
  largo = false,
}: {
  titulo: string;
  subtitulo?: string;
  direita?: React.ReactNode;
  largo?: boolean;
}) {
  return (
    <header className="bg-terra-700 text-white">
      <div className={`mx-auto flex items-center gap-3 px-4 py-3 ${largo ? "max-w-5xl" : "max-w-3xl"}`}>
        <Link href="/" className="flex min-w-0 flex-1 items-center gap-3">
          <Marca />
          <span className="sr-only">Página inicial:</span>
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
