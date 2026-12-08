import timings from './timings.json' with { type: 'json' };

/**
 * Splits the browser tests across CI runners by how long they take there (e2e/timings.json), not by
 * how many there are: Playwright's own --shard cuts the list into equal runs of tests, which put
 * every slow desktop test on the first few runners. Longest first, each test goes to the runner
 * with the least so far. A test not in timings.json yet goes to the runner with the least work, so
 * it still runs; regenerate the timings (e2e/timings.mjs) now and then to keep the split even.
 *
 * Returns the `grep` for one project on one runner (`shard` counts from 1), or undefined to run
 * everything.
 */
export function shardGrep(project: string, shard: number, shards: number): RegExp | undefined {
  if (!(shards > 1 && shard >= 1 && shard <= shards)) return undefined;
  const table = timings as Record<string, Record<string, number>>;
  const all = Object.entries(table).flatMap(([p, tests]) =>
    Object.entries(tests).map(([title, s]) => ({ p, title, s })),
  );
  all.sort((a, b) => b.s - a.s || `${a.p} ${a.title}`.localeCompare(`${b.p} ${b.title}`));
  const load = Array.from({ length: shards }, () => 0);
  const mine: string[] = [];
  for (const t of all) {
    const k = load.indexOf(Math.min(...load));
    load[k]! += t.s;
    if (k === shard - 1 && t.p === project) mine.push(t.title);
  }
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Matched against "project file describe… title [tags]": anchor on the title at the end.
  const titles = (ts: string[]) => `(?:^| )(?:${ts.map(esc).join('|')})(?: @\\S+)*$`;
  const known = Object.keys(table[project] ?? {});
  const parts = mine.length ? [titles(mine)] : [];
  if (load.indexOf(Math.min(...load)) === shard - 1)
    parts.push(known.length ? `^(?!.*${titles(known)})` : '');
  return new RegExp(parts.length ? parts.join('|') : '$^');
}
