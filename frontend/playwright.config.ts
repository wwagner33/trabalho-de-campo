import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// Em ambientes sem o navegador do Playwright, aponte CHROME_PATH para um Chrome/Chromium instalado.
const executablePath = process.env.CHROME_PATH || undefined;

// No Windows, use PYTHON=..\\.venv\\Scripts\\python.exe (o padrão serve para Linux e macOS com o ambiente ativado).
const python = process.env.PYTHON || "python3";
// Os testes de gestão e do aplicativo de coleta usam o Supabase local, configurado por scripts/preparar_local.py;
// as provas da Fase 0 (coleta.spec.ts), não. O monitoramento (Fase 4) e a análise (Fase 5) também usam o Supabase local.
const variaveis = existsSync("../.env.local") ? " --env-file ../.env.local" : "";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  // Na CI, cada falha vira também uma anotação do GitHub, legível sem abrir o log completo da execução.
  reporter: process.env.CI ? [["github"], ["list"]] : [["list"]],
  use: {
    // "localhost" (e não um IP): a WebAuthn exige um nome de domínio como identificador.
    baseURL: "http://localhost:3000",
    serviceWorkers: "allow",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "celular-android",
      testMatch: "coleta.spec.ts",
      use: { ...devices["Pixel 7"], launchOptions: { executablePath } },
    },
    {
      // Aplicativo de coleta da Fase 3: celular sem internet, sincronização e a web da coordenação.
      name: "coleta-campo",
      testMatch: "coleta-app.spec.ts",
      timeout: 120_000,
      use: { ...devices["Pixel 7"], launchOptions: { executablePath } },
    },
    {
      name: "computador",
      testMatch: "gestao.spec.ts",
      use: { ...devices["Desktop Chrome"], launchOptions: { executablePath } },
    },
    {
      // Monitoramento da Fase 4: painel no computador e a fluidez do mapa num celular emulado com a CPU mais lenta.
      name: "monitoramento",
      testMatch: "monitoramento.spec.ts",
      timeout: 120_000,
      use: { ...devices["Desktop Chrome"], launchOptions: { executablePath } },
    },
    {
      // Análise da Fase 5: resultados conferidos com um cálculo independente, script, relatório e exportação.
      name: "analise",
      testMatch: "analise.spec.ts",
      timeout: 120_000,
      use: { ...devices["Desktop Chrome"], launchOptions: { executablePath } },
    },
    {
      // Metas de desempenho da Fase 6 (plano, seção 8.4): coleta num celular intermediário e páginas web.
      name: "desempenho",
      testMatch: "desempenho.spec.ts",
      timeout: 120_000,
      use: { ...devices["Desktop Chrome"], launchOptions: { executablePath } },
    },
    {
      // Imagens do manual da equipe de campo; só com GERAR_MANUAL=1 (docs/manuais/README.md).
      name: "manual",
      testMatch: "manual.spec.ts",
      use: { ...devices["Pixel 7"], launchOptions: { executablePath } },
    },
  ],
  webServer: [
    {
      command: `cd ../backend && ${python} -m uvicorn main:app --host 127.0.0.1 --port 8000${variaveis}`,
      url: "http://127.0.0.1:8000/api/v1/saude",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: "npm run start -- -p 3000",
      url: "http://localhost:3000",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
