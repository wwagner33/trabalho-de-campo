"""Regras da senha (ASVS 5.0, requisitos 6.2.1, 6.2.4, 6.2.5 e 6.2.8; OWASP, 2025).

- Pelo menos 10 caracteres (plano, seção 8.1), sem regras de composição: nada de exigir maiúscula, número ou
  símbolo, que levam a senhas previsíveis.
- No máximo 72 bytes, o limite do bcrypt, que o Supabase Auth usa para guardar a senha: acima disso, o serviço a
  recusa, e a senha nunca é cortada em silêncio. Acentos ocupam dois bytes.
- Fora da lista de senhas comuns: as 9.126 senhas de 10 caracteres ou mais (sem diferença entre maiúsculas e
  minúsculas) entre as 100 mil mais encontradas em vazamentos, segundo o Centro Nacional de Cibersegurança do
  Reino Unido (NCSC), na cópia do SecLists, licença MIT (MIESSLER; HADDIX; HUGO, 2026; aviso em
  `recursos/senhas-comuns.LICENSE.txt`). O requisito 6.2.4 pede
  pelo menos as 3.000 mais comuns que cabem na política de senha.

Verificação no servidor (requisito 2.2.2); a tela só repete a mensagem.
"""

from functools import cache
from pathlib import Path

MINIMO = 10
MAXIMO_BYTES = 72
_LISTA = Path(__file__).resolve().parents[1] / "recursos" / "senhas-comuns.txt"


@cache
def _comuns() -> frozenset[str]:
    """Carregada no primeiro uso: a partida a frio da API não paga a leitura dos 100 KB."""
    return frozenset(_LISTA.read_text(encoding="utf-8").splitlines())  # uma por linha; pode haver espaços


def problema(senha: str, email: str | None = None) -> str | None:
    """Mensagem curta para a pessoa, ou None se a senha serve."""
    if len(senha) < MINIMO:
        return f"A senha precisa ter pelo menos {MINIMO} caracteres."
    if len(senha.encode("utf-8")) > MAXIMO_BYTES:
        return "A senha é longa demais: use até 72 caracteres (cada letra com acento conta como dois)."
    if senha.casefold() in _comuns():
        return "Esta senha é muito usada e fácil de adivinhar. Escolha outra."
    if email and senha.casefold() == email.casefold():
        return "A senha não pode ser o seu e-mail."
    return None
