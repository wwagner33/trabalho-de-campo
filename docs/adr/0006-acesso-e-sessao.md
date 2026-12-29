# ADR 0006 — Contas, sessão e chaves das pesquisas

- **Situação:** aceita na Fase 1 (27/12/2026); sujeita à validação do coordenador
- **Contexto:** a Fase 1 exige entrada só por convite (D4), segundo fator opcional, efeito imediato ao desativar uma conta e um par de chaves por pesquisa (D24).
- **Decisões:**
  1. O navegador conversa com o Supabase Auth apenas para entrar, renovar a sessão e usar o segundo fator (`@supabase/auth-js`). Todo o resto passa pela API. O endereço e a chave pública do Supabase são entregues pela API (`/configuracao-publica`), sem variáveis fixadas no build.
  2. A API confere a assinatura do token com as chaves públicas do projeto (JWKS, algoritmos assimétricos) e consulta, a cada requisição, se a sessão ainda existe, se a conta está ativa e se o segundo fator foi cumprido. Custo: uma consulta a mais; ganho: sair, desativar ou trocar a senha vale na hora.
  3. O link de convite ou de nova senha leva 256 bits aleatórios depois do `#` do endereço, parte que o navegador não envia ao servidor. O banco guarda só o resumo SHA-256. O link vale 72 horas e um único uso; um novo cancela o anterior.
  4. A coordenação só refaz links de convites que ela mesma criou e que ainda não foram usados. Links para contas já ativas são exclusivos da administração, para que ninguém tome a conta de outra pessoa.
  5. A chave privada de cada pesquisa (RSA de 3.072 bits) é gravada cifrada com AES-256-GCM e o segredo `CHAVE_CIFRA_PESQUISAS`, com o identificador da pesquisa como dado autenticado.
  6. SQL explícito, executado pelo SQLAlchemy, sem mapeamento objeto-relacional: as regras ficam legíveis e o volume é pequeno.
- **Consequências:** a API depende de ler `auth.sessions` e `auth.mfa_factors`, tabelas internas do Supabase; uma mudança nelas seria acusada pelos testes de integração. **Perder `CHAVE_CIFRA_PESQUISAS` torna ilegíveis as cópias de segurança da coleta (Fase 3):** guardar uma cópia fora da Vercel.
