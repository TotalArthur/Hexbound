// What one player is allowed to see. This is the only shape of the game that ever leaves the server.
import { points, shownPoints, type Card, type State, type Table } from './engine';
import { count } from './engine';
import type { Pile } from './board';

export interface Seat { name: string; bot: boolean; /** A person who stopped answering. A bot is keeping their seat warm. */ away: boolean; cards: number; secrets: number; nets: number; points: number }
export interface View extends Table {
  /** Goes up by one with every change. */ version: number;
  you: number; hand: Pile; mine: Card[]; deck: number; seats: Seat[];
  /** When the turn runs out, by the server's clock, or 0. */ deadline: number;
}
/** Hides other hands, face-down cards, the deck and the dice still to come. */
export function viewFor(s: State, you: number, extra: { version: number; deadline: number; bot: boolean[]; away: boolean[] }): View {
  const { rng: _r, deck, diceDeck: _d, players, v: _v, ...table } = s, over = s.phase.is === 'over';
  return {
    ...table, version: extra.version, deadline: extra.deadline, you, hand: players[you].hand, mine: players[you].cards, deck: deck.length,
    seats: players.map((p, i) => ({ name: p.name, bot: extra.bot[i], away: extra.away[i], cards: count(p.hand), secrets: p.cards.length, nets: p.nets, points: over || i === you ? points(s, i) : shownPoints(s, i) })),
    events: s.events.map(e => (e.is === 'stole' && e.seat !== you && e.from !== you ? { ...e, resource: null } : e)),
  };
}
