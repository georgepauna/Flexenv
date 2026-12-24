// flexenv: a request becomes a model (`plan`), a model becomes land (`shape`), and everything a game is given comes from
// the land: the ground underfoot, the water, what stands on it, and geometry for any engine.
export * from './core';
export { landFrom, packLand } from './land/pack';
export { answerer, changeFrom, makeHere, type Answer, type Maker, type Near, type Told } from './make';
