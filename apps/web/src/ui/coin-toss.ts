import { h } from './kit';

export type CoinFace = 'heads' | 'tails';

export interface TossSetup {
  players: [string, string];
  /** Which players are the computer (they call and choose for themselves). */
  ai: [boolean, boolean];
  /** What the winner chooses: "break off" in snooker, "break" elsewhere. */
  breakWord: string;
  /** Test hook: the coin's face, instead of a fair toss. */
  face?: CoinFace;
}

/**
 * The toss for the break, before a snooker (or billiards, pyramid, carom) match: the visiting
 * player calls, the coin spins, and the winner chooses who breaks. Resolves with who breaks first.
 */
export function coinToss(root: HTMLElement, setup: TossSetup): Promise<0 | 1> {
  const { players, ai, breakWord } = setup;
  // Against the computer you call; between two players the second (the away player) calls.
  const caller: 0 | 1 = ai[1] && !ai[0] ? 0 : 1;
  const sheet = h('div', { className: 'sheet toss', role: 'dialog', ariaLabel: 'Toss for the break' });
  const coin = h(
    'div',
    { className: 'coin', ariaHidden: 'true' },
    h('span', { className: 'face heads' }, 'H'),
    h('span', { className: 'face tails' }, 'T'),
  );
  const line = h('p', { className: 'toss-line' });
  const row = h('div', { className: 'row wrap' });
  sheet.append(h('h2', {}, 'Toss for the break'), coin, line, row);
  root.append(sheet);

  return new Promise((resolve) => {
    const done = (breaker: 0 | 1) => {
      sheet.remove();
      resolve(breaker);
    };
    const choose = (winner: 0 | 1) => {
      const other = (1 - winner) as 0 | 1;
      if (ai[winner]) {
        // The computer takes the break more often than not.
        const breaker = Math.random() < 0.65 ? winner : other;
        line.textContent = `${players[winner]} wins the toss and ${breaker === winner ? `will ${breakWord}` : `asks ${players[other]} to ${breakWord}`}.`;
        row.replaceChildren(h('button', { className: 'chip on', onclick: () => done(breaker) }, 'Play'));
        return;
      }
      line.textContent = `${players[winner]} wins the toss. Who will ${breakWord}?`;
      row.replaceChildren(
        h('button', { className: 'chip on', onclick: () => done(winner) }, `${players[winner]}`),
        h('button', { className: 'chip', onclick: () => done(other) }, `${players[other]}`),
      );
    };
    const flip = (call: CoinFace) => {
      row.replaceChildren();
      const face: CoinFace = setup.face ?? (Math.random() < 0.5 ? 'heads' : 'tails');
      line.textContent = `${players[caller]} calls ${call}…`;
      coin.classList.add('spin', face);
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      window.setTimeout(
        () => {
          const winner = (call === face ? caller : 1 - caller) as 0 | 1;
          line.textContent = `${face === 'heads' ? 'Heads' : 'Tails'}.`;
          window.setTimeout(() => choose(winner), 600);
        },
        reduced ? 200 : 1300,
      );
    };
    if (ai[caller]) {
      const call: CoinFace = Math.random() < 0.5 ? 'heads' : 'tails';
      line.textContent = `${players[caller]} to call.`;
      window.setTimeout(() => flip(call), 700);
    } else {
      line.textContent = `${players[caller]}, call it.`;
      row.replaceChildren(
        h('button', { className: 'chip', onclick: () => flip('heads') }, 'Heads'),
        h('button', { className: 'chip', onclick: () => flip('tails') }, 'Tails'),
      );
    }
  });
}
