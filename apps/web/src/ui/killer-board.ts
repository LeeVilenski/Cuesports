import type { KillerState } from '../game/killer';
import { h } from './kit';

/** Killer's scoreboard: everyone in playing order with their lives, whoever is at the table lit up. */
export class KillerBoard {
  readonly root = h('div', { className: 'killer-board', hidden: true, role: 'status', ariaLabel: 'Killer' });

  show(s: KillerState | null): void {
    this.root.hidden = s === null;
    if (!s) return;
    this.root.replaceChildren(
      ...s.players.map((p, i) => {
        const on = s.winner === null ? i === s.turn : i === s.winner;
        return h(
          'span',
          {
            className: `killer-seat${on ? ' on' : ''}${p.lives > 0 ? '' : ' out'}`,
            ariaLabel: `${p.name}, ${p.lives} ${p.lives === 1 ? 'life' : 'lives'}${on ? ', to play' : ''}`,
          },
          h('b', {}, p.name),
          h('i', {}, p.lives > 0 ? '♥'.repeat(p.lives) : 'out'),
        );
      }),
    );
  }
}
