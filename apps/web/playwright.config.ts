import { defineConfig, devices } from '@playwright/test';
import { shardGrep } from './e2e/shards';

// CI splits the tests across runners by their time there (see e2e/shards.ts): E2E_SHARD of E2E_SHARDS.
const shard = Number(process.env.E2E_SHARD);
const shards = Number(process.env.E2E_SHARDS);
const grep = (project: string) => {
  const g = shardGrep(project, shard, shards);
  return g ? { grep: g } : {};
};

export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  // Every test opens its own page, so they can run in any order and be split across CI shards.
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  // Each test draws the table in software WebGL, which wants the whole CI runner: two at once on one
  // runner starve each other and miss timings. CI splits the suite across runners instead.
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://localhost:4175', trace: 'off' },
  webServer: {
    command: 'pnpm build && pnpm preview --port 4175 --strictPort',
    url: 'http://localhost:4175',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    {
      name: 'landscape',
      ...grep('landscape'),
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } },
    },
    { name: 'phone-portrait', ...grep('phone-portrait'), use: { ...devices['Pixel 7'] } },
  ],
});
