# ADR 0005 — Coleta mantida na web, com cópia de segurança cifrada e aviso sem internet

- **Situação:** aceita (27/12/2026, decisões D19 a D24 do plano)
- **Contexto:** o coordenador perguntou se um aplicativo com SQLite local, empacotado com Electron ou ferramenta semelhante, daria mais independência e segurança à coleta do que a PWA atual (ADR 0002).
- **Alternativas avaliadas:**
  - **Electron:** descartado. Gera aplicativos para Windows, macOS e Linux, não para celulares (ELECTRON, 2026); na gestão e na análise, contrariaria o requisito de que o restante do sistema seja totalmente web.
  - **Capacitor com SQLite cifrado:** é a alternativa nativa mais segura, pois o plugin comunitário de SQLite cifra o banco com SQLCipher no Android e no iOS (CAPACITOR COMMUNITY, 2026), e reaproveita a interface atual. Custos: no Brasil, desde 30/09/2026, aparelhos Android certificados exigem aplicativos registrados por desenvolvedor verificado (ANDROID DEVELOPERS, 2026); no iOS, inscrição no programa de desenvolvedores da Apple, com anuidade de 99 USD e isenção possível para instituições de ensino credenciadas (APPLE, 2026), além de compilação em macOS; atualizações passam por loja ou TestFlight.
  - **Tauri 2:** suporta Android e iOS, mas o plugin SQL oficial não cifra o banco e exige Rust.
  - **React Native:** exigiria reescrever a interface.
- **Decisão:** manter a coleta como PWA (D19) e endurecê-la:
  1. cópia de segurança manual em arquivos cifrados com a chave pública da pesquisa, importados pela interface web (D20, D24);
  2. aviso sem internet toda vez que o aplicativo abre ou fica sem conexão, com faixa persistente (D21) — **implantado na Fase 0**;
  3. dados locais cifrados com AES-256-GCM, chave protegida pelo PIN e, onde houver, pela extensão PRF da WebAuthn (D22);
  4. gravação com durabilidade estrita, armazenamento persistente e entrega confirmada pelo servidor (D23).
- **Consequências:** sem custos de lojas nem de contas de desenvolvedor; atualizações imediatas. Permanecem os limites do navegador: a limpeza dos dados pelo próprio usuário apaga o que não foi enviado nem copiado (mitigado pelo aviso e pela cópia), e não há envio em segundo plano no iOS. No iPhone, a contagem de 7 dias sem uso que apaga dados do Safari não se aplica ao aplicativo instalado na tela inicial, mas a remoção por falta de espaço continua possível (WEBKIT, 2023).
- **Contingência:** se os testes em aparelhos (R1) mostrarem perda de dados, empacotar a mesma interface com Capacitor e SQLite cifrado.
