// Fila serial (padrão "escritor único"): toda leitura-alteração-gravação de um registro do banco local passa por
// aqui, uma de cada vez e na ordem de chegada.
//
// Motivo: decifrar e cifrar são operações assíncronas fora do IndexedDB, e uma transação do IndexedDB termina
// sozinha quando fica sem pedidos pendentes (W3C Indexed Database API 3.0, seção 2.7); não dá para manter a
// transação aberta durante a cifragem. Sem a fila, a sincronização poderia ler um formulário, a pessoa gravar uma
// resposta nova e a sincronização gravar por cima a versão antiga (atualização perdida).
let fila: Promise<unknown> = Promise.resolve();

export function emFila<T>(tarefa: () => Promise<T>): Promise<T> {
  const resultado = fila.then(tarefa);
  fila = resultado.catch(() => undefined); // uma falha não trava as tarefas seguintes
  return resultado;
}

/**
 * Gravação coalescida ("o último vence"): enquanto a gravação de uma chave espera a vez na fila, um valor mais novo
 * toma o lugar do anterior em vez de entrar na fila outra vez. Quem digita 15 letras não enfileira 15 decifragens,
 * cifragens e gravações do formulário inteiro: no máximo uma em curso e uma à espera, já com o valor mais recente.
 * Na Fase 6, isso tirou o salvamento automático de 185 ms (mediana) para baixo da meta de 100 ms num celular
 * intermediário (plano, seção 8.4). Todos os pedidos coalescidos recebem a mesma promessa, cumprida quando o valor
 * deles (ou um mais novo) estiver gravado.
 */
export function coalescer<V>(gravar: (chave: string, valor: V) => Promise<void>): (chave: string, valor: V) => Promise<void> {
  const esperando = new Map<string, { valor: V; promessa: Promise<void> }>();
  return (chave, valor) => {
    const ja = esperando.get(chave);
    if (ja) {
      ja.valor = valor;
      return ja.promessa;
    }
    const item = { valor } as { valor: V; promessa: Promise<void> };
    item.promessa = emFila(() => {
      esperando.delete(chave); // a partir daqui, um valor novo vai para uma gravação nova, depois desta
      return gravar(chave, item.valor);
    });
    esperando.set(chave, item);
    return item.promessa;
  };
}
