// The polygon clipping the library uses (polygon-clipping 0.15.7 over splaytree 3.2.4), with types: the same
// comparisons in the same order, so the same numbers to the last bit, and no memory of its own left behind.
#pragma once
#include "rt.h"
namespace js {
enum Clip { UNION, INTERSECTION, XOR, DIFFERENCE };
/** `union(first, ...more)` and its like. The first of `geoms` is what the others are taken from. */
V clip(Clip type, const V* geoms, int n);
/** The package as the library imports it: `{ union, intersection, xor, difference }`. */
V clipping();
}
