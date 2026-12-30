import { describe, expect, it } from 'vitest';
import { botMove } from '@/core/bot';
import { none, pileOf, type State } from '@/core/engine';
import { due, look, play, startMatch, tick, vacate, type Match } from '@/core/match';
import { changeRoom, nameProblem, newRoom, readOptions, type Room, type RoomAction } from '@/core/room';
import { seeded } from './play';

const start = (bots: (null | 'normal')[] = [null, null, 'normal'], timer = 60) => startMatch(bots.map((bot, i) => ({ name: `P${i}`, bot })), { timer }, 3, 0);
const good = (r: Match | string | null) => { if (!r || typeof r === 'string') throw new Error(`refused: ${r}`); return r; };
const main = (m: Match, edit: (s: State) => void = () => {}) => { const state = structuredClone(m.state); state.phase = { is: 'main' }; state.turn = 4; edit(state); return { ...m, state }; };

describe('timers', () => {
  it('waits for people, then a bot covers for them', () => {
    let m = start(); expect(due(m)).toBe(60_000); expect(tick(m, 59_999)).toBeNull(); m = good(tick(m, 60_000, seeded(1))); expect(Object.keys(m.state.homes)).toHaveLength(1); expect(m.chairs[0].away).toBe(true);
    expect(due(m)).toBe(60_950); m = good(play(m, 0, { do: 'back' }, 60_100)); expect(m.chairs[0].away).toBe(false); expect(m.deadline).toBeGreaterThan(60_100); expect(play(m, 0, { do: 'back' }, 60_200)).toBe(m);
  });
  it('ends a slow turn once, then hands over on the second', () => {
    let m = main(start([null, null])); m = good(tick(m, 60_000)); expect(m.state.active).toBe(1); expect(m.chairs[0]).toMatchObject({ slow: 1, away: false });
    m = { ...main(m, s => { s.active = 0; }), deadline: 70_000 }; m = good(tick(m, 70_000)); expect(m.chairs[0].away).toBe(true);
  });
  it('has no deadline when the timer is off', () => { const m = start([null, 'normal'], 0); expect([m.deadline, due(m)]).toEqual([0, 0]); });
  it('gives extra time when a 7 lands near the end of a turn', () => { let m = main(start([null, null]), s => { s.players[0].cards = [{ kind: 'net', turn: 1 }]; }); m = good(play(m, 0, { do: 'play', card: 'net' }, 59_000)); expect(m.deadline).toBe(89_000); });
  it('counts silence as a no after 20 seconds', () => {
    let m = main(start([null, null]), s => { s.players[0].hand = [1, 0, 0, 0, 0]; }); m = good(play(m, 0, { do: 'offer', give: pileOf('timber'), get: pileOf('clay') }, 50_000)); expect(due(m)).toBe(70_000); expect(m.deadline).toBe(75_000);
    m = good(tick(m, 70_000)); expect(m.state.offer!.answers[1]).toEqual({ is: 'no' }); expect(m.chairs[1].slow).toBe(0);
  });
  it('makes everyone who owes cards put them back when time runs out', () => { let m = main(start([null, null]), s => { s.players.forEach(p => { p.hand = [8, 0, 0, 0, 0]; }); s.bank[0] = 3; s.phase = { is: 'discard', owed: [4, 4] }; }); m = good(tick(m, 60_000)); m = good(tick(m, 61_000)); expect(m.state.phase.is).toBe('crab'); expect(m.state.players.map(p => p.hand[0])).toEqual([4, 4]); });
});
describe('seats', () => {
  it('only lets people move their own', () => { const m = start(); expect(play(m, 1, { do: 'roll' }, 1)).toMatch(/turn/); expect(play(m, 2, { do: 'roll' }, 1)).toMatch(/not in this game/); expect(play(m, 7, { do: 'roll' }, 1)).toMatch(/not in this game/); });
  it('gives a bot the seat of someone who leaves', () => { const m = vacate(start(), 0, 5); expect(m.chairs[0].bot).toBe('normal'); expect(good(tick(m, 2000)).version).toBe(m.version + 1); expect(look(m, 1).seats[0].bot).toBe(true); });
});
describe('bots', () => {
  const asked = (give: number[], get: number[], hand: number[], edit: (s: State) => void = () => {}) => botMove(look(main(start([null, 'normal']), s => { s.players[0].hand = [9, 9, 9, 9, 9]; s.players[1].hand = hand; s.offer = { give, get, answers: [null, { is: 'wait' }] }; edit(s); }), 1), 'normal', () => 0.5);
  it('turn down lopsided deals and anyone about to win', () => {
    expect(asked([1, 0, 0, 0, 0], [0, 0, 4, 0, 0], [0, 0, 6, 0, 0])).toEqual({ do: 'answer', is: 'no' }); expect(asked([0, 0, 0, 1, 0], [0, 0, 1, 0, 0], none())).toEqual({ do: 'answer', is: 'no' });
    const hand = [0, 0, 5, 0, 1]; expect(asked([0, 0, 0, 1, 0], [0, 0, 1, 0, 0], hand)).toEqual({ do: 'answer', is: 'yes' });
    expect(asked([0, 0, 0, 1, 0], [0, 0, 1, 0, 0], hand, s => { s.opts.target = 5; s.homes = { 0: { seat: 0, house: true }, 20: { seat: 0, house: true } }; })).toEqual({ do: 'answer', is: 'no' });
  });
  it('take the better of the answers they get, or take the offer back', () => {
    const v = (answers: State['offer']) => look(main(start(['normal', null, null]), s => { s.players[0].hand = [0, 0, 3, 0, 1]; s.offer = answers; }), 0), give = pileOf('wool'), get = pileOf('wheat');
    expect(botMove(v({ give, get, answers: [null, { is: 'no' }, { is: 'yes' }] }))).toEqual({ do: 'agree', with: 2 }); expect(botMove(v({ give, get, answers: [null, { is: 'no' }, { is: 'counter', give: pileOf('wool', 3), get: pileOf('timber') }] }))).toEqual({ do: 'withdraw' });
  });
  it('use the ship and the tax to finish a job', () => {
    const with_ = (kind: 'ship' | 'tax', hand: number[]) => botMove(look(main(start(['normal', null]), s => { s.players[0].hand = hand; s.bank = [12, 12, 12, 12, 12]; s.players[0].cards = [{ kind, turn: 1 }]; }), 0), 'hard', () => 0.9);
    expect(with_('ship', [0, 0, 1, 0, 0])).toEqual({ do: 'play', card: 'ship', take: [0, 0, 0, 1, 1] }); expect(with_('tax', [0, 0, 1, 1, 0])).toEqual({ do: 'play', card: 'tax', resource: 'stone' });
  });
  it('do nothing when it isn’t their move', () => expect(botMove(look(main(start()), 2))).toBeNull());
});
describe('rooms', () => {
  const room = newRoom('ABC234', 'ann', 'Ann'), go = (r: Room, uid: string, a: RoomAction) => { const n = changeRoom(r, uid, a); if (typeof n === 'string') throw new Error(n); return n; };
  it('fill up, sort out names and start', () => {
    let r = go(room, 'bo', { do: 'join', name: 'Ann' }); expect(r.spots[1].name).toBe('Ann 2'); expect(go(r, 'bo', { do: 'join', name: 'Bo' })).toBe(r); expect(changeRoom(r, 'bo', { do: 'start' })).toMatch(/host/); r = go(r, 'ann', { do: 'bot', level: 'easy' }); r = go(r, 'ann', { do: 'level', spot: 2, level: 'hard' }); expect(r.spots[2].bot).toBe('hard'); r = go(r, 'ann', { do: 'bot', level: 'normal' });
    expect(changeRoom(r, 'ann', { do: 'bot', level: 'easy' })).toMatch(/full/); expect(changeRoom(r, 'cy', { do: 'join', name: 'Cy' })).toMatch(/full/); r = go(r, 'ann', { do: 'remove', spot: 3 }); r = go(r, 'ann', { do: 'start' }); expect(r).toMatchObject({ open: false, game: 1 });
    expect(changeRoom(r, 'cy', { do: 'join', name: 'Cy' })).toMatch(/started/); expect(changeRoom(r, 'ann', { do: 'start' })).toMatch(/started/); expect(go(r, 'bo', { do: 'join', name: 'Bo' })).toBe(r); expect(go(r, 'ann', { do: 'again' }).open).toBe(true); expect(changeRoom(go(r, 'ann', { do: 'again' }), 'ann', { do: 'again' })).toMatch(/started/);
  });
  it('pass the host on, keep seats warm during a game and close when empty', () => {
    const r = go(room, 'bo', { do: 'join', name: 'Bo' }); expect(go(r, 'ann', { do: 'leave' })).toMatchObject({ host: 'bo', spots: [{ uid: 'bo' }] }); const on = go(r, 'ann', { do: 'start' }); expect(go(on, 'bo', { do: 'leave' }).spots[1]).toMatchObject({ uid: null, bot: 'normal', name: 'Bo' }); expect(go(room, 'ann', { do: 'leave' }).spots).toEqual([]);
  });
  it('refuse strangers and nonsense', () => { for (const a of [{ do: 'leave' }, { do: 'start' }] as RoomAction[]) expect(changeRoom(room, 'zed', a)).toMatch(/not in/); expect(changeRoom(room, 'ann', { do: 'start' })).toMatch(/two players/); expect(changeRoom(room, 'ann', { do: 'remove', spot: 0 })).toMatch(/remove/); expect(changeRoom(room, 'ann', { do: 'level', spot: 0, level: 'easy' })).toMatch(/bot/); expect(changeRoom(room, 'ann', { do: 'bot', level: 'god' as 'easy' })).toMatch(/level/); expect(changeRoom(room, 'ann', { do: 'x' } as unknown as RoomAction)).toMatch(/sense/); expect(changeRoom(room, 'cy', { do: 'join', name: '<b>' })).toMatch(/letters/); });
  it('keep a timer on, and ignore silly options', () => { expect(go(room, 'ann', { do: 'opts', opts: { timer: 0, target: 8 } }).opts).toMatchObject({ timer: 90, target: 8 }); expect(readOptions({ target: 99, timer: 7, dice: 'loaded', handLimit: 'x', friendlyCrab: 1 })).toEqual(readOptions(null)); expect(readOptions({ dice: 'fair', timer: 45, friendlyCrab: false, handLimit: 9 })).toMatchObject({ dice: 'fair', timer: 45, friendlyCrab: false, handLimit: 9 }); });
  it('check names', () => { expect(['Zoë', 'Al 2', 'O\'Neil'].map(nameProblem)).toEqual([null, null, null]); for (const n of ['', 'a', ' Bob', 'x'.repeat(15), '💥💥', 4]) expect(nameProblem(n)).toBeTruthy(); });
});
