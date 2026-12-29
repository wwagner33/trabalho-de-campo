import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { devices, expect, test, type Browser, type Download, type Page } from "@playwright/test";
import { formatar } from "../../lib/analise";

// Critérios de aceite da Fase 5 (plano, seção 9.5) na tela, com a API e o Supabase locais de verdade e os dados
// fictícios de analise_teste.py, que também calcula os números esperados por conta própria (módulo statistics).
test.describe.configure({ mode: "serial" });

const python = process.env.PYTHON || "python3";
const ajudante = (...args: string[]) =>
  JSON.parse(execFileSync(python, ["tests/e2e/analise_teste.py", ...args], { encoding: "utf8" }));

type Dados = {
  pesquisa: string;
  coordenacao: string;
  pesquisadora: string;
  campo: string;
  senha: string;
  esperado: {
    formularios: number;
    renda_n: number;
    renda_media: number;
    renda_desvio: number;
    escolaridade: number[];
    brejo_santo: number;
    brejo_santo_feminino: number;
    cpfs: string[];
  };
};
let dados: Dados;
let web: Page;

async function semViolacoesGraves(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const graves = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}

async function entrar(browser: Browser, email: string) {
  const { defaultBrowserType: _, ...opcoes } = devices["Desktop Chrome"];
  void _;
  const p = await (await browser.newContext({ ...opcoes, acceptDownloads: true })).newPage();
  await p.goto("/entrar");
  await p.getByLabel("E-mail").fill(email);
  await p.getByLabel("Senha").fill(dados.senha);
  await p.getByRole("button", { name: "Entrar" }).click();
  await expect(p.getByRole("heading", { name: "Minhas pesquisas" })).toBeVisible();
  return p;
}

async function baixado(p: Page, acao: () => Promise<void>): Promise<{ download: Download; conteudo: Buffer }> {
  const [download] = await Promise.all([p.waitForEvent("download"), acao()]);
  return { download, conteudo: readFileSync((await download.path())!) };
}

const resultado = (p: Page, titulo: string | RegExp) =>
  p.getByRole("article").filter({ has: p.getByRole("heading", { name: titulo, level: 3 }) }).first();
const celula = (escopo: ReturnType<Page["getByRole"]>, linha: string) =>
  escopo.getByRole("row").filter({ has: escopo.page().getByRole("rowheader", { name: linha, exact: true }) }).getByRole("cell");

async function escolher(p: Page, oQue: string, variavel?: string) {
  await p.getByLabel("O que você quer ver?").selectOption({ label: oQue });
  if (variavel) await p.getByLabel("Variável", { exact: true }).selectOption({ value: variavel });
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(180_000);
  dados = ajudante("preparar");
  web = await entrar(browser, dados.pesquisadora);
});

test.afterAll(async () => {
  await web?.context().close();
});

test("resumo da renda confere com um cálculo independente e o script pode ser baixado", async () => {
  await web.goto(`/pesquisas/${dados.pesquisa}`);
  await web.getByRole("link", { name: "Analisar" }).click();
  await expect(web.getByRole("heading", { name: "Análise", level: 1 })).toBeVisible();
  await expect(web.getByText(`${dados.esperado.formularios} formulários recebidos.`)).toBeVisible();
  // O CPF é um código: não aparece entre as variáveis que podem ser analisadas.
  await web.getByLabel("O que você quer ver?").selectOption({ label: "Frequências" });
  await expect(web.getByLabel("Variável", { exact: true }).locator("option", { hasText: "cpf" })).toHaveCount(0);

  await escolher(web, "Resumo de uma variável numérica", "renda");
  await web.getByRole("button", { name: "Calcular" }).click();
  const r = resultado(web, "Resumo de renda");
  await expect(r).toBeVisible();
  await expect(r.getByText(`Casos válidos: ${dados.esperado.renda_n}.`)).toBeVisible();
  await expect(celula(r, "Média")).toHaveText(formatar(dados.esperado.renda_media, "decimal"));
  await expect(celula(r, "Desvio padrão")).toHaveText(formatar(dados.esperado.renda_desvio, "decimal"));

  await r.getByRole("button", { name: "Ver script" }).click();
  await expect(r.getByRole("region", { name: "Script analise_descritiva.py" })).toContainText("def descritiva(x)");
  const { download, conteudo } = await baixado(web, () => r.getByRole("button", { name: "Baixar script" }).click());
  expect(download.suggestedFilename()).toBe("analise_descritiva.py");
  expect(conteudo.toString("utf8")).toContain("resultado = descritiva(x)");
});

test("gráfico de barras vem com a tabela e o texto alternativo", async () => {
  await escolher(web, "Gráfico de barras", "escolaridade");
  await web.getByRole("button", { name: "Gerar gráfico" }).click();
  const g = resultado(web, "Barras de escolaridade");
  await expect(g.getByRole("img", { name: /Barras horizontais com as frequências de escolaridade/ })).toBeVisible();
  const nomes = ["Nenhuma", "Fundamental", "Médio", "Superior"];
  for (const [i, nome] of nomes.entries()) {
    await expect(celula(g, nome).first()).toHaveText(String(dados.esperado.escolaridade[i]));
  }
});

test("filtro por município vale para a análise seguinte, que guarda os próprios filtros", async () => {
  await web.getByLabel("Município").selectOption({ label: "Brejo Santo" });
  await escolher(web, "Frequências", "sexo");
  await web.getByRole("button", { name: "Calcular" }).click();
  const r = resultado(web, "Frequências de sexo");
  await expect(r.getByText("Filtros: Município: Brejo Santo.")).toBeVisible();
  await expect(r.getByText(`Casos válidos: ${dados.esperado.brejo_santo}.`)).toBeVisible();
  await expect(celula(r, "Feminino").first()).toHaveText(String(dados.esperado.brejo_santo_feminino));
  // O resumo feito antes continua com os filtros dele.
  await expect(resultado(web, "Resumo de renda").getByText("Filtros: nenhum.")).toBeVisible();
  await semViolacoesGraves(web);
});

test("a sessão sobrevive a recarregar a página e o relatório em PDF traz o que foi marcado", async () => {
  await web.reload();
  await expect(resultado(web, "Resumo de renda")).toBeVisible();
  await expect(web.getByText("3 resultados marcados.")).toBeVisible();
  await resultado(web, "Barras de escolaridade").getByLabel("Incluir no relatório").uncheck();
  await expect(web.getByText("2 resultados marcados.")).toBeVisible();
  const { download, conteudo } = await baixado(web, () => web.getByRole("button", { name: "Gerar relatório em PDF" }).click());
  expect(download.suggestedFilename()).toMatch(/^pesquisa-ficticia-de-analise-\d{4}-\d{2}-\d{2}-relatorio\.pdf$/);
  expect(conteudo.subarray(0, 5).toString()).toBe("%PDF-");
});

test("exportação pseudonimizada para pesquisadores; identificada e códigos de ausentes só na coordenação", async ({ browser }) => {
  await web.goto(`/pesquisas/${dados.pesquisa}/exportar`);
  await expect(web.getByRole("heading", { name: "Exportar dados", level: 1 })).toBeVisible();
  await expect(web.getByLabel(/Exportação identificada/)).toHaveCount(0);
  await expect(web.getByRole("heading", { name: "Códigos de valores ausentes" })).toHaveCount(0);
  const { download, conteudo } = await baixado(web, () => web.getByRole("button", { name: "Baixar arquivo" }).click());
  expect(download.suggestedFilename()).toMatch(/-pseudonimizado\.zip$/);
  expect(conteudo.subarray(0, 2).toString()).toBe("PK");
  await semViolacoesGraves(web);

  const coordenacao = await entrar(browser, dados.coordenacao);
  await coordenacao.goto(`/pesquisas/${dados.pesquisa}/exportar`);
  await coordenacao.getByLabel(/Exportação identificada/).check();
  await expect(coordenacao.getByText(/o arquivo terá dados pessoais/)).toBeVisible();
  await coordenacao.getByLabel("Localização").selectOption({ label: "Exatas (só na exportação identificada)" });
  await coordenacao.getByLabel("Formato").selectOption({ label: "TSV (tabulação, ponto decimal: R, Python, SPSS)" });
  const identificada = await baixado(coordenacao, () => coordenacao.getByRole("button", { name: "Baixar arquivo" }).click());
  expect(identificada.download.suggestedFilename()).toMatch(/-identificado\.zip$/);
  await coordenacao.getByLabel("Sem resposta, em números").fill("-99");
  await coordenacao.getByRole("button", { name: "Salvar códigos" }).click();
  await expect(coordenacao.getByText("Códigos salvos.")).toBeVisible();
  await coordenacao.getByLabel("Sem resposta, em números").fill("3");
  await coordenacao.getByRole("button", { name: "Salvar códigos" }).click();
  await expect(coordenacao.getByRole("alert").filter({ hasText: "pode ser uma resposta válida" })).toBeVisible();
  await semViolacoesGraves(coordenacao);
  await coordenacao.context().close();
});

test("a equipe de campo não tem acesso à análise", async ({ browser }) => {
  const campo = await entrar(browser, dados.campo);
  await campo.goto(`/pesquisas/${dados.pesquisa}`);
  await expect(campo.getByRole("heading", { name: "Pesquisa fictícia de análise" })).toBeVisible();
  await expect(campo.getByRole("link", { name: "Analisar" })).toHaveCount(0);
  await campo.goto(`/pesquisas/${dados.pesquisa}/analise`);
  await expect(campo.getByRole("alert").filter({ hasText: "Só a coordenação e os pesquisadores" })).toBeVisible();
  await campo.context().close();
});
