import { expect, test, type BrowserContext, type Page } from "@playwright/test";

// PNG 1×1 válido, usado como "foto" de teste.
const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function abrirColetaComServiceWorker(page: Page) {
  await page.goto("/coleta/teste");
  await expect(page.getByRole("heading", { name: "Teste do aparelho" })).toBeVisible();
  // Espera o service worker terminar de guardar os arquivos (instalação concluída e ativo).
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    if (!reg.active) throw new Error("service worker sem ativação");
  });
}

function cartao(page: Page, titulo: string) {
  return page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: new RegExp(titulo) }) });
}

function avisoSemInternet(page: Page) {
  return page.getByRole("dialog", { name: "Você está sem internet" });
}

// O aviso aparece toda vez que o aplicativo abre ou fica sem internet; a pessoa toca em "Entendi".
async function fecharAviso(page: Page) {
  await expect(avisoSemInternet(page)).toBeVisible();
  await avisoSemInternet(page).getByRole("button", { name: "Entendi" }).click();
  await expect(avisoSemInternet(page)).toBeHidden();
}

async function ficarSemInternet(context: BrowserContext, page: Page, { fechar = true } = {}) {
  await context.setOffline(true);
  await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
  if (fechar && new URL(page.url()).pathname.startsWith("/coleta")) await fecharAviso(page);
}

async function recarregarSemInternet(page: Page) {
  await page.reload();
  await fecharAviso(page);
}

test("a página inicial mostra que o serviço de dados está funcionando", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Pesquisas de campo/ })).toBeVisible();
  await expect(page.getByText(/Serviço de dados funcionando/)).toBeVisible();
});

test("a API responde pelo mesmo endereço, sob /api/v1", async ({ request }) => {
  const r = await request.get("/api/v1/saude");
  expect(r.ok()).toBeTruthy();
  expect((await r.json()).situacao).toBe("ok");
});

test("a coleta abre sem internet depois da primeira visita", async ({ page, context }) => {
  await abrirColetaComServiceWorker(page);
  await ficarSemInternet(context, page);
  await recarregarSemInternet(page);
  await expect(page.getByRole("heading", { name: "Teste do aparelho" })).toBeVisible();
  await expect(page.getByText("○ Sem internet")).toBeVisible();
  await expect(cartao(page, "Abre sem internet")).toContainText("Concluído");
  await expect(cartao(page, "Abre sem internet")).toContainText("Aberto sem internet");
});

test("sem internet, o aplicativo de coleta leva à tela de teste antes de habilitar o aparelho", async ({ page, context }) => {
  // O ícone instalado abre /coleta (o aplicativo da Fase 3); o reteste em modo avião precisa chegar ao teste por ali.
  await abrirColetaComServiceWorker(page);
  await page.goto("/coleta");
  await expect(page.getByRole("heading", { name: "Crie um PIN de 6 números" })).toBeVisible();
  await ficarSemInternet(context, page);
  await recarregarSemInternet(page);
  await page.getByRole("link", { name: "Teste do aparelho" }).click();
  await fecharAviso(page);
  await expect(page.getByRole("heading", { name: "Teste do aparelho" })).toBeVisible();
  await expect(cartao(page, "Abre sem internet")).toContainText("Concluído");
});

test("o aviso de como não perder os dados aparece toda vez que fica sem internet", async ({ page, context }) => {
  await abrirColetaComServiceWorker(page);
  await expect(avisoSemInternet(page)).toBeHidden();
  await ficarSemInternet(context, page, { fechar: false });
  await expect(avisoSemInternet(page)).toContainText("Não limpe os dados do navegador");
  await expect(avisoSemInternet(page)).toContainText("Salve uma cópia de segurança");
  await fecharAviso(page);
  // A faixa continua visível e reabre as orientações.
  await page.getByRole("button", { name: "Como não perder os dados" }).click();
  await fecharAviso(page);
  // Volta a internet: some a faixa. Cai de novo: o aviso reaparece.
  await context.setOffline(false);
  await expect(page.getByRole("button", { name: "Como não perder os dados" })).toBeHidden();
  await ficarSemInternet(context, page, { fechar: false });
  await expect(avisoSemInternet(page)).toBeVisible();
  // Ao abrir o aplicativo já sem internet, o aviso também aparece.
  await recarregarSemInternet(page);
});

test("outra página, sem internet, mostra o aviso e o caminho para a coleta", async ({ page, context }) => {
  await abrirColetaComServiceWorker(page);
  await ficarSemInternet(context, page);
  await page.goto("/pagina-que-nao-foi-guardada");
  await expect(page.getByRole("heading", { name: "Você está sem internet" })).toBeVisible();
});

test("respostas da API não ficam guardadas no aparelho", async ({ page, context }) => {
  await abrirColetaComServiceWorker(page);
  // Garante que a página já é controlada pelo service worker antes de chamar a API.
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  const online = await page.evaluate(async () => (await fetch("/api/v1/saude")).status);
  expect(online).toBe(200);
  await ficarSemInternet(context, page);
  const semRede = await page.evaluate(async () => {
    try {
      return (await fetch("/api/v1/saude")).status;
    } catch {
      return "sem resposta";
    }
  });
  expect(semRede).toBe("sem resposta");
  const caches = await page.evaluate(async () => (await self.caches.keys()).join(","));
  expect(caches).not.toContain("apis");
});

test("guarda e confere 100 formulários sem internet", async ({ page, context }) => {
  await abrirColetaComServiceWorker(page);
  await ficarSemInternet(context, page);
  await page.getByRole("button", { name: "Guardar 100 formulários" }).click();
  await expect(cartao(page, "Guarda 100 formulários")).toContainText("100 formulários gravados e conferidos");
});

test("guarda 10 fotos e mostra as miniaturas", async ({ page }) => {
  await abrirColetaComServiceWorker(page);
  const arquivos = Array.from({ length: 10 }, (_, i) => ({ name: `foto-${i + 1}.png`, mimeType: "image/png", buffer: PNG_1X1 }));
  await page.locator('input[type="file"][multiple]').setInputFiles(arquivos);
  await expect(cartao(page, "Guarda 10 fotos")).toContainText("10 de 10 fotos guardadas");
  await expect(cartao(page, "Guarda 10 fotos")).toContainText("Concluído");
  await expect(page.getByRole("img", { name: /Foto de teste/ })).toHaveCount(10);
});

test("obtém a localização sem internet", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: -3.7319, longitude: -38.5267, accuracy: 8 });
  await abrirColetaComServiceWorker(page);
  await ficarSemInternet(context, page);
  await page.getByRole("button", { name: "Obter localização" }).click();
  await expect(cartao(page, "Localização sem internet")).toContainText("Obtida sem internet");
  await expect(cartao(page, "Localização sem internet")).toContainText("precisão de 8 m");
});

test("protege com PIN e desbloqueia sem internet", async ({ page, context }) => {
  await abrirColetaComServiceWorker(page);
  await page.getByRole("button", { name: "Proteger o aplicativo" }).first().click();
  await page.getByLabel("PIN", { exact: true }).fill("135790");
  await page.getByLabel("Repita o PIN").fill("135790");
  await page.getByRole("button", { name: "Salvar PIN" }).click();
  const soPin = page.getByRole("button", { name: "Usar só o PIN" });
  if (await soPin.isVisible().catch(() => false)) await soPin.click();
  await expect(page.getByText("Proteção ativada com PIN.")).toBeVisible();

  await ficarSemInternet(context, page);
  await page.getByRole("button", { name: "Bloquear agora" }).click();
  await page.getByRole("button", { name: "Desbloquear", exact: true }).click();
  await expect(page.getByText("Digite os 6 números do PIN.")).toBeVisible();
  await page.getByLabel(/Digite o PIN/).fill("000000");
  await page.getByRole("button", { name: "Desbloquear", exact: true }).click();
  await expect(page.getByText(/PIN incorreto\. Restam 4 tentativas/)).toBeVisible();
  await page.getByLabel(/Digite o PIN/).fill("135790");
  await page.getByRole("button", { name: "Desbloquear", exact: true }).click();
  await expect(cartao(page, "Desbloqueio sem internet")).toContainText("Desbloqueado com PIN, sem internet");
});

test("desbloqueia com biometria (autenticador virtual) sem internet", async ({ page, context }) => {
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true },
  });
  await abrirColetaComServiceWorker(page);
  await page.getByRole("button", { name: "Proteger o aplicativo" }).first().click();
  await page.getByLabel("PIN", { exact: true }).fill("246802");
  await page.getByLabel("Repita o PIN").fill("246802");
  await page.getByRole("button", { name: "Salvar PIN" }).click();
  await page.getByRole("button", { name: "Sim, usar digital ou rosto" }).click();
  await expect(page.getByText("Proteção ativada com PIN e digital ou rosto.")).toBeVisible();

  await ficarSemInternet(context, page);
  await page.getByRole("button", { name: "Bloquear agora" }).click();
  await page.getByRole("button", { name: "Desbloquear com digital ou rosto" }).click();
  await expect(cartao(page, "Desbloqueio sem internet")).toContainText("Desbloqueado com digital ou rosto, sem internet");
});

test("o cartão 6 leva ao formulário do PIN, e o PIN fica salvo mesmo se a digital falhar", async ({ page, context }) => {
  // Autenticador que existe, mas recusa a verificação: simula a digital que falha no aparelho.
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: false },
  });
  await abrirColetaComServiceWorker(page);
  await cartao(page, "Desbloqueio sem internet").getByRole("button", { name: "Proteger o aplicativo primeiro" }).click();
  await expect(page.getByLabel("PIN", { exact: true })).toBeInViewport();
  await page.getByLabel("PIN", { exact: true }).fill("112233");
  await page.getByLabel("Repita o PIN").fill("112233");
  await page.getByRole("button", { name: "Salvar PIN" }).click();
  await expect(page.getByText("PIN salvo. O aplicativo já está protegido.")).toBeVisible();
  await expect(cartao(page, "Desbloqueio sem internet").getByRole("button", { name: "Bloquear agora" })).toBeVisible();
  await page.getByRole("button", { name: "Sim, usar digital ou rosto" }).click();
  await expect(page.getByText("Não foi possível ativar a digital ou o rosto")).toBeVisible();
  // Ao reabrir, o aplicativo pede o PIN: a proteção foi gravada.
  await page.reload();
  await expect(page.getByLabel(/Digite o PIN/)).toBeVisible();
});

test("confere os dados depois de 'reiniciar' (recarregar sem internet)", async ({ page, context }) => {
  await abrirColetaComServiceWorker(page);
  await page.getByRole("button", { name: "Guardar 100 formulários" }).click();
  await expect(cartao(page, "Guarda 100 formulários")).toContainText("Concluído");
  await page.getByRole("button", { name: "Marcar antes de reiniciar" }).click();
  // Como a pessoa no campo: só reinicia depois de ver a confirmação de que a marca foi guardada.
  await expect(cartao(page, "Dados após reiniciar")).toContainText("Marcado em");
  await ficarSemInternet(context, page);
  await recarregarSemInternet(page);
  await page.getByRole("button", { name: "Já reiniciei: conferir" }).click();
  await expect(cartao(page, "Dados após reiniciar")).toContainText("continuam guardados 100 formulários");
});

test("verifica o armazenamento e compartilha o resultado", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await abrirColetaComServiceWorker(page);
  await page.getByRole("button", { name: "Verificar armazenamento" }).click();
  await expect(cartao(page, "Armazenamento protegido")).toContainText("Em uso:");
  await page.evaluate(() => Object.defineProperty(navigator, "share", { value: undefined, configurable: true }));
  await page.getByRole("button", { name: "Compartilhar resultado" }).click();
  await expect(page.getByText("Resultado copiado.")).toBeVisible();
  const texto = await page.evaluate(() => navigator.clipboard.readText());
  expect(texto).toContain("Teste do aparelho — Plataforma Trabalho de Campo (Fase 0)");
  expect(texto).toContain("8. Armazenamento protegido:");
});

test("o tamanho da letra pode ser aumentado e é lembrado", async ({ page }) => {
  await page.goto("/coleta/teste");
  await page.getByRole("button", { name: /aumentar letra/ }).first().click();
  await expect(page.locator("html")).toHaveAttribute("data-letra", "maior");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-letra", "maior");
});
