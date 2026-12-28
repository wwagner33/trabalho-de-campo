import { execFileSync } from "node:child_process";
import AxeBuilder from "@axe-core/playwright";
import { devices, expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";

// Critérios de aceite da Fase 4 (plano, seção 9.4), com a API e o Supabase locais de verdade e dados fictícios
// preparados por monitoramento_teste.py pelo mesmo caminho do aplicativo de coleta.
// O mapa de fundo do OpenStreetMap não é baixado nos testes (política de uso dos servidores da OSMF): as imagens
// são trocadas por um quadrado vazio.
test.describe.configure({ mode: "serial" });

const python = process.env.PYTHON || "python3";
const ajudante = (...args: string[]) =>
  JSON.parse(execFileSync(python, ["tests/e2e/monitoramento_teste.py", ...args], { encoding: "utf8" }));

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
// Contagem independente do plano de envios do preparador: o painel tem de chegar aos mesmos números.
const RECEBIDOS: Record<string, number> = { Caucaia: 90, "Brejo Santo": 50, Maranguape: 30 };
const METAS: Record<string, number> = { Caucaia: 100, "Brejo Santo": 50, Maranguape: 20 };
const pct = (n: number, meta: number) =>
  `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(Math.round((1000 * n) / meta) / 10)}%`;
const soma = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

let dados: { pesquisa: string; grande: string; coordenacao: string; campo: string; outra: string; senha: string };
let web: Page;

async function semViolacoesGraves(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const graves = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}

async function semMapaDeFundo(contexto: BrowserContext) {
  await contexto.route("https://tile.openstreetmap.org/**", (r) => r.fulfill({ contentType: "image/png", body: PNG_1X1 }));
}

async function entrar(browser: Browser, email: string, aparelho = devices["Desktop Chrome"]) {
  const { defaultBrowserType: _, ...opcoes } = aparelho;
  void _;
  const contexto = await browser.newContext(opcoes);
  await semMapaDeFundo(contexto);
  const p = await contexto.newPage();
  await p.goto("/entrar");
  await p.getByLabel("E-mail").fill(email);
  await p.getByLabel("Senha").fill(dados.senha);
  await p.getByRole("button", { name: "Entrar" }).click();
  await expect(p.getByRole("heading", { name: "Minhas pesquisas" })).toBeVisible();
  return p;
}

const mapa = (p: Page) => p.getByRole("region", { name: /^Mapa com/ });
const linha = (p: Page, nome: string) => p.getByRole("row").filter({ has: p.getByRole("rowheader", { name: nome }) });

test.beforeAll(async ({ browser }) => {
  test.setTimeout(180_000);
  dados = ajudante("preparar");
  web = await entrar(browser, dados.coordenacao);
});

test.afterAll(async () => {
  await web?.context().close();
});

test("percentuais do painel conferem com uma contagem independente", async () => {
  await web.goto(`/pesquisas/${dados.pesquisa}`);
  await web.getByRole("link", { name: "Monitoramento" }).click();
  await expect(web.getByRole("heading", { name: "Monitoramento", level: 1 })).toBeVisible();
  await expect(web.getByRole("heading", { name: "Progresso geral" })).toBeVisible();
  await expect(web.getByTestId("recebidos")).toHaveText(String(soma(RECEBIDOS)));
  await expect(web.getByTestId("percentual")).toHaveText(pct(soma(RECEBIDOS), soma(METAS)));
  for (const nome of Object.keys(METAS)) {
    const celulas = linha(web, nome).getByRole("cell");
    await expect(celulas.nth(0)).toHaveText(String(RECEBIDOS[nome]));
    await expect(celulas.nth(1)).toHaveText(String(METAS[nome]));
    await expect(celulas.nth(2)).toHaveText(pct(RECEBIDOS[nome], METAS[nome]));
  }
  // Todos os 170 têm localização e viram pontos no mapa; os três municípios aparecem coloridos.
  await expect(mapa(web)).toHaveAttribute("data-pontos", "170");
  await expect(web.locator(".mapa-monitoramento path.leaflet-interactive, .mapa-monitoramento canvas").first()).toBeAttached();

  // Por pessoa: metade de cada, e o que o aparelho da Ana informou que espera envio.
  await expect(linha(web, "Ana Fictícia").getByRole("cell").nth(0)).toHaveText("85");
  await expect(linha(web, "Bia Fictícia").getByRole("cell").nth(0)).toHaveText("85");
  await expect(linha(web, "Ana Fictícia").getByRole("cell").nth(2)).toContainText("3 formulários (informado em");
  await expect(linha(web, "Bia Fictícia").getByRole("cell").nth(2)).toHaveText("Sem informação");

  // Evolução diária: a tabela soma os mesmos 170.
  await web.getByText("Ver em tabela").click();
  const dias = web.getByRole("table").filter({ has: web.getByRole("columnheader", { name: "Total até o dia" }) });
  await expect(dias.getByRole("row").last().getByRole("cell").last()).toHaveText("170");

  // Escolhido um município, tudo passa a mostrar só os números dele.
  await web.getByRole("combobox", { name: "Município" }).selectOption({ label: "Caucaia" });
  await expect(web.getByRole("heading", { name: "Progresso em Caucaia" })).toBeVisible();
  await expect(web.getByTestId("recebidos")).toHaveText("90");
  await expect(web.getByTestId("percentual")).toHaveText(pct(90, 100));
  await expect(mapa(web)).toHaveAttribute("data-pontos", "90");
  // De volta a todos, pelo botão com o nome do município na tabela.
  await linha(web, "Caucaia").getByRole("button", { name: "Caucaia" }).click();
  await expect(web.getByRole("heading", { name: "Progresso geral" })).toBeVisible();
  await expect(web.getByTestId("recebidos")).toHaveText("170");
  await semViolacoesGraves(web);
});

test("ponto fora do município informado é sinalizado no painel e no mapa", async () => {
  const sinal = web.getByRole("listitem").filter({ hasText: "Ponto fora do município informado" });
  await expect(sinal).toContainText("1 formulário");
  await expect(web.getByRole("listitem").filter({ hasText: "Sem localização" })).toContainText("Nenhum");
  // No mapa: o agrupamento que o contém tem o selo "!"; aproximando, aparece o ponto com o sinal e o balão.
  const comSinal = mapa(web).getByRole("button", { name: /^Formulário com sinal de qualidade/ });
  for (let i = 0; i < 10 && !(await comSinal.count()); i++) {
    const grupo = mapa(web).getByRole("button", { name: /agrupados, 1 com sinal de qualidade/ });
    await expect(grupo).toHaveCount(1);
    await expect(grupo.locator(".mapa-grupo-sinal")).toHaveText("!");
    await grupo.click();
    await web.waitForTimeout(500);
  }
  await expect(comSinal).toHaveCount(1);
  await expect(comSinal).toHaveAccessibleName("Formulário com sinal de qualidade: Ponto fora do município informado");
  await comSinal.click();
  const balao = web.locator(".leaflet-popup-content");
  await expect(balao).toContainText("⚠ Ponto fora do município informado");
  await expect(balao).toContainText("Caucaia");
  await balao.getByRole("link", { name: "Abrir o formulário" }).click();
  await expect(web).toHaveURL(new RegExp(`/pesquisas/${dados.pesquisa}/envios/`));
  await web.goBack();
  await expect(web.getByTestId("recebidos")).toHaveText("170");
});

test("a equipe de campo vê só o próprio progresso", async ({ browser }) => {
  const ana = await entrar(browser, dados.campo);
  await ana.goto(`/pesquisas/${dados.pesquisa}/monitoramento`);
  await expect(ana.getByRole("heading", { name: "Seu progresso" })).toBeVisible();
  await expect(ana.getByTestId("recebidos")).toHaveText("85");
  await expect(ana.getByText("Só os formulários enviados por você.")).toBeVisible();
  await expect(ana.getByRole("heading", { name: "Seus envios" })).toBeVisible();
  await expect(linha(ana, "Ana Fictícia")).toBeVisible();
  await expect(ana.getByText("Bia Fictícia")).toHaveCount(0);
  await expect(mapa(ana)).toHaveAttribute("data-pontos", "85");
  await ana.context().close();
});

test("um envio novo aparece em até 30 segundos, sem recarregar a página", async () => {
  await expect(web.getByTestId("recebidos")).toHaveText("170");
  await web.evaluate(() => ((window as unknown as { semRecarregar: boolean }).semRecarregar = true));
  ajudante("enviar", dados.pesquisa, dados.outra);
  // O prazo conta a partir do envio já gravado no servidor: o ajudante é síncrono, e o tempo de abrir o Python (alguns
  // segundos numa máquina lenta da CI) não é atraso do painel.
  const inicio = Date.now();
  // 30 s do intervalo e uma folga para a própria consulta.
  await expect(web.getByTestId("recebidos")).toHaveText("171", { timeout: 35_000 });
  const segundos = (Date.now() - inicio) / 1000;
  test.info().annotations.push({ type: "atualização", description: `${segundos.toFixed(1)} s até aparecer` });
  console.log(`Envio novo apareceu no painel em ${segundos.toFixed(1)} s`);
  expect(segundos).toBeLessThanOrEqual(33);
  expect(await web.evaluate(() => (window as unknown as { semRecarregar?: boolean }).semRecarregar)).toBe(true);
  await expect(linha(web, "Maranguape").getByRole("cell").nth(0)).toHaveText("31");
  await expect(mapa(web)).toHaveAttribute("data-pontos", "171");
});

test("500 pontos seguem fluidos num celular de gama média", async ({ browser }) => {
  test.setTimeout(180_000);
  const celular = await entrar(browser, dados.coordenacao, devices["Pixel 7"]);
  // Tarefas longas (mais de 50 ms na linha principal), observadas desde o início da página.
  await celular.addInitScript(() => {
    const w = window as unknown as { tarefas: { inicio: number; duracao: number }[] };
    w.tarefas = [];
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) w.tarefas.push({ inicio: e.startTime, duracao: e.duration });
    }).observe({ type: "longtask", buffered: true });
  });
  // CPU 4 vezes mais lenta: a mesma redução que o Lighthouse usa para simular um celular de gama média.
  const cdp = await celular.context().newCDPSession(celular);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

  await celular.goto(`/pesquisas/${dados.grande}/monitoramento`);
  await expect(mapa(celular)).toHaveAttribute("data-pontos", "500", { timeout: 30_000 });
  await expect(mapa(celular)).not.toHaveAttribute("data-visiveis", "0");
  const t0 = await celular.evaluate(() => performance.now());

  // Aproxima, arrasta pelo teclado e afasta, esperando cada movimento terminar.
  const parado = () => celular.waitForFunction(() => !document.querySelector(".leaflet-zoom-anim, .leaflet-pan-anim"));
  for (let i = 0; i < 3; i++) {
    await celular.getByRole("button", { name: "Aproximar" }).click();
    await parado();
  }
  await mapa(celular).focus();
  for (const tecla of ["ArrowLeft", "ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown", "ArrowDown"]) {
    await celular.keyboard.press(tecla);
    await parado();
  }
  for (let i = 0; i < 4; i++) {
    await celular.getByRole("button", { name: "Afastar" }).click();
    await parado();
  }
  await celular.waitForTimeout(500);
  const tarefas = await celular.evaluate(
    (desde) => (window as unknown as { tarefas: { inicio: number; duracao: number }[] }).tarefas.filter((t) => t.inicio >= desde),
    t0,
  );
  const maior = Math.max(0, ...tarefas.map((t) => t.duracao));
  const bloqueio = tarefas.reduce((s, t) => s + Math.max(0, t.duracao - 50), 0);
  const medida = `CPU 4x: ${tarefas.length} tarefas longas, a maior com ${Math.round(maior)} ms, bloqueio total de ${Math.round(bloqueio)} ms`;
  test.info().annotations.push({ type: "fluidez", description: medida });
  console.log(`Fluidez do mapa com 500 pontos — ${medida}`);
  // Cada gesto responde em até 200 ms mesmo com a CPU 4 vezes mais lenta (o modelo RAIL pede 100 ms sem redução).
  expect(maior).toBeLessThan(200);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  await semViolacoesGraves(celular);
  await celular.context().close();
});
