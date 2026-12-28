# ADR 0008 — Coleta: dados cifrados no aparelho, sincronização idempotente e cópia de segurança

- **Situação:** aceita na Fase 3 (27/12/2026); sujeita à validação do coordenador (decisões D34 a D42)
- **Contexto:** a Fase 3 transforma a prova da Fase 0 no aplicativo de coleta (plano, seção 6.3). Os requisitos que moldam o desenho são: funcionar sem internet por dias; não perder nem duplicar formulários quando a conexão cai no meio do envio; não deixar respostas legíveis no aparelho sem o desbloqueio (D22); gravar de forma durável (D23); oferecer uma cópia de segurança que só o servidor abre (D20, D24); e respeitar o limite de 4,5 MB por pedido das funções da Vercel (VERCEL, 2026a).
- **Decisões:**
  1. **Chave de dados envolvida.** Cada aparelho gera uma chave AES-256-GCM aleatória (DWORKIN, 2007). Ela nunca é gravada às claras: fica cifrada (*wrapKey*, W3C, 2017) por uma chave derivada do PIN com PBKDF2-HMAC-SHA-512 e 220 mil iterações, valor recomendado pela OWASP (2026), e, onde o aparelho oferece a extensão PRF da WebAuthn (W3C, 2026b), também por uma chave derivada do segredo biométrico com HKDF-SHA-256 (KRAWCZYK; ERONEN, 2010). Formulários, fotos, áudios, vídeos e relatórios são cifrados com essa chave. O lugar de cada registro entra como dado autenticado adicional, o que impede trocar o conteúdo cifrado de um registro pelo de outro. A chave só existe na memória enquanto o aplicativo está aberto e desbloqueado.
  2. **Bloqueio.** O aplicativo bloqueia depois de 5 minutos sem uso. Cinco erros de PIN impõem uma pausa de 30 s, e a contagem sobrevive ao fechamento do aplicativo. "Esqueci o PIN" apaga os dados do aparelho, porque sem o PIN não há como abrir a chave.
  3. **Aparelho identificado por segredo próprio.** Ao habilitar o aparelho, a API devolve um identificador e um segredo aleatório de 256 bits, mostrado uma única vez. O servidor guarda apenas o resumo SHA-256 e compara em tempo constante. Todo pedido do aplicativo leva a sessão da conta e o cabeçalho `X-Aparelho`. A revogação (pela própria pessoa ou pela administração) vale no contato seguinte. O aparelho consulta a própria situação sem depender da sessão e, se a revogação pedir, apaga os dados locais. Um aparelho pertence a uma pessoa: entrar com outra conta exige apagar os dados.
  4. **Sincronização idempotente.** Formulário, revisão, arquivo e relatório recebem no aparelho um identificador UUID. O servidor responde item a item (`aceito`, `ja_recebido` ou `rejeitado`, com o motivo) e grava cada revisão uma única vez. Os lotes têm até 50 formulários, 20 relatórios e 3,5 MB de JSON. Um formulário só passa a "enviado" quando todos os seus arquivos chegam. Repetir um envio interrompido não duplica nada.
  5. **Arquivos direto ao Storage.** O aplicativo pede uma URL assinada de envio (SUPABASE, 2026), envia o arquivo e confirma. Na confirmação, o servidor confere o tipo e o tamanho declarados contra o objeto gravado. Os limites são os da especificação (imagem 10 MB, só JPEG, com a foto reduzida a 2.000 px no lado maior; áudio 10 MB; vídeo 20 MB; anexo do relatório 10 MB, em PDF, DOCX ou TXT) e valem nos dois lados. Há também uma cota de vídeo por pesquisa, de 200 MB, ajustável. Quem usa rede móvel pode deixar os arquivos "só a pedido".
  6. **Gravação durável e escritor único.** O IndexedDB é aberto com durabilidade estrita (W3C, 2026a; DEXIE, 2026). Uma transação do IndexedDB se encerra sozinha quando espera por algo que não é o próprio banco, como a cifra (W3C, 2026a). Por isso, cada leitura, cifra e gravação de um formulário passa por uma **fila serial**, e o salvamento automático e a sincronização nunca escrevem ao mesmo tempo. Sem a fila, a sincronização gravava "enviado" sobre uma edição feita no mesmo instante (defeito reproduzido e corrigido nesta fase).
  7. **Cópia de segurança TDC1.** O arquivo tem um cabeçalho às claras sem dados pessoais (pesquisa, pessoa, aparelho, data, parte, quantidade de formulários e soma SHA-256) e o conteúdo cifrado com AES-256-GCM, usando o próprio cabeçalho como dado autenticado. A chave do arquivo vai cifrada com RSA-OAEP-SHA-256 (MORIARTY et al., 2016) pela chave pública da pesquisa. Cada parte tem até 50 MB. A importação na web confere a pesquisa, a soma e cada formulário, e grava pelo mesmo caminho da sincronização, sem duplicar. A pessoa que coletou continua como autora das revisões importadas.
  8. **Período e prazo (P9).** O aplicativo não começa formulário fora do período. O servidor aceita o formulário iniciado dentro do período até 7 dias depois do fim. Passado esse prazo, a pesquisa sai do pacote do aparelho, e os formulários já enviados são apagados com aviso; os não enviados ficam.
  9. **Histórico do navegador.** O botão "voltar" do celular troca de tela por `history.pushState`, preservando o estado interno do roteador do Next.js em cada entrada (VERCEL, 2026b). Sem esse estado, o Next recarrega a página ao voltar e a chave de dados, que só existe na memória, se perde.
- **Padrões de projeto** (preferência do coordenador, D33). Cada um foi escolhido pelo problema que resolve:

| Padrão | Onde | Problema evitado |
|---|---|---|
| Fila serial / escritor único (THOMPSON, 2011) | `frontend/lib/coleta/fila.ts` | Atualizações perdidas entre o salvamento automático e a sincronização |
| Voo único (*single flight*; GO AUTHORS, 2026) | `sincronizar()` | Duas sincronizações simultâneas (botão, retorno da rede e relógio) enviando o mesmo lote |
| Método-modelo e Estratégia (GAMMA et al., 1994) | `enviarRemessa` com as remessas `FORMULARIOS` e `RELATORIOS` | Dois laços de envio quase iguais divergindo com o tempo |
| Estratégia | `PREPARO` por tipo de mídia (`CampoMidia.tsx`) | Regras de foto, áudio e vídeo misturadas num só bloco condicional |
| Repositório (FOWLER, 2002) | consultas de `frontend/lib/coleta/banco.ts` | Telas dependentes de tabelas e índices do IndexedDB |
| Fachada | `frontend/lib/coleta/acoes.ts` | Telas chamando cifra, fila e banco diretamente |
| Observador | `sessao.ts` com `useSyncExternalStore` | Telas desatualizadas depois do bloqueio automático |
| Instância única preguiçosa | `banco()` | Várias conexões ao mesmo banco, que bloqueiam a troca de versão |

- **Consequências:**
  - Um PIN de 6 números tem 1 milhão de combinações. Quem copiar o banco do aparelho pode testá-las fora dele. As 220 mil iterações encarecem cada tentativa, mas não impedem o ataque. A biometria com PRF (segredo de 256 bits) não tem esse limite. Onde ela não existe, o PIN protege contra o uso casual, não contra a perícia do aparelho (seção 6.3.6 do plano).
  - Sem rede, a revogação não alcança o aparelho; ela vale no contato seguinte.
  - A chave privada da pesquisa nunca sai do servidor: um arquivo de cópia extraviado não expõe os entrevistados (BRASIL, 2018, art. 46). Em contrapartida, só a plataforma abre a cópia.
  - O envio simples de arquivos pode falhar em redes muito instáveis. O envio retomável (seção 6.3.4) fica para depois do piloto, se ele mostrar falhas.

## Referências

BRASIL. Lei nº 13.709, de 14 de agosto de 2018. Lei Geral de Proteção de Dados Pessoais (LGPD). **Diário Oficial da União**: Brasília, DF, 15 ago. 2018. Disponível em: <https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm>. Acesso em: 27 dez. 2026.

DEXIE. **Dexie constructor**: option `chromeTransactionDurability`. 2026. Disponível em: <https://dexie.org/docs/Dexie/Dexie>. Acesso em: 27 dez. 2026.

DWORKIN, M. **Recommendation for block cipher modes of operation**: Galois/Counter Mode (GCM) and GMAC. Gaithersburg: National Institute of Standards and Technology, 2007. (NIST Special Publication 800-38D). DOI: 10.6028/NIST.SP.800-38D.

FOWLER, M. **Patterns of enterprise application architecture**. Boston: Addison-Wesley, 2002.

GAMMA, E. et al. **Design patterns**: elements of reusable object-oriented software. Reading: Addison-Wesley, 1994.

GO AUTHORS. **Package singleflight**. 2026. Disponível em: <https://pkg.go.dev/golang.org/x/sync/singleflight>. Acesso em: 27 dez. 2026.

KRAWCZYK, H.; ERONEN, P. **RFC 5869**: HMAC-based Extract-and-Expand Key Derivation Function (HKDF). IETF, 2010. Disponível em: <https://www.rfc-editor.org/rfc/rfc5869>. Acesso em: 27 dez. 2026.

MORIARTY, K. et al. **RFC 8017**: PKCS #1: RSA Cryptography Specifications Version 2.2. IETF, 2016. Disponível em: <https://www.rfc-editor.org/rfc/rfc8017>. Acesso em: 27 dez. 2026.

OWASP. **Password Storage Cheat Sheet**. 2026. Disponível em: <https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html>. Acesso em: 27 dez. 2026.

SUPABASE. **JavaScript reference**: createSignedUploadUrl. 2026. Disponível em: <https://supabase.com/docs/reference/javascript/storage-from-createsigneduploadurl>. Acesso em: 27 dez. 2026.

THOMPSON, M. **Single Writer Principle**. Mechanical Sympathy, set. 2011. Disponível em: <https://mechanical-sympathy.blogspot.com/2011/09/single-writer-principle.html>. Acesso em: 27 dez. 2026.

VERCEL. **Vercel Functions limits**. 2026a. Disponível em: <https://vercel.com/docs/functions/limitations>. Acesso em: 27 dez. 2026.

VERCEL. **Linking and navigating**: Native History API. Next.js Docs, 2026b. Disponível em: <https://nextjs.org/docs/app/getting-started/linking-and-navigating#native-history-api>. Acesso em: 27 dez. 2026.

W3C. **Web Cryptography API**. W3C Recommendation, 26 jan. 2017. Disponível em: <https://www.w3.org/TR/WebCryptoAPI/>. Acesso em: 27 dez. 2026.

W3C. **Indexed Database API 3.0**: transaction durability. W3C Working Draft, 30 out. 2026a. Disponível em: <https://www.w3.org/TR/IndexedDB/>. Acesso em: 27 dez. 2026.

W3C. **Web Authentication**: an API for accessing Public Key Credentials, Level 3. Pseudo-random function extension (prf). W3C Recommendation, 25 ago. 2026b. Disponível em: <https://www.w3.org/TR/webauthn-3/>. Acesso em: 27 dez. 2026.
