// A place as meshes of loose triangles, and the cloth of small ones, each a brushed patch of a tone of its own, that lies over them all: what a renderer draws for a look whose leaves are `shards`.
export { cloudFacets, HEAPS, type CloudFacets } from './clouds';
export { skyFacets, type SkyFacets } from './dome';
export { fallFacets, type FallFacets } from './falls';
export { groundFacets, type GroundFacets } from './ground';
export { CLOTH, PAINT, REACH, shardCloth, type ShardCloth } from './shards';
export { facetStep, finestOf } from './net';
export { aboutOf, farFacets, thingFacets, type ThingFacets } from './things';
export { waterFacets, type WaterFacets } from './water';
