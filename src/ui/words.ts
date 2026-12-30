import { RESOURCES, type Pile } from '@/core/board';
import type { CardKind, Event } from '@/core/engine';

export const NAMES = ['Timber', 'Clay', 'Wool', 'Wheat', 'Stone'];
export const SEAT = ['red', 'blue', 'cream', 'plum'];
export const CARDS: Record<CardKind, { name: string; does: string }> = {
  net: { name: 'Crab net', does: 'Move the crab to another tile and take a card from someone beside it. Play three before anyone else for the Crab Patrol.' },
  landmark: { name: 'Lighthouse', does: 'Worth 1 point. It stays secret until the game ends, and you never have to play it.' },
  carpenters: { name: 'Carpenters', does: 'Lay two paths for free.' },
  ship: { name: 'Supply ship', does: 'Take any two cards from the bank.' },
  tax: { name: 'Harbour tax', does: 'Name one thing. Everyone has to hand you all they have of it.' },
};
export const list = (p: Pile) => p.flatMap((n, i) => (n ? [`${n} ${NAMES[i].toLowerCase()}`] : [])).join(' and ');
export interface Line { seat: number; words: string; pile?: Pile; to?: Pile }
/** One line of the log, or null for things not worth a mention. */
export function say(e: Event, name: (seat: number) => string): Line | null {
  switch (e.is) {
    case 'built': return { seat: e.seat, words: { path: 'laid a path', cottage: 'built a cottage', house: 'built a harbour house' }[e.piece] };
    case 'rolled': return { seat: e.seat, words: `rolled ${e.dice[0] + e.dice[1]}` };
    case 'got': return { seat: e.seat, words: 'got', pile: e.pile };
    case 'short': return { seat: -1, words: `The bank ran short of ${NAMES[e.resource].toLowerCase()}` };
    case 'dropped': return { seat: e.seat, words: 'put back', pile: e.pile };
    case 'crab': return { seat: e.seat, words: 'moved the crab' };
    case 'stole': return { seat: e.seat, words: `took ${e.resource === null ? 'a card' : ''} from ${name(e.from)}`.replace('  ', ' '), pile: e.resource === null ? undefined : RESOURCES.map((_, i) => +(i === e.resource)) };
    case 'bought': return { seat: e.seat, words: 'bought a card' };
    case 'played': return { seat: e.seat, words: `played ${CARDS[e.kind].name}` };
    case 'taxed': return { seat: e.seat, words: `collected ${e.count} ${NAMES[e.resource].toLowerCase()}` };
    case 'offered': return { seat: e.seat, words: 'offers', pile: e.give, to: e.get };
    case 'traded': return { seat: e.seat, words: `swapped with ${e.with < 0 ? 'the bank' : name(e.with)}`, pile: e.give, to: e.get };
    case 'award': return { seat: e.seat, words: e.award === 'road' ? 'has the longest boardwalk' : 'leads the Crab Patrol' };
    case 'won': return { seat: e.seat, words: 'won the game' };
    default: return null;
  }
}
