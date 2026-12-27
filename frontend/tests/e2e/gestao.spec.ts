import { execFileSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";

// Fluxos da Fase 1 com a API e o Supabase locais de verdade. Todos os dados são fictícios.
const SENHA = "senha-ficticia-longa";
const sufixo = randomBytes(4).toString("hex");
const EMAIL = `maria-${sufixo}@exemplo.br`;

test.describe.configure({ mode: "serial" });

let admin: Page;
let maria: Page;
let linkMaria = "";
let enderecoPesquisa = "";

async function semViolacoesGraves(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const graves = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}

async function abrir(browser: Browser) {
  return (await browser.newContext()).newPage();
}

async function criarSenha(page: Page, endereco: string) {
  await page.goto(endereco);
  await page.getByLabel("Nova senha").fill(SENHA);
  await page.getByLabel("Repita a senha").fill(SENHA);
  await semViolacoesGraves(page);
  await page.getByRole("button", { name: "Salvar e entrar" }).click();
  await expect(page.getByRole("heading", { name: "Minhas pesquisas" })).toBeVisible();
}

/** Código TOTP (RFC 6238), como o aplicativo do celular o calcularia. */
function totp(segredo: string, passo = 0) {
  const bits = [...segredo.replace(/=+$/, "")]
    .map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0"))
    .join("");
  const chave = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + passo));
  const h = createHmac("sha1", chave).update(contador).digest();
  const n = (h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1_000_000;
  return String(n).padStart(6, "0");
}

test.beforeAll(async ({ browser }) => {
  const python = process.env.PYTHON || "python3";
  const codigo = execFileSync(python, ["tests/e2e/admin_teste.py"], { encoding: "utf8" }).trim();
  admin = await abrir(browser);
  maria = await abrir(browser);
  await criarSenha(admin, `/acesso#${codigo}`);
});

test("sem sessão, a gestão leva à tela de entrada", async ({ page }) => {
  await page.goto("/pesquisas");
  await expect(page.getByRole("heading", { name: "Entrar" })).toBeVisible();
  await semViolacoesGraves(page);
  await page.getByLabel("E-mail").fill("ninguem@exemplo.br");
  await page.getByLabel("Senha").fill("qualquer-senha");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText("E-mail ou senha incorretos.")).toBeVisible();
});

test("a administração convida, e o link vale uma única vez", async ({ page }) => {
  await admin.getByRole("link", { name: "Administração" }).click();
  await admin.getByLabel("Nome").fill("Maria Fictícia");
  await admin.getByLabel("E-mail").fill(EMAIL);
  await admin.getByRole("button", { name: "Gerar convite" }).click();
  linkMaria = await admin.getByLabel("Link de acesso").inputValue();
  await semViolacoesGraves(admin);
  await criarSenha(maria, linkMaria);
  await expect(maria.getByRole("link", { name: "Nova pesquisa" })).toBeHidden();
  await expect(maria.getByRole("link", { name: "Administração" })).toBeHidden();
  await page.goto(linkMaria);
  await expect(page.getByText(/já foi usado ou venceu/)).toBeVisible();
});

test("o pedido de perfil de pesquisador é decidido pela administração", async () => {
  await maria.getByRole("link", { name: "Meu perfil" }).click();
  await semViolacoesGraves(maria);
  await maria.getByRole("button", { name: "Pedir perfil de pesquisador" }).click();
  await expect(maria.getByText(/Aguarde a administração/)).toBeVisible();
  await admin.getByRole("button", { name: "Pedidos" }).click();
  await admin.getByRole("listitem").filter({ hasText: EMAIL }).getByRole("button", { name: /Aceitar/ }).click();
  await expect(admin.getByText(EMAIL)).toBeHidden();
  await semViolacoesGraves(admin);
  await maria.goto("/pesquisas");
  await expect(maria.getByRole("link", { name: "Nova pesquisa" })).toBeVisible();
});

test("cria a pesquisa com Caucaia (100), Brejo Santo (50) e Maranguape (20): meta total de 170", async () => {
  await maria.getByRole("link", { name: "Nova pesquisa" }).click();
  await maria.getByLabel("Nome da pesquisa").fill(`Pesquisa fictícia ${sufixo}`);
  await maria.getByLabel("Início da coleta").fill("2026-12-01");
  await maria.getByLabel("Fim da coleta").fill("2099-12-31");
  await semViolacoesGraves(maria);
  await maria.getByRole("button", { name: "Continuar" }).click();

  await expect(maria.locator("path[data-codigo]")).toHaveCount(184);
  for (const [busca, nome, meta] of [
    ["caucaia", "Caucaia", "100"],
    ["brejo santo", "Brejo Santo", "50"],
  ]) {
    await maria.getByLabel("Buscar município").fill(busca);
    await maria.getByRole("checkbox", { name: nome }).check();
    await maria.getByLabel(`Meta de ${nome}`).fill(meta);
  }
  await maria.locator('path[data-codigo="2307700"]').click(); // Maranguape, pelo mapa
  await maria.getByLabel("Meta de Maranguape").fill("20");
  await expect(maria.getByText("Meta total: 170 formulários")).toBeVisible();
  await semViolacoesGraves(maria);
  await maria.getByRole("button", { name: "Criar pesquisa e continuar" }).click();

  await maria.getByLabel("Nome").fill("João Fictício");
  await maria.getByLabel("E-mail").fill(`joao-${sufixo}@exemplo.br`);
  await maria.getByRole("button", { name: "Incluir na equipe" }).click();
  await expect(maria.getByLabel("Link de acesso")).toHaveValue(/\/acesso#.{40,}/);
  await expect(maria.getByText("⏳ Ainda não entrou")).toBeVisible();
  await semViolacoesGraves(maria);
  await maria.getByRole("button", { name: "Continuar" }).click();
  await maria.getByRole("link", { name: "Ver a pesquisa" }).click();
  await expect(maria.getByText("Meta total: 170 formulários")).toBeVisible();
  await semViolacoesGraves(maria);
  enderecoPesquisa = maria.url();
});

test("quem não é membro não abre a pesquisa, nem a administração", async () => {
  await admin.goto(enderecoPesquisa);
  await expect(admin.getByText("Pesquisa não encontrada.")).toBeVisible();
});

test("edita as metas, inicia e encerra a coleta", async () => {
  maria.on("dialog", (d) => void d.accept());
  await maria.getByRole("button", { name: "Editar metas" }).click();
  await maria.getByLabel("Meta de Maranguape").fill("30");
  await maria.getByRole("button", { name: "Salvar metas" }).click();
  await expect(maria.getByText("Meta total: 180 formulários")).toBeVisible();
  await maria.getByRole("button", { name: "Iniciar coleta" }).click();
  await expect(maria.getByText("Em coleta")).toBeVisible();
  await maria.getByRole("button", { name: "Encerrar coleta" }).click();
  await expect(maria.getByText("Encerrada")).toBeVisible();
  await expect(maria.getByRole("button", { name: "Editar dados" })).toBeHidden();
});

test("com o código de segurança ativado, a senha sozinha não basta", async ({ page }) => {
  await maria.goto("/perfil");
  await maria.getByRole("button", { name: "Ativar código de segurança" }).click();
  await expect(maria.locator("code")).toBeVisible();
  const segredo = await maria.locator("code").innerText();
  await maria.getByLabel(/Código de 6 números/).fill(totp(segredo));
  await maria.getByRole("button", { name: "Confirmar" }).click();
  await expect(maria.getByText("✔ Ativado")).toBeVisible();

  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(EMAIL);
  await page.getByLabel("Senha").fill(SENHA);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByLabel("Código de segurança")).toBeVisible();
  await semViolacoesGraves(page);
  await page.goto("/pesquisas"); // tentar pular o código volta para a entrada
  await expect(page.getByLabel("Código de segurança")).toBeVisible();
  // O código seguinte: cada código só é aceito uma vez.
  await page.getByLabel("Código de segurança").fill(totp(segredo, 1));
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByRole("heading", { name: "Minhas pesquisas" })).toBeVisible();
});

test("as telas cabem em um celular de 360 px, sem rolagem lateral", async () => {
  await maria.setViewportSize({ width: 360, height: 740 });
  for (const rota of ["/pesquisas", "/pesquisas/nova", "/perfil", enderecoPesquisa]) {
    await maria.goto(rota);
    await expect(maria.getByRole("heading", { level: 1 })).toBeVisible();
    const sobra = await maria.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sobra, rota).toBeLessThanOrEqual(0);
  }
});

test("sair encerra a sessão", async () => {
  await maria.getByRole("button", { name: "Sair" }).click();
  await expect(maria.getByRole("heading", { name: "Entrar" })).toBeVisible();
  await maria.goto("/pesquisas");
  await expect(maria.getByRole("heading", { name: "Entrar" })).toBeVisible();
});
