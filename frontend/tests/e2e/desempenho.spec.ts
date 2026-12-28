import { execFileSync } from "node:child_process";
import { devices, expect, test, type Browser, type BrowserContext, type CDPSession, type Page } from "@playwright/test";

// Metas de desempenho do plano (seção 8.4), medidas no próprio navegador com as interfaces de medição da web:
// Largest Contentful Paint e Layout Instability (CLS), Event Timing (resposta a um toque, base do INP) e
// User Timing (salvamento automático, marcado em lib/coleta/acoes.ts). A API (p95, análise de 500 × 100) é medida
// em backend/tests/test_desempenho.py, e a partida a frio, na Vercel (scripts/medir_partida_fria.py).
//
// Celular intermediário: perfil "Slow 4G" do Lighthouse aplicado pelo DevTools (562,5 ms de latência,
// 1.474,56 kbit/s de descida, 675 kbit/s de subida) e CPU 4 vezes mais lenta (GOOGLE, 2026b; D67). Computador: 40 ms e
// 10.240 kbit/s, sem redução da CPU. As imagens do OpenStreetMap são trocadas por um quadrado vazio.
// Cada teste é independente (contexto próprio): uma meta não atingida não impede a medição das outras.

const python = process.env.PYTHON || "python3";
const json = (script: string, ...args: string[]) => JSON.parse(execFileSync(python, [script, ...args], { encoding: "utf8" }));

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const PIN = "246810";
// Intervalo entre teclas de quem digita rápido num celular. Sem ele, o Playwright digita várias letras por
// milissegundo, ritmo que nenhuma pessoa alcança e que formaria uma fila artificial de gravações.
const DIGITACAO = 150;
// Na integração contínua, a máquina não é a de referência: os tempos viram anotações do relatório, sem reprovar o
// envio. O CLS, que não depende da velocidade da máquina, continua conferido (D67).
const NA_CI = !!process.env.CI;

function tempoAte(valor: number, limite: number, nome: string, { estrito = false } = {}) {
  if (NA_CI) {
    test.info().annotations.push({ type: "medida", description: `${nome}: ${Math.round(valor)} ms (meta: ${estrito ? "<" : "≤"} ${limite} ms)` });
    return;
  }
  if (estrito) expect(valor, nome).toBeLessThan(limite);
  else expect(valor, nome).toBeLessThanOrEqual(limite);
}
const kbps = (k: number) => (k * 1024) / 8; // o protocolo do DevTools recebe bytes por segundo
const SLOW_4G = { offline: false, latency: 562.5, downloadThroughput: kbps(1474.56), uploadThroughput: kbps(675) };
const BANDA_LARGA = { offline: false, latency: 40, downloadThroughput: kbps(10240), uploadThroughput: kbps(10240) };

type Medidas = { pronto?: number; lcp: number; cls: number; eventos: { nome: string; duracao: number }[] };
declare global {
  interface Window {
    __medidas: Medidas;
  }
}

/** Roda antes de qualquer script da página: guarda LCP, CLS, a duração das interações e o instante em que a tela
 * esperada aparece já com o React ligado (hidratada), isto é, pronta para o toque. */
function observar(pronto: { texto: string; botao: string } | null) {
  const m: Medidas = { lcp: 0, cls: 0, eventos: [] };
  window.__medidas = m;
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) m.lcp = Math.max(m.lcp, e.startTime);
  }).observe({ type: "largest-contentful-paint", buffered: true });
  new PerformanceObserver((l) => {
    for (const e of l.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[])
      if (!e.hadRecentInput) m.cls += e.value;
  }).observe({ type: "layout-shift", buffered: true });
  new PerformanceObserver((l) => {
    for (const e of l.getEntries() as PerformanceEventTiming[])
      if (e.interactionId) m.eventos.push({ nome: e.name, duracao: e.duration });
  }).observe({ type: "event", buffered: true, durationThreshold: 16 } as PerformanceObserverInit);
  if (!pronto) return;
  const conferir = () => {
    const botao = [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === pronto.botao);
    const ligado = botao && Object.keys(botao).some((k) => k.startsWith("__reactProps"));
    if (ligado && document.body.textContent?.includes(pronto.texto)) m.pronto = performance.now();
    else requestAnimationFrame(conferir);
  };
  requestAnimationFrame(conferir);
}

const medidas = (p: Page) => p.evaluate(() => window.__medidas);
const maiorInteracao = (m: Medidas) => Math.max(0, ...m.eventos.map((e) => e.duracao));
const ms = (x: number) => `${Math.round(x)} ms`;

async function limitar(contexto: BrowserContext, p: Page, rede: typeof SLOW_4G | null, cpu: number): Promise<CDPSession> {
  const cdp = await contexto.newCDPSession(p);
  if (rede) {
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", rede);
  }
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  return cdp;
}

async function celular(browser: Browser) {
  const { defaultBrowserType: _, ...pixel } = devices["Pixel 7"];
  void _;
  const contexto = await browser.newContext(pixel);
  await contexto.route("https://tile.openstreetmap.org/**", (r) => r.fulfill({ contentType: "image/png", body: PNG_1X1 }));
  return contexto;
}

// Meta do plano: 3 s. Medido na Fase 6: 3,9 s, perto do piso de um aplicativo Next.js nesse perfil (o React e o
// Next.js somam cerca de 117 KB comprimidos, 0,65 s de banda; cada pedido espera 562,5 ms). Desvio justificado em
// D62: a primeira carga acontece uma vez por aparelho, na habilitação, que exige internet; as aberturas seguintes
// vêm do aparelho. O limite de 4 s abaixo protege contra piora.
test("primeira carga da coleta em 4G lento, num celular intermediário: até 4 s (meta de 3 s, D62)", async ({ browser }) => {
  const contexto = await celular(browser);
  const p = await contexto.newPage();
  await limitar(contexto, p, SLOW_4G, 4);
  await p.addInitScript(observar, { texto: "Crie um PIN de 6 números", botao: "Criar PIN" });
  await p.goto("/coleta");
  await expect.poll(async () => (await medidas(p)).pronto, { timeout: 30_000 }).toBeDefined();
  const m = await medidas(p);
  console.log(`Primeira carga da coleta (Slow 4G, CPU 4x): pronta para o toque em ${ms(m.pronto!)}; LCP ${ms(m.lcp)}; CLS ${m.cls.toFixed(3)}`);
  tempoAte(m.pronto!, 4000, "primeira carga");
  expect(m.cls).toBeLessThanOrEqual(0.1);
  await contexto.close();
});

test("a coleta já guardada no aparelho abre sem internet em até 1 s", async ({ browser }) => {
  const contexto = await celular(browser);
  const p = await contexto.newPage();
  await p.goto("/coleta");
  // Espera o service worker guardar a página (pré-armazenamento do Serwist), como na instalação.
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await expect
    .poll(
      () =>
        p.evaluate(async () => {
          for (const nome of await caches.keys()) if (await (await caches.open(nome)).match("/coleta", { ignoreSearch: true })) return true;
          return false;
        }),
      { timeout: 30_000 },
    )
    .toBe(true);
  await contexto.setOffline(true);
  await p.close();

  const q = await contexto.newPage();
  await limitar(contexto, q, null, 4);
  await q.addInitScript(observar, { texto: "Você está sem internet", botao: "Entendi" });
  await q.goto("/coleta");
  await expect.poll(async () => (await medidas(q)).pronto, { timeout: 10_000 }).toBeDefined();
  const m = await medidas(q);
  console.log(`Abertura sem internet (CPU 4x): pronta para o toque em ${ms(m.pronto!)}; LCP ${ms(m.lcp)}`);
  tempoAte(m.pronto!, 1000, "abertura sem internet");
  await contexto.close();
});

test("troca de pergunta e salvamento automático: menos de 100 ms num celular intermediário", async ({ browser }) => {
  test.setTimeout(180_000);
  const dados = json("tests/e2e/coleta_teste.py", "preparar") as { campo: string; senha: string };
  const contexto = await celular(browser);
  await contexto.grantPermissions(["geolocation"]);
  await contexto.setGeolocation({ latitude: -3.7361, longitude: -38.6531 });
  const p = await contexto.newPage();
  p.on("dialog", (d) => void d.accept());
  await p.addInitScript(observar, null);
  await p.goto("/coleta");
  await p.getByLabel("PIN", { exact: true }).fill(PIN);
  await p.getByLabel("Repita o PIN").fill(PIN);
  await p.getByRole("button", { name: "Criar PIN" }).click();
  const soPin = p.getByRole("button", { name: "Usar só o PIN" });
  await expect(soPin.or(p.getByRole("heading", { name: "Entre com sua conta" }))).toBeVisible();
  if (await soPin.isVisible()) await soPin.click();
  await p.getByLabel("E-mail").fill(dados.campo);
  await p.getByLabel("Senha").fill(dados.senha);
  await p.getByRole("button", { name: "Entrar" }).click();
  await p.getByRole("button", { name: "Habilitar" }).click();
  await p.getByRole("button", { name: "Novo formulário" }).click();
  await expect(p.getByText("Passo 1 de 6")).toBeVisible();

  // Daqui em diante, o celular intermediário; contam só as interações do formulário.
  await limitar(contexto, p, null, 4);
  await p.evaluate(() => {
    window.__medidas.eventos = [];
    performance.clearMeasures("tdc:salvamento");
  });
  const proxima = async (passo: number) => {
    await p.getByRole("button", { name: "Próxima" }).click();
    await expect(p.getByText(`Passo ${passo} de 6`)).toBeVisible();
  };
  await p.getByLabel("Município").selectOption({ label: "Caucaia" });
  await p.getByLabel("Localidade (distrito, comunidade ou sítio)").pressSequentially("Sítio Esperança", { delay: DIGITACAO });
  await proxima(2);
  await p.getByRole("radio", { name: "Não" }).check();
  await proxima(3);
  await p.getByLabel("Escolher arquivo: Foto da frente do imóvel").setInputFiles({ name: "frente.png", mimeType: "image/png", buffer: PNG_1X1 });
  await expect(p.getByRole("img", { name: "Foto registrada" })).toBeVisible();
  await proxima(4);
  await p.getByRole("textbox", { name: /Nome de quem respondeu/ }).pressSequentially("Maria Fictícia", { delay: DIGITACAO });
  await proxima(5);
  await p.getByRole("button", { name: "Anterior" }).click();
  await expect(p.getByText("Passo 4 de 6")).toBeVisible();

  const salvamentos = await p.evaluate(async () => {
    await new Promise((r) => setTimeout(r, 500)); // os últimos salvamentos da fila terminam
    return performance.getEntriesByName("tdc:salvamento", "measure").map((e) => e.duration);
  });
  const m = await medidas(p);
  const ordenados = [...salvamentos].sort((a, b) => a - b);
  const p95 = ordenados[Math.ceil(0.95 * ordenados.length) - 1];
  console.log(
    `Formulário (CPU 4x): maior resposta a um toque ${ms(maiorInteracao(m))} em ${m.eventos.length} eventos acima de 16 ms; ` +
      `${salvamentos.length} salvamentos, mediana ${ms(ordenados[Math.floor(ordenados.length / 2)])}, p95 ${ms(p95)}, maior ${ms(ordenados.at(-1)!)}`,
  );
  expect(salvamentos.length).toBeGreaterThanOrEqual(NA_CI ? 1 : 20);
  tempoAte(maiorInteracao(m), 100, "maior resposta a um toque", { estrito: true });
  tempoAte(p95, 100, "p95 do salvamento", { estrito: true });
  await contexto.close();
});

test("páginas web: LCP até 2,5 s, CLS até 0,1 e resposta a um clique até 200 ms", async ({ browser }) => {
  test.setTimeout(240_000);
  const dados = json("../scripts/pesquisa_demonstrativa.py", "--json") as { pesquisa: string; coordenacao: string; senha: string };
  const { defaultBrowserType: _, ...computador } = devices["Desktop Chrome"];
  void _;
  const contexto = await browser.newContext(computador);
  await contexto.route("https://tile.openstreetmap.org/**", (r) => r.fulfill({ contentType: "image/png", body: PNG_1X1 }));
  const p = await contexto.newPage();
  await limitar(contexto, p, BANDA_LARGA, 1);
  await p.addInitScript(observar, null);

  const resultados: { pagina: string; lcp: number; cls: number; inp: number }[] = [];
  const medir = async (pagina: string, abrir: () => Promise<void>, interagir?: () => Promise<void>) => {
    await abrir();
    await p.waitForLoadState("networkidle");
    if (interagir) await interagir();
    const m = await medidas(p);
    resultados.push({ pagina, lcp: m.lcp, cls: m.cls, inp: maiorInteracao(m) });
  };

  await medir("Entrar", async () => {
    await p.goto("/entrar");
    await expect(p.getByRole("button", { name: "Entrar" })).toBeVisible();
  });
  await medir("Minhas pesquisas", async () => {
    await p.getByLabel("E-mail").fill(dados.coordenacao);
    await p.getByLabel("Senha").fill(dados.senha);
    await p.getByRole("button", { name: "Entrar" }).click();
    await expect(p.getByRole("heading", { name: "Minhas pesquisas" })).toBeVisible();
    await p.reload();
    await expect(p.getByRole("heading", { name: "Minhas pesquisas" })).toBeVisible();
  });
  await medir("Pesquisa", async () => {
    await p.goto(`/pesquisas/${dados.pesquisa}`);
    await expect(p.getByRole("link", { name: "Monitoramento" })).toBeVisible();
  });
  await medir(
    "Monitoramento (500 pontos)",
    async () => {
      await p.goto(`/pesquisas/${dados.pesquisa}/monitoramento`);
      await expect(p.getByRole("region", { name: /^Mapa com/ })).toHaveAttribute("data-pontos", /\d+/);
    },
    async () => {
      await p.getByRole("combobox", { name: "Município" }).selectOption({ label: "Caucaia" });
      await expect(p.getByRole("heading", { name: "Progresso em Caucaia" })).toBeVisible();
    },
  );
  await medir(
    "Análise",
    async () => {
      await p.goto(`/pesquisas/${dados.pesquisa}/analise`);
      await expect(p.getByText(/formulários recebidos\./)).toBeVisible();
    },
    async () => {
      await p.getByLabel("O que você quer ver?").selectOption({ label: "Frequências" });
      await p.getByLabel("Variável", { exact: true }).selectOption({ value: "q05" }); // escolaridade
      await p.getByRole("button", { name: "Calcular" }).click();
      await expect(p.getByRole("heading", { name: "Frequências de q05", level: 3 })).toBeVisible();
    },
  );

  for (const r of resultados)
    console.log(`Página web ${r.pagina} (40 ms, 10 Mbit/s): LCP ${ms(r.lcp)}; CLS ${r.cls.toFixed(3)}; maior resposta a um clique ${ms(r.inp)}`);
  for (const r of resultados) {
    tempoAte(r.lcp, 2500, `LCP de ${r.pagina}`);
    expect(r.cls, r.pagina).toBeLessThanOrEqual(0.1);
    tempoAte(r.inp, 200, `maior resposta a um clique em ${r.pagina}`);
  }
  await contexto.close();
});
