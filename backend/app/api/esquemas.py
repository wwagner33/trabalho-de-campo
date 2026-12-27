"""Tipos de entrada comuns às rotas."""

from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, StringConstraints

Nome = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
Email = Annotated[EmailStr, AfterValidator(str.lower)]
Papel = Literal["coordenador", "pesquisador", "campo"]
Perfil = Literal["administrador", "pesquisador", "campo"]


class Entrada(BaseModel):
    model_config = ConfigDict(extra="forbid")
