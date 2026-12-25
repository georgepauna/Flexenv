// What is long in the making and made once for a land: how it lies, its fields. Whoever asks for it has it at once, and waits; `prepare` makes
// it beforehand, a step at a time.
#pragma once
#include "../land/types.h"

namespace env::scatter {

/** Where a piece of the work stops: it has more to do in the next step, the piece after it has the next step, or that goes on in the same one. */
enum class Then { MORE, NEXT, ON };
/** How a thing is made: pieces of work one after another. What they work on is `made`, and whatever they hold among themselves. */
template <class T> struct Making {
  std::shared_ptr<T> made;
  List<Fn<Then()>> pieces;
  int at = 0, done = 0;
};
/**
 * Made no more than `count` steps after the first. What is made goes by the raster of heights, which every land has that differs in its works alone; `serves` says whether what
 * was made for those heights is what this land wants. It is kept beside that raster, so it holds no land that owns it (`Shared::unowned`).
 */
template <class T> struct Slow {
  int (*count)(const Land&);
  Making<T> (*make)(const Land&);
  bool (*serves)(const T&, const Land&);

  struct Kept { std::shared_ptr<T> t; };
  /** What there is of it, if it was made. */
  std::shared_ptr<T> has(const Land& land) const {
    const Kept* k = land.height.side().template find<Kept>();
    return k && serves(*k->t, land) ? k->t : nullptr;
  }
  /** Does one step more of it. */
  void step(const Land& land) const {
    if (has(land)) return;
    const Side& side = land.height.side();
    auto& m = side.template keep<Making<T>>([&] { return make(land); });
    m.done++;
    while (m.at < static_cast<int>(m.pieces.size())) {
      const Then t = m.pieces[m.at]();
      if (t == Then::MORE) return;
      m.at++;
      if (t == Then::NEXT) return;
    }
    const Kept k{m.made};
    side.template drop<Making<T>>(), side.template put<Kept>(k);
  }
  /** It stays while the raster of heights does, and nothing else is made of that. */
  T& of(const Land& land) const {
    for (;;) {
      if (const Kept* k = land.height.side().template find<Kept>(); k && serves(*k->t, land)) return *k->t;
      step(land);
    }
  }
  /** How many steps are left, or one or two fewer. */
  int left(const Land& land) const {
    if (has(land)) return 0;
    const auto* m = land.height.side().template find<Making<T>>();
    return max(1, count(land) + 1 - (m ? m->done : 0));
  }
};

}  // namespace env::scatter
