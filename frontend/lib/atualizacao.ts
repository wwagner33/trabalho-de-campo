// Consulta periódica do painel de monitoramento (plano, seção 6.4), sem React, para ser testada sem navegador.
//
// Padrões (ADR 0009):
// - Observador: `agendarConsultas` escuta o evento `visibilitychange`; com a aba escondida, não consulta; ao voltar,
//   consulta na hora e retoma o intervalo.
// - Voo único: `ConsultaUnica` nunca deixa uma consulta lenta se sobrepor à seguinte. Ao trocar o que se consulta
//   (outro município, por exemplo), a consulta em voo é abandonada e a resposta dela, quando chegar, é descartada.

export const INTERVALO_MS = 30_000;

/** O mínimo de `document` de que o agendador precisa. */
export interface Aba {
  readonly visibilityState: DocumentVisibilityState;
  addEventListener(tipo: "visibilitychange", ouvinte: () => void): void;
  removeEventListener(tipo: "visibilitychange", ouvinte: () => void): void;
}

/** Chama `consultar` a cada `intervalo` ms enquanto a aba estiver visível. Devolve a função que desliga tudo. */
export function agendarConsultas(consultar: () => void, intervalo: number, aba: Aba): () => void {
  let relogio: ReturnType<typeof setInterval> | undefined;
  const ligar = () => {
    clearInterval(relogio);
    relogio = aba.visibilityState === "visible" ? setInterval(consultar, intervalo) : undefined;
  };
  const aoMudarVisibilidade = () => {
    if (aba.visibilityState === "visible") consultar();
    ligar();
  };
  ligar();
  aba.addEventListener("visibilitychange", aoMudarVisibilidade);
  return () => {
    clearInterval(relogio);
    aba.removeEventListener("visibilitychange", aoMudarVisibilidade);
  };
}

export interface Ouvintes<T> {
  dados(d: T): void;
  erro(e: unknown): void;
  ocupado(sim: boolean): void;
}

export class ConsultaUnica<T> {
  private voo: Promise<void> | null = null;
  private geracao = 0;

  constructor(
    private carregar: () => Promise<T>,
    private readonly ouvintes: Ouvintes<T>,
  ) {}

  /** Passa a consultar outra coisa: abandona a consulta em voo e consulta de novo na hora. */
  trocar(carregar: () => Promise<T>): Promise<void> {
    this.carregar = carregar;
    this.geracao++;
    this.voo = null;
    return this.consultar();
  }

  /** Consulta, ou devolve a consulta que já está em voo. */
  consultar(): Promise<void> {
    if (this.voo) return this.voo;
    const minha = this.geracao;
    this.ouvintes.ocupado(true);
    const voo: Promise<void> = this.carregar()
      .then((d) => {
        if (minha === this.geracao) this.ouvintes.dados(d);
      })
      .catch((e: unknown) => {
        if (minha === this.geracao) this.ouvintes.erro(e);
      })
      .finally(() => {
        // Só a consulta atual se desmarca: uma abandonada não apaga a que a substituiu.
        if (this.voo !== voo) return;
        this.voo = null;
        this.ouvintes.ocupado(false);
      });
    this.voo = voo;
    return voo;
  }
}
