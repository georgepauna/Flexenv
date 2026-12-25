#include "print.h"

namespace env::land {
namespace {
struct Print {
  uint32_t a = 0x811c9dc5u, b = 0x9e3779b9u;
  void eat(uint32_t n) { a = imul(a ^ n, 0x01000193u), a ^= a >> 15, b = imul(b ^ n, 0x85ebca6bu), b ^= b >> 13; }
  void see(bool v) { eat(v ? 1 : 2); }
  void see(int v) { see(static_cast<double>(v)); }
  // (0 and -0 are the same height)
  void see(double v) {
    uint64_t bits;
    v += 0.0, std::memcpy(&bits, &v, 8), eat(static_cast<uint32_t>(bits)), eat(static_cast<uint32_t>(bits >> 32));
  }
  void see(const Str& v) { units(v, [&](uint32_t c) { eat(c); }); }
  void see(const V2& v) { eat(2), see(v[0]), see(v[1]); }
  void see(const Ring& v) { eat(static_cast<uint32_t>(v.size())); for (const V2& p : v) see(p); }
  void see(const Shared<F32>& v) { for (const F32& f : v) { uint32_t w; std::memcpy(&w, &f, 4), eat(w == 0x80000000u ? 0 : w); } }
  void see(const Shared<uint8_t>& v) { for (const uint8_t n : v) eat(n); }
  void see(const Shared<uint16_t>& v) { for (const uint16_t n : v) eat(n); }
  template <class T> void see(const Opt<T>& v) { if (v) see(*v); else eat(0); }
  /** Several things as the list they are in TypeScript. */
  template <class... T> void all(const T&... v) { eat(sizeof...(T)), (see(v), ...); }
};
}  // namespace

Str printOf(const Land& land) {
  Print p;
  p.all(land.nx, land.nz, land.cell, land.step, land.height, land.ice, land.body, land.drain, land.soil, land.damp, land.open, land.kind, land.low, land.high);
  if (const auto& b = land.beyond) p.all(b->nx, b->nz, b->cell, b->height, b->body, b->kind, b->ice);
  for (const River& r : land.rivers) {
    p.all(r.id, r.from, r.into, r.line, r.level, r.width, r.bank, r.depth, r.speed);
    for (const River::Fall& f : r.falls) p.all(f.at, f.top, f.foot, f.pool);
  }
  for (const Lake& l : land.lakes) p.all(l.id, l.level, l.middle, l.deep, l.area, l.out, l.salt);
  return hex(p.a, 8) + hex(p.b, 8);
}

}  // namespace env::land
