import { expect, test, type Page } from '@playwright/test';

interface Api {
  shoot(p: number): void;
  fastForward(): void;
  state(): {
    phase: string;
    balls: { id: string; state: string }[];
    lagging: { lagger: number } | null;
    match: {
      score: number[];
      turn: {
        player: number;
        ballInHand: string;
        isBreak: boolean;
        decision?: { choices: { id: string; label: string }[] };
      };
      message: string;
    } | null;
  };
  setCamera(mode: 'aim' | 'top' | 'free'): void;
  decide(choice: string): void;
  lag(p: 0 | 1 | null): void;
}
declare global {
  interface Window {
    __cuesports: Api;
  }
}

/** The home menu opens on start; these tests play practice on the 9-ball table. */
async function practice(page: Page, game = '9-ball'): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: /^Practice/ }).click();
  await page.getByRole('button', { name: game, exact: true }).click();
}

/** Opens the match set-up from the home menu, against a friend on the same device. */
async function setup(page: Page, game?: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: /^Play Game/ }).click();
  if (game) await page.getByRole('button', { name: game, exact: true }).click();
  await page.getByRole('button', { name: 'Friend', exact: true }).click();
}

/** Starts the match set up in the menu, with player 1 winning the lag so they break. */
async function startMatch(page: Page): Promise<void> {
  await page.evaluate(() => window.__cuesports.lag(0));
  await page.getByRole('button', { name: 'Start' }).click();
}

test('loads the 3D table, plays a shot and returns to aiming', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await practice(page);
  await expect(page.locator('canvas[aria-label=Table]')).toBeVisible();
  await expect(page.locator('.power')).toBeVisible();
  await page.waitForFunction(() => window.__cuesports?.state().phase === 'aim');

  await page.evaluate(() => window.__cuesports.shoot(0.7));
  await page.waitForFunction(() => window.__cuesports.state().phase === 'playing', null, { timeout: 30_000 });
  await page.evaluate(() => window.__cuesports.fastForward());
  await page.waitForFunction(() => window.__cuesports.state().phase === 'aim', null, { timeout: 30_000 });
  // Every ball is either on the table at rest or in a pocket.
  const states = await page.evaluate(() => window.__cuesports.state().balls.map((b) => b.state));
  expect(states.every((s) => s === 'stationary' || s === 'pocketed')).toBe(true);
  expect(errors).toEqual([]);
});

test('top-down view: taps on and just around the fine aim strip leave the aim alone', async ({ page }) => {
  await practice(page);
  await page.waitForFunction(() => window.__cuesports?.state().phase === 'aim');
  await page.evaluate(() => window.__cuesports.setCamera('top'));
  const aim = () =>
    page.evaluate(() => (window.__cuesports.state() as unknown as { shot: { aim: number } }).shot.aim);
  const before = await aim();
  const box = (await page.locator('.fine').boundingBox())!;
  const cx = box.x + box.width / 2;
  // On the strip, just above it, and a near miss off its end.
  for (const [x, y] of [
    [cx, box.y + box.height / 2],
    [cx, box.y - 20],
    [cx, box.y - 50],
    [box.x - 40, box.y + box.height / 2],
  ] as const) {
    await page.mouse.click(x, y);
    await page.waitForTimeout(50);
    expect(await aim()).toBeCloseTo(before, 6);
  }
  // A tap well up the table still aims there.
  await page.mouse.click(cx, box.y - 250);
  expect(Math.abs((await aim()) - before)).toBeGreaterThan(1e-3);
});

test('the game turns only when asked, and touches still land where they should', async ({ page }) => {
  await practice(page);
  await page.waitForFunction(() => window.__cuesports?.state().phase === 'aim');
  const before = await page.evaluate(() => document.documentElement.className);
  // Turned the other way from the screen, from the menu: the game gives itself a quarter turn.
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /^Turn to / }).click();
  await expect(page.locator('#app')).toHaveClass(/turned/);
  expect(await page.evaluate(() => document.documentElement.className)).not.toBe(before);
  // A tap in the top-down view aims at the ball under the finger.
  await page.evaluate(() => window.__cuesports.setCamera('top'));
  await page.waitForTimeout(300);
  const { tap, want } = await page.evaluate(() => {
    const api = window.__cuesports as unknown as {
      state(): { balls: { id: string; pos: { x: number; y: number } }[] };
      screenOf(x: number, y: number): { x: number; y: number };
    };
    const balls = api.state().balls;
    const cue = balls.find((b) => b.id === 'cue')!.pos;
    const one = balls.find((b) => b.id === '1')!.pos;
    return { tap: api.screenOf(one.x, one.y), want: Math.atan2(one.y - cue.y, one.x - cue.x) };
  });
  await page.mouse.click(tap.x, tap.y);
  const aim = await page.evaluate(
    () => (window.__cuesports.state() as unknown as { shot: { aim: number } }).shot.aim,
  );
  expect(Math.abs(Math.atan2(Math.sin(aim - want), Math.cos(aim - want)))).toBeLessThan(0.02);
  // Settings: back to following the phone.
  await page.evaluate(() => window.__cuesports.setCamera('aim'));
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /^Settings/ }).click();
  await page.getByRole('button', { name: 'Follow phone' }).click();
  await expect(page.locator('#app')).not.toHaveClass(/turned/);
});

test('switches games and cameras from the menu', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await practice(page);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /^Change game/ }).click();
  await page.getByRole('button', { name: 'Snooker', exact: true }).click();
  await expect(page.locator('.status')).toContainText('Snooker');
  const cam = page.getByRole('button', { name: /^Camera/ });
  // A tap switches between aim and top; holding the button goes to the free view.
  for (const name of ['Top', 'Aim']) {
    await cam.click();
    await expect(cam).toHaveAttribute('aria-label', `Camera: ${name} view`);
  }
  await cam.click({ delay: 700 });
  await expect(cam).toHaveAttribute('aria-label', 'Camera: Free view');
  await cam.click();
  await expect(cam).toHaveAttribute('aria-label', 'Camera: Aim view');
  const ids = await page.evaluate(() => window.__cuesports.state().balls.map((b) => b.id));
  expect(ids).toContain('black');
  expect(errors).toEqual([]);
});

test('pulling the power bar down and releasing takes a shot', async ({ page }) => {
  await practice(page);
  await page.waitForFunction(() => window.__cuesports?.state().phase === 'aim');
  const bar = (await page.locator('.power').boundingBox())!;
  const x = bar.x + bar.width / 2;
  await page.mouse.move(x, bar.y + 10);
  await page.mouse.down();
  await page.mouse.move(x, bar.y + bar.height * 0.5, { steps: 8 });
  await page.mouse.up();
  await page.waitForFunction(() => window.__cuesports.state().phase !== 'aim', null, { timeout: 10_000 });
});

test('pull-back stroke: letting go cancels, pushing back up strikes', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Pull back' }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: /^Practice/ }).click();
  await page.getByRole('button', { name: '9-ball', exact: true }).click();
  await page.waitForFunction(() => window.__cuesports?.state().phase === 'aim');
  const bar = (await page.locator('.power').boundingBox())!;
  const x = bar.x + bar.width / 2;
  // Pull back and let go: no shot.
  await page.mouse.move(x, bar.y + 10);
  await page.mouse.down();
  await page.mouse.move(x, bar.y + bar.height * 0.4, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__cuesports.state().phase)).toBe('aim');
  // Pull back, then push through: a shot.
  await page.mouse.move(x, bar.y + 10);
  await page.mouse.down();
  await page.mouse.move(x, bar.y + bar.height * 0.4, { steps: 6 });
  await page.mouse.move(x, bar.y + 5, { steps: 3 });
  await page.mouse.up();
  await page.waitForFunction(() => window.__cuesports.state().phase !== 'aim', null, { timeout: 10_000 });
});

test('plays a 9-ball match: setup, break, then the rules decide whose turn it is', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await setup(page);
  await page.getByLabel('Player 1 name').fill('Ann');
  await page.getByLabel('Player 2 name').fill('Bo');
  await startMatch(page);
  await expect(page.locator('.scoreboard')).toContainText('Ann');
  await expect(page.locator('.scoreboard')).toContainText('Bo');
  const start = await page.evaluate(() => window.__cuesports.state().match!);
  expect(start.turn).toMatchObject({ player: 0, isBreak: true, ballInHand: 'behind-head-string' });

  // A ruling flashes up and hides itself after a few seconds, which a busy CI machine can outlast
  // before the check below, so note the moment it shows instead.
  await page.evaluate(() => {
    const flash = document.querySelector<HTMLElement>('.flash')!;
    const seen = new MutationObserver(() => {
      if (!flash.hidden && flash.textContent) flash.dataset.shown = flash.textContent;
    });
    seen.observe(flash, { attributeFilter: ['hidden'], childList: true, subtree: true });
  });
  await page.evaluate(() => window.__cuesports.shoot(0.9));
  await page.waitForFunction(() => window.__cuesports.state().phase === 'playing', null, { timeout: 30_000 });
  await page.evaluate(() => window.__cuesports.fastForward());
  await page.waitForFunction(() => window.__cuesports.state().phase === 'aim', null, { timeout: 30_000 });
  const after = await page.evaluate(() => window.__cuesports.state().match!);
  expect(after.turn.isBreak).toBe(false);
  expect(after.message).not.toMatch(/\{p\d\}/);
  // A foul on the break flashes up; a fair break says nothing (the push-out caption speaks for
  // itself), and a rack won on the break has the result sheet instead.
  const fouled = await page.evaluate(() => {
    const m = window.__cuesports.state().match!;
    return !m.rackResult && m.fouls.length > 0;
  });
  const shown = await page.evaluate(() => document.querySelector<HTMLElement>('.flash')!.dataset.shown ?? '');
  if (fouled) expect(shown).toMatch(/^Foul/);
  else expect(shown).toBe('');
  expect(errors).toEqual([]);
});

test('plays 10-ball: after the break the shot is called automatically from the aim', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await setup(page, '10-Ball');
  await startMatch(page);
  const balls = await page.evaluate(() => window.__cuesports.state().balls.filter((b) => b.id !== 'cue'));
  expect(balls).toHaveLength(10);

  await page.evaluate(() => window.__cuesports.shoot(0.9));
  await page.waitForFunction(() => window.__cuesports.state().phase === 'playing', null, { timeout: 30_000 });
  await page.evaluate(() => window.__cuesports.fastForward());
  await page.waitForFunction(() => window.__cuesports.state().phase === 'aim', null, { timeout: 30_000 });
  const m = await page.evaluate(() => window.__cuesports.state().match!);
  expect(m.turn.isBreak).toBe(false);
  // Unless the break fouled (ball in hand) the next shot must be called, and the chip shows the call.
  if (m.turn.ballInHand === 'none') {
    await expect(page.getByRole('button', { name: 'Called shot' })).toBeVisible();
    await page.getByRole('button', { name: 'Called shot' }).click();
    await expect(page.locator('.pick-bar')).toBeVisible();
    await page.getByRole('button', { name: 'Safety' }).click();
    await expect(page.getByRole('button', { name: 'Called shot' })).toHaveText('Call: safety');
  }
  expect(errors).toEqual([]);
});

test('plays snooker: break-off from the D, then the scoreboard shows points and what is on', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await setup(page, 'Snooker');
  await page.locator('summary', { hasText: 'Rules' }).click();
  await page.getByRole('group', { name: 'Reds' }).getByRole('button', { name: '6' }).click();
  await startMatch(page);
  const balls = await page.evaluate(() =>
    window.__cuesports.state().balls.filter((b) => b.id.startsWith('red')),
  );
  expect(balls).toHaveLength(6);
  await expect(page.locator('.scoreboard')).toContainText('left');
  const start = await page.evaluate(() => window.__cuesports.state().match!);
  expect(start.turn.ballInHand).toBe('in-d');

  await page.evaluate(() => window.__cuesports.shoot(0.4));
  await page.waitForFunction(() => window.__cuesports.state().phase === 'playing', null, { timeout: 30_000 });
  await page.evaluate(() => window.__cuesports.fastForward());
  await page.waitForFunction(() => window.__cuesports.state().phase === 'aim', null, { timeout: 30_000 });
  const after = await page.evaluate(() => window.__cuesports.state().match!);
  expect(after.message).not.toMatch(/\{p\d\}/);
  expect(errors).toEqual([]);
});

test('plays English pool: International rules break from baulk', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await setup(page, 'UK 8-Ball');
  await page.locator('summary', { hasText: 'Rules' }).click();
  await expect(page.getByRole('group', { name: 'Rulebook' })).toBeVisible();
  await startMatch(page);
  const balls = await page.evaluate(() => window.__cuesports.state().balls.map((b) => b.id));
  expect(balls).toContain('8');
  expect(balls.filter((id) => id.startsWith('r'))).toHaveLength(7);
  await page.evaluate(() => window.__cuesports.shoot(0.9));
  await page.waitForFunction(() => window.__cuesports.state().phase === 'playing', null, { timeout: 30_000 });
  await page.evaluate(() => window.__cuesports.fastForward());
  await page.waitForFunction(() => window.__cuesports.state().phase === 'aim', null, { timeout: 30_000 });
  const after = await page.evaluate(() => window.__cuesports.state().match!);
  expect(after.message).not.toMatch(/\{p\d\}/);
  expect(errors).toEqual([]);
});

test('plays against the computer: it thinks in a worker and takes its own shots', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: /^Play Game/ }).click();
  await page.getByRole('button', { name: 'Computer', exact: true }).click();
  await page.getByRole('button', { name: 'Club', exact: true }).click();
  await startMatch(page);
  await expect(page.locator('.scoreboard')).toContainText('CPU (Club)');
  // The human breaks.
  await page.evaluate(() => window.__cuesports.shoot(0.9));
  await page.waitForFunction(() => window.__cuesports.state().phase === 'playing', null, { timeout: 30_000 });
  await page.evaluate(() => window.__cuesports.fastForward());
  await page.waitForFunction(() => window.__cuesports.state().phase === 'aim', null, { timeout: 30_000 });
  // Keep playing until the computer has taken a shot: when it is the computer's turn it must shoot on
  // its own; on the human's turn, answer any decision it left (a push out, say) or play a soft shot.
  const turnState = () =>
    page.evaluate(() => {
      const s = window.__cuesports.state();
      return JSON.stringify({ phase: s.phase, turn: s.match?.turn, rackResult: s.match?.rackResult });
    });
  let aiShots = 0;
  for (let i = 0; i < 8 && aiShots === 0; i++) {
    const m = await page.evaluate(() => window.__cuesports.state().match!);
    if (m.turn.player === 1) {
      // It either shoots or answers a decision, which hands the turn back without a shot.
      await page
        .waitForFunction(
          () => {
            const s = window.__cuesports.state();
            return s.phase !== 'aim' || s.match!.turn.player !== 1;
          },
          null,
          { timeout: 45_000 },
        )
        .catch(async (e) => {
          throw new Error(`the computer never took its turn: ${await turnState()}`, { cause: e });
        });
      if ((await page.evaluate(() => window.__cuesports.state().phase)) === 'aim') continue;
      aiShots++;
    } else if (m.turn.decision) {
      const choice = m.turn.decision.choices[0]!.id;
      await page.evaluate((c) => window.__cuesports.decide(c), choice);
      continue;
    } else {
      await page.evaluate(() => window.__cuesports.shoot(0.3));
    }
    await page
      .waitForFunction(() => window.__cuesports.state().phase === 'playing', null, { timeout: 30_000 })
      .catch(async (e) => {
        throw new Error(`the shot never started: ${await turnState()}`, { cause: e });
      });
    await page.evaluate(() => window.__cuesports.fastForward());
    await page.waitForFunction(() => window.__cuesports.state().phase === 'aim', null, { timeout: 30_000 });
  }
  expect(aiShots).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('home screen: Quick match starts straight away and the pause menu returns home', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.evaluate(() => window.__cuesports.lag(0));
  await page.getByRole('button', { name: /^Quick match/ }).click();
  await expect(page.locator('.scoreboard')).toBeVisible();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /^Resume/ }).click();
  await expect(page.locator('.menu')).toBeHidden();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /^Home/ }).click();
  await expect(page.getByRole('button', { name: /^Quick match/ })).toBeVisible();
  expect(await page.evaluate(() => window.__cuesports.state().match)).toBeNull();
  expect(errors).toEqual([]);
});

test('Replay in a match steps through every shot so far, in slow motion, and goes back to the game', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await setup(page);
  await startMatch(page);
  await page.waitForFunction(() => window.__cuesports?.state().phase === 'aim');
  // No shot to take back in a match: no Undo button.
  await expect(page.getByRole('button', { name: 'Undo' })).toBeHidden();
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => window.__cuesports.shoot(0.8));
    await page.waitForFunction(() => window.__cuesports.state().phase === 'playing', null, {
      timeout: 30_000,
    });
    await page.evaluate(() => window.__cuesports.fastForward());
    await page.waitForFunction(() => window.__cuesports.state().phase === 'aim', null, { timeout: 30_000 });
    await page.waitForTimeout(300);
  }
  const before = await page.evaluate(() => JSON.stringify(window.__cuesports.state().match));
  await page.getByRole('button', { name: 'Replay', exact: true }).click();
  const bar = page.locator('.replay-bar');
  await expect(bar).toBeVisible();
  // It opens on the latest shot and plays it.
  await expect(bar).toContainText('Shot 2 of 2');
  await expect(bar).toContainText('Rack 1');
  await page.waitForFunction(() => window.__cuesports.state().phase === 'playing', null, { timeout: 30_000 });
  await page.evaluate(() => window.__cuesports.fastForward());
  await page.waitForFunction(() => window.__cuesports.state().phase === 'aim', null, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Previous shot' }).click();
  await expect(bar).toContainText('Shot 1 of 2');
  // A shot that is playing can be cut short: play it, then step on without waiting.
  await page.getByRole('button', { name: 'Play this shot' }).click();
  await page.waitForFunction(() => window.__cuesports.state().phase !== 'aim', null, { timeout: 30_000 });
  // The camera can change mid-shot.
  const cam = page.getByRole('button', { name: /^Camera/ });
  await expect(cam).toHaveText('Cinematic');
  await cam.click();
  await expect(cam).toHaveText('Follow');
  await page.getByRole('button', { name: 'Next shot' }).click();
  await expect(bar).toContainText('Shot 2 of 2');
  await page.waitForFunction(() => window.__cuesports.state().phase === 'aim', null, { timeout: 5_000 });
  await page.getByRole('button', { name: 'Previous shot' }).click();
  await expect(bar).toContainText('Shot 1 of 2');
  await page.getByRole('button', { name: /^Speed/ }).click();
  await expect(page.getByRole('button', { name: /^Speed/ })).toHaveText('½×');
  await page.getByRole('button', { name: 'Back to game' }).click();
  await expect(bar).toBeHidden();
  await expect(page.locator('.scoreboard')).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(window.__cuesports.state().match))).toBe(before);
  expect(errors).toEqual([]);
});

test('Undo shows only in practice once there is a shot to take back', async ({ page }) => {
  await practice(page);
  await page.waitForFunction(() => window.__cuesports?.state().phase === 'aim');
  const undo = page.getByRole('button', { name: 'Undo' });
  await expect(undo).toBeHidden();
  await page.evaluate(() => window.__cuesports.shoot(0.5));
  await page.waitForFunction(() => window.__cuesports.state().phase === 'playing', null, { timeout: 30_000 });
  await page.evaluate(() => window.__cuesports.fastForward());
  await page.waitForFunction(() => window.__cuesports.state().phase === 'aim', null, { timeout: 30_000 });
  await expect(undo).toBeVisible();
});

test('saves a match, shows its stats and replays its shots', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await setup(page);
  await page.evaluate(() => window.__cuesports.lag(0));
  await page.getByRole('button', { name: /^Start/ }).click();
  await page.waitForFunction(() => window.__cuesports?.state().phase === 'aim');
  // Two shots in one rack. A rack won on the shot (a golden break, say) brings up its result:
  // play on into the next rack and start counting again.
  let rack = 1;
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => window.__cuesports.shoot(0.8));
    await page.waitForFunction(() => window.__cuesports.state().phase === 'playing', null, {
      timeout: 30_000,
    });
    await page.evaluate(() => window.__cuesports.fastForward());
    await page.waitForFunction(() => window.__cuesports.state().phase === 'aim', null, { timeout: 30_000 });
    // A decision or ball in hand may follow a foul; the test hook shoots from wherever the cue ball is.
    await page.waitForTimeout(300);
    if (await page.evaluate(() => !!window.__cuesports.state().match?.rackResult)) {
      await page.getByRole('button', { name: 'Next rack' }).click();
      await page.waitForFunction(() => !window.__cuesports.state().match?.rackResult);
      rack++;
      i = -1;
    }
  }

  // Keep the last shot, then leave.
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /^Save last shot/ }).click();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /^Home/ }).click();

  await page.getByRole('button', { name: /^Stats/ }).click();
  await expect(page.locator('.stat-grid .stat').first()).toBeVisible();
  await expect(page.locator('.stat-grid')).toContainText('Pot success');
  await page.getByRole('button', { name: 'Back' }).click();

  await page.getByRole('button', { name: /^Replays/ }).click();
  await expect(page.locator('.saved-row')).toHaveCount(2);
  await page.locator('.saved-row.match .saved-main').click();
  await page.getByRole('button', { name: new RegExp(`^Rack ${rack}\\b`) }).click();
  await expect(page.locator('.replay-bar')).toBeVisible();
  await expect(page.locator('.replay-bar')).toContainText('Shot 1 of 2');
  await page.getByRole('button', { name: 'Play this shot' }).click();
  await page.waitForFunction(() => window.__cuesports.state().phase === 'playing', null, { timeout: 30_000 });
  await page.evaluate(() => window.__cuesports.fastForward());
  await page.waitForFunction(() => window.__cuesports.state().phase === 'aim', null, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Next shot' }).click();
  await expect(page.locator('.replay-bar')).toContainText('Shot 2 of 2');
  await page.getByRole('button', { name: 'Close replay' }).click();
  await expect(page.locator('.saved-row').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('practice: arranges the table and starts the drills', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await practice(page);
  await page.waitForFunction(() => window.__cuesports?.state().phase === 'aim');
  const onTable = () =>
    page.evaluate(() => window.__cuesports.state().balls.filter((b) => b.state !== 'pocketed').length);
  await page.getByRole('button', { name: 'Move cue ball' }).click();
  await expect(page.locator('.editor-bar')).toBeVisible();
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  expect(await onTable()).toBe(1);
  await page.getByRole('button', { name: 'Spot potted' }).click();
  expect(await onTable()).toBe(10);
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.locator('.editor-bar')).toBeHidden();

  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /^Change game/ }).click();
  await page.getByRole('button', { name: /^Snooker line-up/ }).click();
  await page.waitForFunction(() => window.__cuesports.state().match?.turn.ballInHand === 'in-d');
  const reds = await page.evaluate(
    () => window.__cuesports.state().balls.filter((b) => b.id.startsWith('red')).length,
  );
  expect(reds).toBe(15);

  // A challenge: the list, then the first one, set up with its goal in the status line.
  // A drill counts as a match, so the pause menu has Home rather than Change game.
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /^Home/ }).click();
  await page.getByRole('button', { name: /^Practice/ }).click();
  await page.getByRole('button', { name: /^Challenges/ }).click();
  await page.getByRole('button', { name: /^1\. Straight in/ }).click();
  await expect(page.locator('.hud')).toContainText('Straight in · attempt 1 of 3');
  const challengeBalls = await page.evaluate(() =>
    window.__cuesports
      .state()
      .balls.filter((b) => b.state !== 'pocketed')
      .map((b) => b.id),
  );
  expect(challengeBalls.sort()).toEqual(['1', 'cue']);
  expect(errors).toEqual([]);
});

test('customises the player and keeps it', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: /^Player$/ }).click();
  await page.getByRole('button', { name: 'Kenji', exact: true }).click();
  // Rosewood is a career prize; the blue wrap is open from the start.
  await page.getByRole('group', { name: 'Wrap' }).getByRole('button', { name: 'Blue' }).click();
  await page.getByRole('textbox', { name: 'Your name' }).fill('Ann');
  await page.getByRole('textbox', { name: 'Your name' }).press('Enter');
  await page.getByRole('textbox', { name: 'Your name' }).blur();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('cuesports.profile') ?? '{}'));
  expect(saved).toMatchObject({ name: 'Ann', look: { hairStyle: 'long' }, cue: { wrap: '#1f3f8a' } });
  // Kept after a reload, and used on the Play screen.
  await page.reload();
  await page.getByRole('button', { name: /^Play Game/ }).click();
  await expect(page.getByRole('textbox', { name: 'Player 1 name' })).toHaveValue('Ann');
  expect(errors).toEqual([]);
});

test('career: meets Old Joe, enters an event and shows the bracket', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: /^Career/ }).click();
  // Old Joe introduces himself the first time.
  await expect(page.getByRole('heading', { name: 'So you want to play' })).toBeVisible();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: "Let's go" }).click();
  // He has a booking for you and a message waiting.
  await expect(page.getByRole('button', { name: 'Take it' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Inbox 1' })).toBeVisible();
  await expect(page.locator('.week-bar')).toContainText('Season 1 · Week 1 of 12');
  await page.getByRole('button', { name: 'Calendar', exact: true }).click();
  // Only the pub is open at first: anything bigger on the calendar is locked.
  await expect(page.locator('.tiles .tile:not(:disabled)').first()).toContainText('Red Lion');
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  // Joe's booking: a pub event, free.
  await page.getByRole('button', { name: 'Take it' }).click();
  // The event opens on its format, the rules (first time at the game), and Joe's target and why.
  await expect(page.locator('.format-facts')).toContainText('4 players, 2 rounds');
  await expect(page.locator('.primer')).toBeVisible();
  await expect(page.locator('.joe-why strong')).toHaveText('Make the final');
  await expect(page.locator('.joe-why li').first()).toContainText('first event');
  await page.getByRole('button', { name: 'See the draw' }).click();
  await expect(page.locator('.bracket .slot')).toHaveCount(6);
  // His talk, the target and the walk-on card.
  await expect(page.locator('.joe-target')).toHaveText('Target: make the final · 1 more win');
  await expect(page.locator('.walk-on')).toContainText('You vs');
  // You win the lag (it has its own test).
  await page.evaluate(() => window.__cuesports.lag(0));
  await page.getByRole('button', { name: /^Play the semi-final/ }).click();
  await page.waitForFunction(() => window.__cuesports?.state().match?.score.length === 2);
  // The target is in the pause menu too, without leaving the match.
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.locator('.pause-target')).toContainText('Target: make the final');
  await page.getByRole('button', { name: /^Resume/ }).click();
  // Locked items in the customiser until won.
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /^Home/ }).click();
  await page.getByRole('button', { name: /^Player$/ }).click();
  await expect(page.getByRole('button', { name: /^Maple/ })).toBeDisabled();
  expect(errors).toEqual([]);
});

test('career: training plays with your own reach', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  // Past Old Joe's introduction.
  await page.evaluate(() =>
    localStorage.setItem('cuesports.career', JSON.stringify({ introSeen: true, inbox: [], log: [] })),
  );
  await page.reload();
  await page.getByRole('button', { name: /^Career/ }).click();
  await page.getByRole('button', { name: /^Training/ }).click();
  await page.getByRole('button', { name: /^Cueing: Long red/ }).click();
  // A starting player can't use the full power bar: the rest of it is shaded.
  await expect(page.locator('.power-cap')).toBeVisible();
  await page.waitForFunction(() => window.__cuesports?.state().phase === 'aim');
  expect(errors).toEqual([]);
});

test('Free pyramid: after the break the player taps any ball to make it the cue ball', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await setup(page, 'Pyramid');
  await startMatch(page);
  expect(await page.evaluate(() => window.__cuesports.state().match!.turn.cueBall)).toBe('pcue');
  await page.evaluate(() => window.__cuesports.shoot(0.9));
  await page.waitForFunction(() => window.__cuesports.state().phase === 'playing', null, { timeout: 30_000 });
  await page.evaluate(() => window.__cuesports.fastForward());
  await page.waitForFunction(() => window.__cuesports.state().phase === 'aim', null, { timeout: 30_000 });
  const turn = await page.evaluate(() => window.__cuesports.state().match!.turn);
  expect(turn.cueBallChoices?.length).toBeGreaterThan(1);
  const chip = page.locator('.chip.call');
  await expect(chip).toHaveText(/^Cue ball: /);
  await chip.click();
  // No panel covers the table: the chip itself asks for the ball.
  await expect(page.locator('.pick-bar')).toBeHidden();
  await expect(chip).toHaveText('Cue ball: tap a ball');
  if (process.env.SHOT_DIR)
    await page.screenshot({ path: `${process.env.SHOT_DIR}/${test.info().project.name}.png` });
  // Tap a white ball (well clear of the others where possible) that isn't under a button.
  const target = await page.evaluate(() => {
    const s = window.__cuesports.state();
    const open = (b: (typeof s.balls)[number]) => {
      const p = window.__cuesports.screenOf(b.pos.x, b.pos.y);
      return document.elementFromPoint(p.x, p.y)?.tagName === 'CANVAS';
    };
    const up = s.balls.filter((b) => b.state !== 'pocketed' && b.id !== s.shot.ball && open(b));
    const gap = (b: (typeof up)[number]) =>
      Math.min(
        ...s.balls
          .filter((o) => o !== b && o.state !== 'pocketed')
          .map((o) => Math.hypot(o.pos.x - b.pos.x, o.pos.y - b.pos.y)),
      );
    const b = up.sort((a, c) => gap(c) - gap(a))[0]!;
    return { id: b.id, ...window.__cuesports.screenOf(b.pos.x, b.pos.y) };
  });
  await page.mouse.click(target.x, target.y);
  await expect(chip).toHaveText(`Cue ball: ${target.id === 'pcue' ? 'coloured' : target.id.slice(1)}`);
  expect(await page.evaluate(() => window.__cuesports.state().shot.ball)).toBe(target.id);
  expect(errors).toEqual([]);
});

test('a match left for the menu picks up again after a reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await setup(page);
  await page.getByLabel('Player 1 name').fill('Ann');
  await page.getByLabel('Player 2 name').fill('Bo');
  await startMatch(page);
  await page.waitForFunction(() => window.__cuesports.state().phase === 'aim');
  await page.evaluate(() => window.__cuesports.shoot(0.8));
  await page.waitForFunction(() => window.__cuesports.state().phase === 'playing', null, { timeout: 30_000 });
  await page.evaluate(() => window.__cuesports.fastForward());
  await page.waitForFunction(() => window.__cuesports.state().phase === 'aim', null, { timeout: 30_000 });
  const left = await page.evaluate(() => {
    const s = window.__cuesports.state();
    return { balls: s.balls.map((b) => b.state), turn: s.match!.turn.player };
  });
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /^Home/ }).click();
  await page.reload();
  await page.getByRole('button', { name: /^Resume match/ }).click();
  await page.waitForFunction(() => window.__cuesports.state().match !== null);
  const back = await page.evaluate(() => {
    const s = window.__cuesports.state();
    return { balls: s.balls.map((b) => b.state), turn: s.match!.turn.player, message: s.match!.message };
  });
  expect(back.balls).toEqual(left.balls);
  expect(back.turn).toBe(left.turn);
  expect(back.message).toMatch(/^Welcome back/);
  expect(errors).toEqual([]);
});

test('lags for the break against the computer, then the match starts', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: /^Play Game/ }).click();
  await page.getByRole('button', { name: 'Computer', exact: true }).click();
  await page.getByRole('button', { name: 'Club', exact: true }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await page.waitForFunction(() => window.__cuesports.state().lagging?.lagger === 0);
  // Lag until it's decided: you lag, the computer lags, and again if neither counts.
  for (let i = 0; i < 40; i++) {
    const s = await page.evaluate(() => {
      const st = window.__cuesports.state();
      return { phase: st.phase, lagging: st.lagging, match: st.match !== null };
    });
    if (s.match) break;
    if (s.phase === 'playing') await page.evaluate(() => window.__cuesports.fastForward());
    else if (s.phase === 'aim' && s.lagging?.lagger === 0)
      await page.evaluate(() => window.__cuesports.shoot(0.45));
    await page.waitForTimeout(500);
  }
  await page.waitForFunction(() => window.__cuesports.state().match !== null, null, { timeout: 20_000 });
  await expect(page.locator('.scoreboard')).toContainText('CPU (Club)');
  expect(await page.evaluate(() => window.__cuesports.state().match!.message)).toMatch(/wins the lag/);
  expect(errors).toEqual([]);
});

test('tosses a coin for the break-off in snooker', async ({ page }) => {
  await setup(page, 'Snooker');
  await page.getByRole('button', { name: 'Start' }).click();
  const toss = page.getByRole('dialog', { name: 'Toss for the break' });
  await expect(toss).toBeVisible();
  await toss.getByRole('button', { name: 'Heads' }).click();
  // The winner chooses who breaks off: take the first choice.
  await expect(toss).toContainText('wins the toss', { timeout: 10_000 });
  await toss.getByRole('button').first().click();
  await expect(toss).toBeHidden();
  await page.waitForFunction(() => window.__cuesports.state().match !== null);
  expect(await page.evaluate(() => window.__cuesports.state().match!.message)).toMatch(/wins the toss/);
});

/** Plays a shot in match or challenge play and skips to where the balls stop. */
async function play(page: Page, power: number): Promise<void> {
  await page.evaluate((p) => window.__cuesports.shoot(p), power);
  await page.waitForFunction(() => window.__cuesports.state().phase === 'playing');
  await page.evaluate(() => window.__cuesports.fastForward());
  await page.waitForFunction(() => window.__cuesports.state().phase === 'aim');
}

test('Killer: three players take a shot each', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Play Game/ }).click();
  await page.getByRole('button', { name: /Play Killer/ }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  const seats = page.locator('.killer-seat');
  await expect(seats).toHaveCount(3);
  await expect(seats.nth(0)).toHaveClass(/on/);
  await play(page, 0.9);
  await expect(seats.nth(1)).toHaveClass(/on/);
  await play(page, 0.02);
  await expect(seats.nth(2)).toHaveClass(/on/);
  await expect(seats.nth(1).locator('i')).toHaveText('♥♥');
});

test('the daily challenge starts from the home screen', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Daily challenge/ }).click();
  await expect(page.locator('.hud .status')).toContainText(/Daily.*attempt 1/);
  // From above, the whole table is in view (the controls were hidden when it was first measured).
  await page.evaluate(() => window.__cuesports.setCamera('top'));
  await expect
    .poll(() =>
      page.evaluate(() => {
        const at = (x: number) =>
          (
            window.__cuesports as unknown as { screenOf(x: number, y: number): { x: number; y: number } }
          ).screenOf(x, 0);
        const [a, b] = [at(-1.27), at(1.27)];
        return Math.hypot(a.x - b.x, a.y - b.y);
      }),
    )
    .toBeGreaterThan(300);
});

test('left-handed: the power bar moves to the left', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByText('Left-handed: power bar').click();
  await page.getByRole('button', { name: 'Back' }).first().click();
  await page.getByRole('button', { name: /^Practice/ }).click();
  await page.getByRole('button', { name: '9-ball', exact: true }).click();
  const bar = (await page.locator('.power').boundingBox())!;
  expect(bar.x + bar.width).toBeLessThan(page.viewportSize()!.width / 2);
});

test('a match by link goes to the other player and back', async ({ page, browser }) => {
  // Links are handed to the share sheet: catch them there.
  const catchLinks = () => {
    navigator.share = (d) => {
      (window as unknown as { sent?: string }).sent = d!.url!;
      return Promise.resolve();
    };
  };
  const sent = async (p: Page) => {
    await p.getByRole('button', { name: 'Send link' }).click();
    await p.waitForFunction(() => 'sent' in window);
    return p.evaluate(() => (window as unknown as { sent: string }).sent);
  };
  await page.addInitScript(catchLinks);
  await page.goto('/');
  await page.getByRole('button', { name: /^Online/ }).click();
  await page.getByRole('button', { name: /^New match by link/ }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await page.waitForFunction(() => window.__cuesports.state().match);
  await page.evaluate(() => window.__cuesports.setCamera('aim'));
  await play(page, 0.1);
  const first = await sent(page);

  const other = await browser.newPage();
  await other.addInitScript(catchLinks);
  await other.goto(first);
  await other.getByRole('button', { name: 'Back to game' }).click();
  await expect(other.locator('.decision-sheet')).toBeHidden();
  expect(await other.evaluate(() => window.__cuesports.state().match!.turn.player)).toBe(1);
  await other.evaluate(() => window.__cuesports.setCamera('aim'));
  await play(other, 0.1);
  const second = await sent(other);
  await other.close();

  await page.goto(second);
  await page.getByRole('button', { name: 'Back to game' }).click();
  await expect(page.locator('.decision-sheet')).toBeHidden();
  expect(await page.evaluate(() => window.__cuesports.state().match!.turn.player)).toBe(0);
});

test('the crowd applauds a rack won, unless motion is reduced', async ({ page }) => {
  type Hooks = {
    place(id: string, x: number, y: number): void;
    aim(rad: number): void;
    crowdSeen(): number;
  };
  for (const calm of [false, true]) {
    await page.goto('/');
    if (calm) {
      await page.getByRole('button', { name: 'Settings' }).click();
      await page.getByText(/^Reduce/).click();
      await page.getByRole('button', { name: 'Back' }).first().click();
    }
    await page.getByRole('button', { name: /^Play Game/ }).click();
    await page.getByRole('button', { name: '9-Ball', exact: true }).click();
    await page.getByRole('button', { name: 'Friend', exact: true }).click();
    await startMatch(page);
    await page.waitForFunction(() => window.__cuesports.state().match);
    // A golden break: the 1 into the 9, over the corner, with the rest out of the way.
    await page.evaluate(() => {
      const c = window.__cuesports as unknown as Hooks;
      window.__cuesports.setCamera('aim');
      const a = Math.atan2(0.635, 1.27);
      const at = (id: string, d: number) => c.place(id, 1.27 - Math.cos(a) * d, 0.635 - Math.sin(a) * d);
      for (let i = 2; i <= 8; i++) c.place(String(i), -1.1 + i * 0.08, -0.55);
      at('9', 0.12);
      at('1', 0.3);
      at('cue', 0.6);
      c.aim(a);
    });
    await play(page, 0.4);
    await expect(page.locator('.result-sheet')).toBeVisible();
    const clap = () => page.evaluate(() => (window.__cuesports as unknown as Hooks).crowdSeen());
    if (calm) expect(await clap()).toBe(0);
    else await expect.poll(clap).toBeGreaterThan(0.9);
  }
});

test('the crowd is heard clapping, and falls silent again', async ({ page }) => {
  // Listen in on whatever goes to the speakers.
  await page.addInitScript(() => {
    localStorage.setItem('cuesports.sound', JSON.stringify({ music: 0 }));
    const w = window as unknown as { heard?: AnalyserNode };
    const connect = AudioNode.prototype.connect as (this: AudioNode, to: AudioNode) => AudioNode;
    AudioNode.prototype.connect = function (this: AudioNode, to: AudioNode) {
      if (!(to instanceof AudioDestinationNode)) return connect.call(this, to);
      if (!w.heard) {
        w.heard = to.context.createAnalyser();
        w.heard.fftSize = 8192;
        connect.call(w.heard, to);
      }
      return connect.call(this, w.heard);
    } as typeof AudioNode.prototype.connect;
  });
  await practice(page);
  const loud = () =>
    page.evaluate(() => {
      const { heard } = window as unknown as { heard?: AnalyserNode };
      const x = new Float32Array(8192);
      heard?.getFloatTimeDomainData(x);
      return x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    });
  const c = <T>(fn: string, ...args: unknown[]) =>
    page.evaluate(
      ([f, a]) =>
        (window.__cuesports as unknown as Record<string, (...a: unknown[]) => T>)[f as string]!(
          ...(a as unknown[]),
        ),
      [fn, args] as const,
    );
  await c('room', 'tourhall');
  await page.waitForTimeout(1500);
  expect(await loud()).toBeLessThan(0.001);
  await c('crowd', 1, 0, 0, 2);
  await expect.poll(loud).toBeGreaterThan(0.02);
  await expect.poll(loud, { timeout: 15_000 }).toBeLessThan(0.001);
});
