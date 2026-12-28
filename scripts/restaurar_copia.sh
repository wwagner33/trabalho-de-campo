#!/usr/bin/env bash
# Restauração da cópia cifrada do banco num projeto vazio do Supabase (Fase 6; ADR 0011, D60).
#
# Abre a cópia com a chave privada do age, confere as somas SHA-256 e aplica os três arquivos numa única
# transação, com os gatilhos desligados durante a carga dos dados, como na documentação (SUPABASE, 2026e).
#
# Uso:
#   URL_DESTINO=postgresql://...  scripts/restaurar_copia.sh banco-AAAAMMDDTHHMMSSZ.tar.gz.age chave-age.txt
#
# O destino precisa ser um projeto NOVO e vazio, com as migrações ainda não aplicadas: a estrutura vem da cópia.
# Ao fim, privilegios_apos_restaurar.sql repõe o isolamento dos papéis anon e authenticated, que a cópia não traz,
# e confere o resultado; se algo sobrar, a transação inteira é desfeita.
# Requer: age e psql; sem psql instalado, usa o psql da imagem oficial postgres:17 pelo Docker.
set -euo pipefail

COPIA="${1:?informe o arquivo .tar.gz.age}"
CHAVE="${2:?informe o arquivo da chave privada do age}"
: "${URL_DESTINO:?informe a URL do banco de destino em URL_DESTINO}"

TRABALHO="$(mktemp -d)"
trap 'rm -rf "$TRABALHO"' EXIT
age -d -i "$CHAVE" -o "$TRABALHO/copia.tar.gz" "$COPIA"
tar -C "$TRABALHO" -xzf "$TRABALHO/copia.tar.gz"
PASTA="$(find "$TRABALHO" -mindepth 1 -maxdepth 1 -type d -name 'banco-*' | head -1)"
(cd "$PASTA" && sha256sum -c SHA256SUMS)
cp "$(dirname "$0")/privilegios_apos_restaurar.sql" "$PASTA/"

if command -v psql > /dev/null; then
  PSQL=(psql)
  ARQUIVOS="$PASTA"
else
  MONTAGEM="$PASTA"
  command -v cygpath > /dev/null && MONTAGEM="$(cygpath -m "$PASTA")" # Git Bash no Windows
  PSQL=(docker run --rm -v "$MONTAGEM:/copia:ro" postgres:17 psql)
  ARQUIVOS=/copia
fi

# MSYS_NO_PATHCONV: no Git Bash, impede que /copia vire um caminho do Windows.
MSYS_NO_PATHCONV=1 "${PSQL[@]}" \
  --single-transaction \
  --variable ON_ERROR_STOP=1 \
  --file "$ARQUIVOS/roles.sql" \
  --file "$ARQUIVOS/schema.sql" \
  --command 'SET session_replication_role = replica' \
  --file "$ARQUIVOS/data.sql" \
  --command 'RESET session_replication_role' \
  --file "$ARQUIVOS/privilegios_apos_restaurar.sql" \
  --dbname "$URL_DESTINO"
echo "Restauração concluída."
