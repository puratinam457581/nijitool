import { defineConfig, devices } from '@playwright/test'

const appPort = process.env.NIJITOOL_TEST_APP_PORT ?? '5183'
const inputPort = process.env.NIJITOOL_TEST_INPUT_PORT ?? '5184'

// PC（1440×900）とスマホ（390×844）での画面確認用（CLAUDE.md §5）
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:' + appPort,
    launchOptions: process.env.NIJITOOL_CHROMIUM_PATH ? { executablePath: process.env.NIJITOOL_CHROMIUM_PATH } : undefined,
  },
  webServer: [
    { command: 'node node_modules/vite/bin/vite.js --port ' + appPort + ' --strictPort --bypass-lock', url: 'http://localhost:' + appPort },
    {
      command: 'node node_modules/vite/bin/vite.js --config tools/card-input/vite.config.ts --port ' + inputPort + ' --bypass-lock',
      url: 'http://localhost:' + inputPort, env: { NIJITOOL_INPUT_DATA_ROOT: 'test-results/battle-input' },
    },
  ],
  projects: [
    {
      name: 'pc',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'mobile',
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } },
    },
  ],
})
