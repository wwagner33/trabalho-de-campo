import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { devices, expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";

// Critérios de aceite da Fase 3 (plano, seção 9.3), com a API, o Supabase e o Storage locais de verdade.
// O "celular" é um Pixel 7 emulado; a coordenação usa a web num segundo navegador. Dados fictícios.
test.describe.configure({ mode: "serial" });

const python = process.env.PYTHON || "python3";
const ajudante = (...args: string[]) => JSON.parse(execFileSync(python, ["tests/e2e/coleta_teste.py", ...args], { encoding: "utf8" }));
const contar = (pid: string) =>
  ajudante("contar", pid) as { formularios: number; revisoes: number; arquivos: number; da_copia: number };

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const PIN = "246810";

/** Sem violações graves ou críticas do axe-core (WCAG 2.2 A e AA), como nos testes da gestão. */
async function acessivel(page: Page, tela: string) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const graves = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`), tela).toEqual([]);
}
const LOCALIDADE = "Sítio Esperança";
const NOME = "Maria Fictícia";
const PESQUISA = "Pesquisa fictícia de campo";
const NO_CENTRO_DE_CAUCAIA = { latitude: -3.7361, longitude: -38.6531 };

let dados: { pesquisa: string; coordenacao: string; campo: string; senha: string };
let celular: BrowserContext;
let app: Page;
let web: Page;

const diaEmFortaleza = (deslocamento: number) => {
  const d = new Date(Date.now() + deslocamento * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(d);
};
const br = (iso: string) => iso.split("-").reverse().join("/");

const avisoSemInternet = (p: Page) => p.getByRole("dialog", { name: "Você está sem internet" });
async function fecharAviso(p: Page) {
  await expect(avisoSemInternet(p)).toBeVisible();
  await avisoSemInternet(p).getByRole("button", { name: "Entendi" }).click();
  await expect(avisoSemInternet(p)).toBeHidden();
}
async function ficarSemInternet() {
  await celular.setOffline(true);
  await expect.poll(() => app.evaluate(() => navigator.onLine)).toBe(false);
  await fecharAviso(app);
}
async function voltarInternet() {
  await celular.setOffline(false);
  await expect.poll(() => app.evaluate(() => navigator.onLine)).toBe(true);
}

const envio = () => app.getByRole("region", { name: "Envio" });
const cartaoPesquisa = () => app.getByRole("region", { name: PESQUISA });
const proxima = () => app.getByRole("button", { name: "Próxima" }).click();
// O Next.js mantém um elemento "alert" próprio (anúncio de rota): filtra-se pelo texto.
const alertaDoVideo = () => app.getByRole("alert").filter({ hasText: "O vídeo" });

async function entrarNaWeb(browser: Browser, email: string) {
  const { defaultBrowserType: _, ...computador } = devices["Desktop Chrome"];
  void _;
  const p = await (await browser.newContext(computador)).newPage();
  p.on("dialog", (d) => void d.accept());
  await p.goto("/entrar");
  await p.getByLabel("E-mail").fill(email);
  await p.getByLabel("Senha").fill(dados.senha);
  await p.getByRole("button", { name: "Entrar" }).click();
  await expect(p.getByRole("heading", { name: "Minhas pesquisas" })).toBeVisible();
  return p;
}

/** Preenche um formulário inteiro: Caucaia, "Não possui título", foto e nome. */
async function preencher({ foto = true, nome = NOME } = {}) {
  await app.getByLabel("Município").selectOption({ label: "Caucaia" });
  await app.getByLabel("Localidade (distrito, comunidade ou sítio)").fill(LOCALIDADE);
  await proxima();
  await app.getByRole("radio", { name: "Não" }).check();
  await proxima();
  if (foto) {
    await app.getByLabel("Escolher arquivo: Foto da frente do imóvel").setInputFiles({ name: "frente.png", mimeType: "image/png", buffer: PNG_1X1 });
    await expect(app.getByRole("img", { name: "Foto registrada" })).toBeVisible();
  }
  await proxima();
  await app.getByRole("textbox", { name: /Nome de quem respondeu/ }).fill(nome);
  await proxima();
  await proxima(); // vídeo: opcional
  await app.getByRole("button", { name: "Finalizar formulário" }).click();
  await expect(app.getByRole("heading", { name: "Formulário guardado" })).toBeVisible();
}

test.beforeAll(async ({ browser }) => {
  dados = ajudante("preparar");
  celular = await browser.newContext({ geolocation: NO_CENTRO_DE_CAUCAIA, permissions: ["geolocation"] });
  app = await celular.newPage();
  app.on("dialog", (d) => void d.accept());
});

test("habilita o aparelho: PIN, entrada com a conta e nome do aparelho", async () => {
  await app.goto("/coleta");
  await app.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    if (!reg.active) throw new Error("service worker sem ativação");
  });
  await expect(app.getByRole("heading", { name: "Crie um PIN de 6 números" })).toBeVisible();
  await acessivel(app, "criar PIN");
  await app.getByLabel("PIN", { exact: true }).fill(PIN);
  await app.getByLabel("Repita o PIN").fill(PIN);
  await app.getByRole("button", { name: "Criar PIN" }).click();
  const soPin = app.getByRole("button", { name: "Usar só o PIN" });
  const entrar = app.getByRole("heading", { name: "Entre com sua conta" });
  await expect(soPin.or(entrar)).toBeVisible();
  if (await soPin.isVisible()) await soPin.click();
  await app.getByLabel("E-mail").fill(dados.campo);
  await app.getByLabel("Senha").fill(dados.senha);
  await app.getByRole("button", { name: "Entrar" }).click();
  await expect(app.getByRole("heading", { name: "Habilitar este aparelho" })).toBeVisible();
  await expect(app.getByLabel("Nome do aparelho")).toHaveValue("Celular Android");
  await acessivel(app, "habilitar");
  await app.getByRole("button", { name: "Habilitar" }).click();
  await expect(app.getByRole("heading", { name: "Olá, Joana" })).toBeVisible({ timeout: 20_000 });
  await expect(cartaoPesquisa()).toBeVisible();
  await expect(envio()).toContainText("Tudo enviado.");
  await acessivel(app, "início");
});

test("20 formulários com foto, sem internet, sobrevivem a fechar e reabrir o aplicativo", async () => {
  test.setTimeout(300_000);
  await ficarSemInternet();
  await cartaoPesquisa().getByRole("button", { name: "Novo formulário" }).click();
  for (let i = 1; i <= 20; i++) {
    await expect(app.getByText("Passo 1 de 6")).toBeVisible();
    if (i === 1) await acessivel(app, "preenchimento");
    await preencher();
    if (i === 1) await acessivel(app, "formulário guardado");
    if (i < 20) await app.getByRole("button", { name: "Novo formulário" }).click();
  }
  await app.getByRole("button", { name: "Voltar ao início" }).click();
  await expect(envio()).toContainText(/20 itens guardados esperam envio \([\d,]+ (B|KB|MB) em arquivos\)\./);

  // Fecha o aplicativo e abre de novo, ainda sem internet: abre bloqueado, e o aviso já mostra o que espera envio.
  await app.close();
  app = await celular.newPage();
  app.on("dialog", (d) => void d.accept());
  await app.goto("/coleta");
  await expect(avisoSemInternet(app)).toContainText("Há 20 itens guardados neste aparelho esperando envio.");
  await fecharAviso(app);
  await expect(app.getByRole("heading", { name: "Desbloqueie para continuar" })).toBeVisible();
  await acessivel(app, "desbloqueio");
  await app.getByLabel("Digite o PIN").fill(PIN);
  await app.getByRole("button", { name: "Desbloquear" }).click();
  await expect(envio()).toContainText(/20 itens guardados esperam envio \([\d,]+ (B|KB|MB) em arquivos\)\./);
  await expect(cartaoPesquisa()).toContainText("20 formulários esperando envio");
});

test("no IndexedDB, nada se lê sem desbloquear o aplicativo", async () => {
  const bruto = await app.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok, erro) => {
      const r = indexedDB.open("coleta-terra");
      r.onsuccess = () => ok(r.result);
      r.onerror = () => erro(r.error);
    });
    const textos: string[] = [];
    const visitar = (v: unknown): void => {
      if (v instanceof ArrayBuffer || ArrayBuffer.isView(v)) textos.push(new TextDecoder().decode(v as ArrayBuffer));
      else if (typeof v === "string" || typeof v === "number") textos.push(String(v));
      else if (v && typeof v === "object") Object.values(v).forEach(visitar);
    };
    for (const nome of Array.from(db.objectStoreNames)) {
      const todos = await new Promise<unknown[]>((ok) => {
        const r = db.transaction(nome).objectStore(nome).getAll();
        r.onsuccess = () => ok(r.result);
      });
      todos.forEach(visitar);
    }
    db.close();
    return textos.join("\n");
  });
  expect(bruto.length).toBeGreaterThan(1000);
  for (const segredo of [LOCALIDADE, "Esperan", NOME, "Joana", dados.campo, "Possui título", PESQUISA]) expect(bruto).not.toContain(segredo);
});

test("a conexão cai no meio do envio: nada se perde e nada se duplica", async () => {
  test.setTimeout(180_000);
  // O servidor recebe o lote, mas a resposta não chega ao aparelho.
  await celular.route(
    "**/api/v1/coleta/sincronizar",
    async (rota) => {
      await rota.fetch();
      await rota.abort("connectionreset");
    },
    { times: 1 },
  );
  await voltarInternet();
  await expect(envio()).toContainText("Sem conexão com o serviço", { timeout: 30_000 });
  await expect(envio()).toContainText(/20 itens guardados esperam envio \([\d,]+ (B|KB|MB) em arquivos\)\./);
  expect(contar(dados.pesquisa).formularios).toBe(20);

  await envio().getByRole("button", { name: "Enviar e atualizar agora" }).click();
  await expect(envio()).toContainText("Tudo enviado.", { timeout: 120_000 });
  expect(contar(dados.pesquisa)).toMatchObject({ formularios: 20, revisoes: 20, arquivos: 20 });
});

test("arquivos acima do limite ou de tipo não aceito são recusados", async () => {
  await cartaoPesquisa().getByRole("button", { name: "Novo formulário" }).click();
  await app.getByLabel("Município").selectOption({ label: "Maranguape" });
  await proxima();
  await app.getByRole("radio", { name: "Não" }).check();
  await proxima();
  await proxima();
  await expect(app.getByText("✖ Resposta obrigatória.")).toBeVisible();
  await app.getByLabel("Escolher arquivo: Foto da frente do imóvel").setInputFiles({ name: "f.png", mimeType: "image/png", buffer: PNG_1X1 });
  await expect(app.getByRole("img", { name: "Foto registrada" })).toBeVisible();
  await proxima();
  await proxima();
  const video = app.getByLabel("Escolher arquivo: Vídeo do acesso");
  await video.setInputFiles({ name: "longo.mp4", mimeType: "video/mp4", buffer: Buffer.alloc(21 * 1024 * 1024) });
  await expect(alertaDoVideo()).toHaveText("O vídeo tem 21 MB e passa do limite de 20 MB. Grave um mais curto.");
  await video.setInputFiles({ name: "video.avi", mimeType: "video/x-msvideo", buffer: Buffer.alloc(1000) });
  await expect(alertaDoVideo()).toHaveText("O vídeo tem um tipo de arquivo que não é aceito.");
  await proxima();
  await app.getByRole("button", { name: "Descartar formulário" }).click();
  await expect(envio()).toContainText("Tudo enviado.");
});

test("retificação no aparelho: a web mostra data, autoria e motivo, e guarda a revisão anterior", async ({ browser }) => {
  test.setTimeout(120_000);
  await cartaoPesquisa().getByRole("button", { name: "Formulários" }).click();
  await expect(app.getByRole("region", { name: "Enviados (20)" })).toBeVisible();
  await acessivel(app, "formulários");
  await app.getByRole("region", { name: "Enviados (20)" }).getByRole("button").first().click();
  await app.getByRole("button", { name: "Retificar" }).click();
  await proxima();
  await app.getByRole("radio", { name: "Sim" }).check();
  await proxima();
  await app.getByRole("textbox", { name: /Ano do título/ }).fill("2020");
  for (let i = 0; i < 4; i++) await proxima();
  await app.getByLabel("Motivo da retificação (obrigatório)").fill("Ano do título informado depois");
  await app.getByRole("button", { name: "Salvar retificação" }).click();
  await expect(app.getByRole("heading", { name: "Formulário guardado" })).toBeVisible();
  await app.getByRole("button", { name: "Voltar ao início" }).click();
  await expect(envio()).toContainText("Tudo enviado.", { timeout: 30_000 });
  expect(contar(dados.pesquisa)).toMatchObject({ formularios: 20, revisoes: 21 });

  web = await entrarNaWeb(browser, dados.coordenacao);
  await web.getByRole("link", { name: PESQUISA }).first().click();
  await web.getByRole("link", { name: "Formulários recebidos" }).click();
  await web.getByRole("row").filter({ hasText: "Retificado (1×)" }).getByRole("link").click();
  await expect(web.getByText(/Retificação 1 · .* · Joana Fictícia \(Celular Android\)/)).toBeVisible();
  await expect(web.getByText("Motivo: Ano do título informado depois")).toBeVisible();
  const respostas = web.getByRole("region", { name: /Respostas · revisão 2 \(atual\)/ });
  await expect(respostas).toContainText("Sim");
  await expect(respostas).toContainText("2020");
  await web.getByRole("button", { name: "Ver esta revisão" }).click();
  await expect(web.getByRole("region", { name: "Respostas · revisão 1" })).toContainText("Não");
});

test("cópia de segurança feita sem internet é importada na web sem duplicar e só o servidor a abre", async () => {
  test.setTimeout(120_000);
  await ficarSemInternet();
  await cartaoPesquisa().getByRole("button", { name: "Novo formulário" }).click();
  await preencher({ nome: "Ana Fictícia" });
  await app.getByRole("button", { name: "Voltar ao início" }).click();
  await app.getByRole("button", { name: "Cópia de segurança" }).click();
  await expect(app.getByRole("region", { name: PESQUISA })).toBeVisible();
  await acessivel(app, "cópia de segurança");
  await app.getByRole("region", { name: PESQUISA }).getByRole("button", { name: "Salvar cópia de segurança" }).click();
  const baixar = app.getByRole("link", { name: /^Baixar copia-pesquisa-ficticia-de-campo-.*\.tdc/ });
  const [download] = await Promise.all([app.waitForEvent("download"), baixar.click()]);
  const caminho = test.info().outputPath("copia.tdc");
  await download.saveAs(caminho);
  const arquivo = readFileSync(caminho);
  expect(arquivo.subarray(0, 4).toString()).toBe("TDC1");
  for (const segredo of ["Ana Fict", "Esperan", "Joana"]) expect(arquivo.includes(Buffer.from(segredo))).toBe(false);

  await web.goto(`/pesquisas/${dados.pesquisa}/copias`);
  await web.getByLabel("Arquivos da cópia").setInputFiles(caminho);
  await web.getByRole("button", { name: "Importar" }).click();
  const resumo = web.getByRole("status").filter({ hasText: "Formulários:" });
  await expect(resumo).toContainText("Formulários: 1 novos, 20 já recebidos", { timeout: 30_000 });
  await expect(resumo).toContainText("Arquivos: 1 recuperados");
  expect(contar(dados.pesquisa)).toMatchObject({ formularios: 21, da_copia: 1, arquivos: 21 });

  // O aparelho, de volta à internet, envia o mesmo formulário: o servidor reconhece e não duplica.
  await app.getByRole("button", { name: "← Voltar" }).click();
  await voltarInternet();
  await expect(envio()).toContainText("Tudo enviado.", { timeout: 30_000 });
  expect(contar(dados.pesquisa).formularios).toBe(21);
});

test("relatório de campo escrito sem internet, com anexo, chega à coordenação", async () => {
  await ficarSemInternet();
  await cartaoPesquisa().getByRole("button", { name: "Relatório de campo" }).click();
  await expect(app.getByLabel("Título")).toBeVisible();
  await acessivel(app, "relatório de campo");
  await app.getByLabel("Título").fill("Visita a Caucaia");
  await app.getByLabel("Relatório", { exact: true }).fill("Três famílias ausentes; voltar na semana que vem.");
  const anexo = app.getByLabel("Ou anexe um arquivo (PDF, DOCX ou TXT, até 10 MB)");
  await anexo.setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: PNG_1X1 });
  await app.getByRole("button", { name: "Guardar relatório" }).click();
  await expect(app.getByText(/Use PDF, DOCX ou TXT de até 10 MB\./)).toBeVisible();
  await anexo.setInputFiles({ name: "roteiro.txt", mimeType: "text/plain", buffer: Buffer.from("Roteiro fictício da visita.") });
  await app.getByRole("button", { name: "Guardar relatório" }).click();
  await expect(app.getByText("Relatório guardado. Ele é enviado quando houver internet.")).toBeVisible();
  const lista = app.getByRole("region", { name: "Relatórios neste aparelho" });
  await expect(lista).toContainText("Esperando envio");

  await voltarInternet();
  await expect(lista).toContainText("Enviado", { timeout: 30_000 });
  await app.getByRole("button", { name: "← Voltar" }).click();
  await expect(envio()).toContainText("Tudo enviado.");

  await web.goto(`/pesquisas/${dados.pesquisa}/relatorios-campo`);
  const relatorio = web.getByRole("region", { name: "Visita a Caucaia" });
  await expect(relatorio).toContainText("Joana Fictícia");
  await expect(relatorio).toContainText("Três famílias ausentes");
  await expect(relatorio.getByRole("button", { name: "Abrir o anexo" })).toBeVisible();
});

test("fora do período, o aplicativo não começa formulário novo; encerrada a pesquisa, o já enviado sai do aparelho", async () => {
  ajudante("periodo", dados.pesquisa, diaEmFortaleza(-10), diaEmFortaleza(-1));
  await envio().getByRole("button", { name: "Enviar e atualizar agora" }).click();
  await expect(cartaoPesquisa()).toContainText(`A coleta terminou em ${br(diaEmFortaleza(-1))}.`);
  await expect(cartaoPesquisa().getByRole("button", { name: "Novo formulário" })).toBeDisabled();
  ajudante("periodo", dados.pesquisa, diaEmFortaleza(1), diaEmFortaleza(30));
  await envio().getByRole("button", { name: "Enviar e atualizar agora" }).click();
  await expect(cartaoPesquisa()).toContainText(`A coleta começa em ${br(diaEmFortaleza(1))}.`);
  // Encerrada e fora do prazo de envio (P9): os formulários já enviados saem do aparelho, com aviso.
  ajudante("periodo", dados.pesquisa, diaEmFortaleza(-40), diaEmFortaleza(-10));
  await envio().getByRole("button", { name: "Enviar e atualizar agora" }).click();
  await expect(envio()).toContainText(`Coleta encerrada em ${PESQUISA}.`);
  await expect(cartaoPesquisa()).toBeHidden();
  expect(contar(dados.pesquisa).formularios).toBe(21);
  ajudante("periodo", dados.pesquisa, diaEmFortaleza(-2), diaEmFortaleza(30));
  await envio().getByRole("button", { name: "Enviar e atualizar agora" }).click();
  await expect(cartaoPesquisa().getByRole("button", { name: "Novo formulário" })).toBeEnabled();
});

test("aparelho desligado pela pessoa não envia mais e apaga os dados guardados", async ({ browser }) => {
  test.setTimeout(120_000);
  await ficarSemInternet();
  await cartaoPesquisa().getByRole("button", { name: "Novo formulário" }).click();
  await preencher({ foto: true, nome: "Pessoa Que Não Chega" });
  await app.getByRole("button", { name: "Voltar ao início" }).click();
  await expect(envio()).toContainText(/1 item guardado espera envio \([\d,]+ (B|KB) em arquivos\)\./);

  const perfil = await entrarNaWeb(browser, dados.campo);
  await perfil.goto("/perfil");
  const aparelhos = perfil.getByRole("list", { name: "Meus aparelhos" });
  await aparelhos.getByRole("button", { name: "Desligar e apagar os dados" }).click();
  await expect(aparelhos).toContainText("Desligado em");

  await voltarInternet();
  await expect(app.getByRole("heading", { name: "Crie um PIN de 6 números" })).toBeVisible({ timeout: 30_000 });
  expect(contar(dados.pesquisa).formularios).toBe(21);
  // O banco local foi apagado; o que o aplicativo abriu de novo, para pedir o PIN, está vazio.
  const registros = await app.evaluate(
    () =>
      new Promise<number>((resolver, falhar) => {
        const pedido = indexedDB.open("coleta-terra");
        pedido.onerror = () => falhar(pedido.error);
        pedido.onsuccess = () => {
          const db = pedido.result;
          const lojas = [...db.objectStoreNames];
          if (!lojas.length) return resolver(0);
          const t = db.transaction(lojas, "readonly");
          let total = 0;
          for (const loja of lojas) t.objectStore(loja).count().onsuccess = (e) => (total += (e.target as IDBRequest<number>).result);
          t.oncomplete = () => resolver(total);
        };
      }),
  );
  expect(registros).toBe(0);
});
