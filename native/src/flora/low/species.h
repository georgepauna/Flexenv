// The species of this folder: how big, where they live, their colours through the year, and their growers' own numbers.
#pragma once
#include "../types.h"

namespace env::flora::low {

/** A colour for each season, or none. */
using Year = std::array<Opt<Str>, 4>;
/** What a species wears beside its leaves. */
struct Dress {
  struct Flower {
    Str color;
    /** Through the year, where flower becomes berry; none while there is neither. */
    Opt<Year> turns;
    /** How much of the bush it colours far off. */
    Opt<double> share;
    Opt<Str> picture;
    /** Buttons in threes, not cards. */
    bool berry = false;
    /** Flat heads as wide as a hand, held level: an elder's. */
    bool umbel = false;
    int many = 0;
    /** Metres. */
    double size = 0;
    Opt<double> aspect;
    /** The least it looks up: -1 anywhere, 0 the upper half. */
    Opt<double> low;
  };
  /** Its bark or stem. */
  Str bark;
  /** Drops its leaves: fine twigs are drawn under them, so that a bare bush is not three sticks. */
  bool bare = false;
  Opt<Flower> flower;
};
const Named<Dress>& DRESS();
const List<Species>& PLANTS();

}  // namespace env::flora::low
