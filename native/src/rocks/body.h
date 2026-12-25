// The field of a rock: its bones as its stone, broken along its joints and worn, as a hand of a certain look would cut it.
#pragma once
#include "forms.h"
#include "stone.h"

namespace env::rocks {

/** What a look does to stone. */
struct Hand {
  /** How much small relief is made as shape. */
  double fine = 0;
  /** How much its faces swell and are broken into lesser ones. */
  double wave = 0;
  /** How much larger its blocks are than in life; how much of its wear shows on its edges, and how much rounder they are made. */
  double bold = 0, wear = 0, soft = 0;
};
/** Its fields remember what they were asked last, so they belong to one thread. */
struct Body {
  Field d;
  /** How many metres the field may say too much by. */
  double slack = 0;
  Field bed;
};
/** `cell` is how fine the skin will be cut, metres: nothing is made that it could not show. The bones have to stay (`bonesOf`). */
Body bodyOf(const Bones& b, const Nature& k, const Hand& h, uint32_t seed, double cell);

}  // namespace env::rocks
