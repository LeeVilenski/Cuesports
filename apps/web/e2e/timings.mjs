// Writes e2e/timings.json, the cost of each test on a CI runner, from a Playwright JSON report:
//
//   pnpm exec playwright test --reporter=json > report.json && node e2e/timings.mjs report.json
//
// CI draws in software WebGL on a small runner: there, the landscape (desktop) tests take about 2.9
// times as long as on a developer machine, and the phone ones about 1.5 times (measured from the
// shard times of the runs before balancing). The CI shards are balanced on these numbers.
import { readFileSync, writeFileSync } from 'node:fs';

const FACTOR = { landscape: 2.9, 'phone-portrait': 1.5 };
const report = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const out = {};
const walk = (suite) => {
  for (const spec of suite.specs ?? [])
    for (const t of spec.tests) {
      const s = t.results.reduce((a, r) => a + r.duration, 0) / 1000;
      (out[t.projectName] ??= {})[spec.title] = Math.round(s * (FACTOR[t.projectName] ?? 2));
    }
  for (const s of suite.suites ?? []) walk(s);
};
for (const s of report.suites) walk(s);
writeFileSync(new URL('./timings.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
