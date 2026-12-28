import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

// Gera as imagens do manual da equipe de campo (docs/manuais/imagens/) a partir das telas de verdade, com os dados
// fictícios do banco local. Não é um teste: só roda com GERAR_MANUAL=1 (ver docs/manuais/README.md). Assim, as
// imagens acompanham as telas quando elas mudam.
test.skip(!process.env.GERAR_MANUAL, "Só gera as imagens do manual com GERAR_MANUAL=1.");
test.use({ deviceScaleFactor: 1 }); // imagens leves, no tamanho da tela do celular

const PASTA = "../docs/manuais/imagens";
const PIN = "246810";
const python = process.env.PYTHON || "python3";

const foto = (p: Page, nome: string) => p.screenshot({ path: `${PASTA}/${nome}.png` });

test("imagens do manual da coleta", async ({ browser }) => {
  test.setTimeout(120_000);
  mkdirSync(PASTA, { recursive: true });
  const dados = JSON.parse(execFileSync(python, ["tests/e2e/coleta_teste.py", "preparar"], { encoding: "utf8" })) as {
    campo: string;
    senha: string;
  };
  const contexto = await browser.newContext({
    geolocation: { latitude: -3.7361, longitude: -38.6531 },
    permissions: ["geolocation"],
  });
  const p = await contexto.newPage();
  p.on("dialog", (d) => void d.accept());
  const proxima = () => p.getByRole("button", { name: "Próxima" }).click();

  // 1 e 2. Primeira vez no aparelho: PIN e habilitação.
  await p.goto("/coleta");
  await expect(p.getByRole("heading", { name: "Crie um PIN de 6 números" })).toBeVisible();
  await foto(p, "1-pin");
  await p.getByLabel("PIN", { exact: true }).fill(PIN);
  await p.getByLabel("Repita o PIN").fill(PIN);
  await p.getByRole("button", { name: "Criar PIN" }).click();
  const soPin = p.getByRole("button", { name: "Usar só o PIN" });
  await expect(soPin.or(p.getByRole("heading", { name: "Entre com sua conta" }))).toBeVisible();
  if (await soPin.isVisible()) await soPin.click();
  await p.getByLabel("E-mail").fill(dados.campo);
  await p.getByLabel("Senha").fill(dados.senha);
  await p.getByRole("button", { name: "Entrar" }).click();
  await expect(p.getByRole("heading", { name: "Habilitar este aparelho" })).toBeVisible();
  await foto(p, "2-habilitar");
  await p.getByRole("button", { name: "Habilitar" }).click();
  await expect(p.getByRole("heading", { name: /^Olá, / })).toBeVisible({ timeout: 20_000 });
  await expect(p.getByText("Tudo enviado.")).toBeVisible();

  // 3. Sem internet: o aviso aparece.
  await contexto.setOffline(true);
  const aviso = p.getByRole("dialog", { name: "Você está sem internet" });
  await expect(aviso).toBeVisible();
  await foto(p, "3-sem-internet");
  await aviso.getByRole("button", { name: "Entendi" }).click();

  // 4 e 5. Um formulário preenchido sem internet.
  await p.getByRole("button", { name: "Novo formulário" }).click();
  await expect(p.getByText("Passo 1 de 6")).toBeVisible();
  await p.getByLabel("Município").selectOption({ label: "Caucaia" });
  await p.getByLabel("Localidade (distrito, comunidade ou sítio)").fill("Sítio Esperança");
  await foto(p, "4-pergunta");
  await proxima();
  await p.getByRole("radio", { name: "Não" }).check();
  await proxima();
  // Uma "foto" de exemplo, desenhada no próprio navegador.
  const exemplo = await p.evaluate(() => {
    const c = Object.assign(document.createElement("canvas"), { width: 480, height: 320 });
    const g = c.getContext("2d")!;
    g.fillStyle = "#cfe3c8";
    g.fillRect(0, 0, 480, 320);
    g.fillStyle = "#1f3d2b";
    g.font = "bold 32px sans-serif";
    g.textAlign = "center";
    g.fillText("Foto de exemplo", 240, 170);
    return c.toDataURL("image/png").split(",")[1];
  });
  await p
    .getByLabel("Escolher arquivo: Foto da frente do imóvel")
    .setInputFiles({ name: "frente.png", mimeType: "image/png", buffer: Buffer.from(exemplo, "base64") });
  await expect(p.getByRole("img", { name: "Foto registrada" })).toBeVisible();
  await foto(p, "4b-foto");
  await proxima();
  await p.getByRole("textbox", { name: /Nome de quem respondeu/ }).fill("Maria Fictícia");
  await proxima();
  await proxima(); // vídeo: opcional
  await p.getByRole("button", { name: "Finalizar formulário" }).click();
  await expect(p.getByRole("heading", { name: "Formulário guardado" })).toBeVisible();
  await foto(p, "5-guardado");

  // 6. De volta ao início: o formulário espera a internet.
  await p.getByRole("button", { name: "Voltar ao início" }).click();
  await expect(p.getByText(/1 item guardado espera envio/)).toBeVisible();
  await foto(p, "6-espera-envio");

  // 7. A cópia de segurança, para quando a internet demora.
  await p.getByRole("button", { name: "Cópia de segurança" }).click();
  await expect(p.getByRole("button", { name: "Salvar cópia de segurança" })).toBeVisible();
  await foto(p, "7-copia");
  await p.getByRole("button", { name: "← Voltar" }).click();

  // 8. Com internet, tudo é enviado.
  await contexto.setOffline(false);
  await p.getByRole("button", { name: "Enviar e atualizar agora" }).click();
  await expect(p.getByText("Tudo enviado.")).toBeVisible({ timeout: 30_000 });
  await foto(p, "8-enviado");
  await contexto.close();
});
