# Manuais

| Manual | Para quem |
|---|---|
| [`coleta.md`](coleta.md) | Equipe de campo: guia de uma página, ilustrado com as telas do aplicativo |
| [`coordenacao.md`](coordenacao.md) | Coordenação de pesquisa |
| [`administracao.md`](administracao.md) | Administração da plataforma |

Para imprimir o guia da equipe de campo, abra `coleta.md` no GitHub e imprima a página, ou converta-o com o Pandoc (`pandoc coleta.md -o coleta.pdf`).

## Imagens do guia da equipe de campo

As imagens de `imagens/` são capturas das telas de verdade, com os dados fictícios do banco local. Quando as telas mudarem, gere-as de novo, com o Supabase local ligado e o build feito (`make construir`):

```bash
cd frontend
GERAR_MANUAL=1 npx playwright test --project=manual
```

Sem `GERAR_MANUAL=1`, o projeto `manual` do Playwright é pulado, inclusive na integração contínua.
