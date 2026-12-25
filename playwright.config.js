// Playwright (navegador real) — roda onde o Chromium puder ser baixado
// (CI do GitHub). No ambiente local da missão o download do Chromium
// estourou timeout repetido; a alternativa executável local é
// `npm run test:e2e:dom` (jsdom). Ver docs/e2e-acessibilidade.md.
import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "node server.js",
    url: `http://127.0.0.1:${PORT}/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
    env: {
      // Fake forçado: nenhum teste E2E chama provedor real de IA.
      LLM_PROVIDER: "fake",
      HOST: "127.0.0.1",
      PORT: String(PORT),
      GEMINI_API_KEY: "",
      APP_ACCESS_TOKEN: "",
      APP_ADMIN_TOKEN: "",
    },
  },
});
