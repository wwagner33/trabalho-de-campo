#!/usr/bin/env bash
# Cópia de segurança cifrada do banco (Fase 6; ADR 0011, D60).
#
# Segue o roteiro da documentação do Supabase (SUPABASE, 2026e): três arquivos gerados pelo `supabase db dump`
# (papéis, estrutura e dados), depois empacotados e cifrados com o age para uma chave pública (VALSORDA, 2026).
# Só quem tem a chave privada, guardada fora do GitHub, abre a cópia. Os arquivos de mídia (Storage) não entram:
# o banco guarda apenas os metadados deles (ver docs/operacao/copia-do-banco.md).
#
# Uso:
#   URL_DO_BANCO=postgresql://...  DESTINATARIO_AGE=age1pq...  scripts/copia_do_banco.sh pasta-de-saida
#   Sem URL_DO_BANCO, copia o banco local (supabase start).
#
# Requer: Docker (o `supabase db dump` roda o pg_dump num contêiner da mesma versão do banco), npx e age.
set -euo pipefail

SAIDA="${1:?informe a pasta de saída}"
: "${DESTINATARIO_AGE:?informe a chave pública do age em DESTINATARIO_AGE}"
SUPABASE="npx --yes supabase@3.8.0"
ALVO=()
[ -n "${URL_DO_BANCO:-}" ] && ALVO=(--remote="$URL_DO_BANCO")

mkdir -p "$SAIDA"
TRABALHO="$(mktemp -d)"
trap 'rm -rf "$TRABALHO"' EXIT # o texto em claro nunca sai da pasta temporária
NOME="banco-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir "$TRABALHO/$NOME"

$SUPABASE db dump "${ALVO[@]}" -f "$TRABALHO/$NOME/roles.sql" --role-only
$SUPABASE db dump "${ALVO[@]}" -f "$TRABALHO/$NOME/schema.sql"
# As duas tabelas de vetores do Storage ficam fora, como na documentação: são recriadas pelo próprio serviço.
$SUPABASE db dump "${ALVO[@]}" -f "$TRABALHO/$NOME/data.sql" --use-copy --data-only \
  -x "storage.buckets_vectors" -x "storage.vector_indexes"

(cd "$TRABALHO/$NOME" && sha256sum roles.sql schema.sql data.sql > SHA256SUMS)
tar -C "$TRABALHO" -czf "$TRABALHO/$NOME.tar.gz" "$NOME"
age -r "$DESTINATARIO_AGE" -o "$SAIDA/$NOME.tar.gz.age" "$TRABALHO/$NOME.tar.gz"
echo "Cópia cifrada: $SAIDA/$NOME.tar.gz.age ($(wc -c < "$SAIDA/$NOME.tar.gz.age") bytes)"
