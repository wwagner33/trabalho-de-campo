# ADR 0002 — Coleta offline como PWA com Serwist e IndexedDB

- **Situação:** aceita (Fase 0, 27/12/2026)
- **Contexto:** a coleta precisa funcionar sem internet em Android e iOS, sem lojas de aplicativos (plano, seções 5.1 e 6.3).
- **Decisão:**
  - service worker gerado por `@serwist/turbopack` (compatível com o Turbopack, padrão do Next.js 16), servido em `/serwist/sw.js` com escopo `/`;
  - pré-armazenamento dos arquivos estáticos do build, das fontes, de `/coleta` e da página `/~offline`, com revisão igual ao commit;
  - `/coleta` é uma página estática que funciona como aplicação de página única no aparelho;
  - dados locais em IndexedDB (Dexie); fotos guardadas como `ArrayBuffer`, mais confiável no Safari;
  - `reloadOnOnline` desligado: voltar a ter internet nunca recarrega a tela no meio de um preenchimento;
  - chamadas a `/api/...` sempre vão à rede (`NetworkOnly`), sem guardar respostas no aparelho; os dados da coleta ficam no IndexedDB, sob controle do aplicativo.
- **Evidências:** 12 testes de ponta a ponta (Chrome emulando um Pixel 7) aprovados, incluindo abertura sem internet, 100 formulários, 10 fotos, localização, PIN e biometria (autenticador virtual) sem internet.
- **Pendente:** validação em aparelhos reais (`docs/testes/dispositivos.md`); iOS sem aparelho disponível (D17).
