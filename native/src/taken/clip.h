// The polygon clipping the library uses, on plain points: polygon-clipping 0.15.7 (over splaytree 3.2.4 and the exact
// orientation test of robust-predicates 3.0.3), with the same comparisons in the same order and so the same numbers to the last
// bit. It stands on the standard library and on `Kept` (kept.h), which clip.cpp uses twice for what a thread
// keeps; another project that takes clip.h and clip.cpp takes that too, or a plain `thread_local` where it is not built with MinGW.
#pragma once
#include <array>
#include <vector>

#ifndef FLEX_CLIP
#define FLEX_CLIP flexclip
#endif
namespace FLEX_CLIP {
using Ring = std::vector<std::array<double, 2>>;
/** An outer ring, then its holes. */
using Poly = std::vector<Ring>;
using MPoly = std::vector<Poly>;
enum class Op { Union, Intersection, Xor, Difference };
/** `union(first, ...more)` and its like: the first of `geoms` is what the others are taken from. It throws `std::runtime_error` where the package throws an `Error`. */
MPoly clip(Op op, const std::vector<const MPoly*>& geoms);
}  // namespace FLEX_CLIP
