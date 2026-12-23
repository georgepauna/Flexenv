// flexenv: a request becomes a model (`plan`), a model becomes land (`shape`), and everything a game is given comes from
// the land: the ground underfoot, the water, what stands on it, and geometry for any engine.
export * from './geom';
export { endsOf, plan } from './plan';
export * from './request';
export * from './model';
export * from './land';
export * from './scatter';
export * from './flora';
export * from './rocks';
export * from './sky';
export * from './look';
export * from './surface';
export * from './mesh';
export { bringOwn, type OwnArt } from './own';
export * from './game';
export { answerer, changeFrom, doJob, makeHere, type Answer, type JobKind, type Jobs, type Maker, type Near, type Told } from './make';
export * from './catalogue/worlds';
export { PLACES, placeOf, placesFor, registerPlace, type Bones, type ParamDef, type PlaceContext, type PlaceDef, type Weathers } from './catalogue/places';
export { BIOMES, biomeOf, type Biome } from './catalogue/biomes';
