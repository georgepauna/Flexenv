// What both ways of drawing a place share: numbers for the card, and a frame told of a moment.
#pragma once
#include "flex/flex_stage.h"
#include "flexenv.h"
#include <cstring>

namespace flexenv {

inline flex::V3 v3(const std::array<double, 3>& a) { return {(float)a[0], (float)a[1], (float)a[2]}; }
template <size_t N, class T> void put(float (&o)[N], const T& v) { for (size_t i = 0; i < N && i < v.size(); i++) o[i] = (float)v[i]; }
/** The nearest number of sixteen bits, and never one without end. */
inline uint16_t half(float v) {
  uint32_t b;
  std::memcpy(&b, &v, 4);
  const uint32_t sign = b >> 16 & 0x8000, e = b >> 23 & 255, m = b & 0x7fffff;
  if (e >= 143) return (uint16_t)(sign | 0x7bff);
  if (e < 102) return (uint16_t)sign;
  if (e < 113) { const uint32_t k = 126 - e, w = m | 0x800000; return (uint16_t)(sign | ((w >> k) + (w >> (k - 1) & 1))); }
  return (uint16_t)(sign | std::min(0x7bffu, ((e - 112) << 10 | m >> 13) + (m >> 12 & 1)));
}
/** Tells a frame of the light, the air and the wind of a moment. */
inline void tell(flex::Frame& f, const State& s, const Light& l) {
  using namespace flex;
  const V3 above = v3(l.above), below = v3(l.below);
  // (light is counted here as three.js counts it: a white wall that the sun shines on squarely is `sun / pi` bright)
  f.time = s.time, f.sunTo = v3(l.sunTo), f.sun = v3(l.sun) * 3.14159265f, f.secondTo = v3(l.secondTo), f.second = v3(l.second) * 3.14159265f;
  f.sky = {}, f.sky[0] = (above + below) * 0.5f, f.sky[1] = (above - below) * 0.5f;
  f.fog = v3(l.fog), f.glow = v3(l.glow), f.hue = v3(l.hue), f.thick = (float)l.thick, f.thins = (float)l.thins, f.ground = (float)l.floor;
  f.exposure = (float)l.exposure, f.tone = l.film ? Tone::film : Tone::plain;
  f.wind = {(float)(l.wind[0] * l.speed), (float)(l.wind[1] * l.speed), (float)l.gusts, l.run};
  f.under = {(float)l.level, (float)l.murk, l.drowned, v3(l.underColor), v3(l.underFades)};
  f.lying = {(float)l.snow, (float)l.line, (uint32_t)l.seed, (float)l.wet, (float)l.pools};
}

}  // namespace flexenv
