import { COST, type CardKind } from '@/core/engine';
import { Icon, Price, Sheet } from './Bits';
import { CARDS } from './words';

const BUILDS = [['path0', 'Path', COST.path, 'Joins your homes up. No points on its own.'], ['cottage0', 'Cottage', COST.cottage, '1 point. Has to be two corners from any other home.'], ['house0', 'Harbour house', COST.house, 'Replaces a cottage. 2 points and double the cards.'], ['card', 'Card', COST.card, 'A surprise. Play one each turn, but not on the turn you buy it.']] as const;
export const Help = () => (
  <Sheet title="How to play" icon="book" wide>
    <ol className="steps">
      <li><b>Settle in.</b> Everyone places two cottages and two paths. Your second cottage brings your first cards.</li>
      <li><b>Roll.</b> Every tile showing that number gives one card to each cottage on its corners, and two to each harbour house. The dots show how likely a number is, so 6 and 8 are the best.</li>
      <li><b>Trade and build.</b> Swap cards with anyone, or with the bank at 4 for 1. A home beside a dock gets the better rate on its sign.</li>
      <li><b>Mind the crab.</b> On a 7, anyone holding too many cards puts half back. Then the roller moves the crab, which blocks that tile and takes a card from a neighbour.</li>
    </ol>
    <h3>What things cost</h3>
    <ul className="list">{BUILDS.map(([id, name, cost, does]) => <li key={id}><Icon id={id} size={48} /><div className="grow"><b>{name}</b><p className="muted">{does}</p></div><Price pile={[...cost]} /></li>)}</ul>
    <h3>Bonus points</h3>
    <ul className="list">
      <li><Icon id="path1" size={48} /><div className="grow"><b>Longest boardwalk, 2 points</b><p className="muted">Five or more paths in one unbroken run, and more than anyone else.</p></div></li>
      <li><Icon id="net" size={48} /><div className="grow"><b>Crab Patrol, 2 points</b><p className="muted">Three or more crab nets played, and more than anyone else.</p></div></li>
    </ul>
    <h3>The cards</h3>
    <ul className="list">{(Object.keys(CARDS) as CardKind[]).map(k => <li key={k}><Icon id={k} size={48} /><div className="grow"><b>{CARDS[k].name}</b><p className="muted">{CARDS[k].does}</p></div></li>)}</ul>
  </Sheet>
);
