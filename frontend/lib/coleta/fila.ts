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
