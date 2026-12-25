// Chance from a seed. Each group of decisions has its own stream, named: `stream(seed, "rivers")`. What one group draws can
// then grow or shrink without moving what any other group drew from the same seed.
#pragma once
#include "base.h"

namespace env {

/** Tommy Ettinger's mulberry32. It is one row of draws, so it is handed on by reference and cannot be copied. */
class Rng {
  uint32_t state;
 public:
  explicit Rng(uint32_t seed) : state(seed) {}
  Rng(const Rng&) = delete;
  Rng(Rng&&) = default;
  Rng& operator=(const Rng&) = delete;
  Rng& operator=(Rng&&) = default;
  /** From 0 up to 1, 1 left out. */
  double operator()() {
    state += 0x6d2b79f5u;
    uint32_t x = imul(state ^ state >> 15, state | 1u);
    x ^= x + imul(x ^ x >> 7, x | 61u);
    return static_cast<double>(x ^ x >> 14) * (1 / 4294967296.0);
  }
  double range(double lo, double hi) { return lo + (*this)() * (hi - lo); }
  /** A whole number, both ends included (`int` in TypeScript). */
  int int_(double lo, double hi) { return static_cast<int>(std::floor(lo + (*this)() * (hi - lo + 1))); }
  bool chance(double p) { return (*this)() < p; }
  template <class C> auto pick(const C& list) -> std::decay_t<decltype(list[0])> { return list[static_cast<std::size_t>(std::floor((*this)() * static_cast<double>(std::size(list))))]; }
  template <class T> T pick(std::initializer_list<T> list) { return list.begin()[static_cast<std::size_t>(std::floor((*this)() * static_cast<double>(list.size())))]; }
  /** One of a list of pairs, a thing and its share; the shares need not come to 1. */
  template <class C> auto weighted(const C& list) -> std::decay_t<decltype(std::begin(list)->first)> {
    double sum = 0;
    for (const auto& one : list) sum += one.second;
    double left = (*this)() * sum;
    for (const auto& one : list) if ((left -= one.second) <= 0) return one.first;
    // Rounding can leave a crumb after the last share.
    return std::prev(std::end(list))->first;
  }
  template <class T> T weighted(std::initializer_list<std::pair<T, double>> list) { return weighted<std::initializer_list<std::pair<T, double>>>(list); }
};
template <Num S> Rng rng(S seed) { return Rng(word(seed)); }

namespace few {
uint32_t hashed(uint32_t seed, std::string_view name);
inline uint32_t mixed(uint32_t h) { h = imul(h ^ h >> 13, 0xc2b2ae35u); return h ^ h >> 16; }
}  // namespace few
/** A seed for a named group of decisions. */
template <Num S> uint32_t hash(S seed, std::string_view name) { return few::hashed(word(seed), name); }
template <Num S> Rng stream(S seed, std::string_view name) { return Rng(hash(seed, name)); }
/** A whole number from two whole numbers and a seed: what a place on a lattice is, whoever asks and in whatever order. */
template <Num S, Num I, Num J> uint32_t hash2(S seed, I i, J j) {
  const uint32_t h = word(seed) ^ imul(word(i), 0x27d4eb2du) ^ imul(word(j), 0x165667b1u);
  return few::mixed(imul(h ^ h >> 15, 0x85ebca6bu));
}
/** The same as a number from 0 up to 1. */
template <Num S, Num I, Num J> double roll2(S seed, I i, J j) { return static_cast<double>(hash2(seed, i, j)) * (1 / 4294967296.0); }

}  // namespace env
