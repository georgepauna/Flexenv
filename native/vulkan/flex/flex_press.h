// Pictures pressed into blocks of four by four pixels, sixteen bytes each, which a card reads as they are: a third of the memory
// and of what is read for every pixel. Colours go as BC7 or, on a phone, ASTC; pairs of numbers (normals) as BC5 or EAC. One mode
// of each is enough for surfaces that are painted, and keeps this quick: it runs while a game does.
#pragma once
#if defined(FLEX_PRESS_H) && FLEX_PRESS_H != 0xc305bcbf
#error "Two libraries of this program carry different copies of the shared files in flex/. Give all of them the same copy."
#endif
#ifndef FLEX_PRESS_H
#define FLEX_PRESS_H 0xc305bcbf
#include "flex_gpu.h"

namespace flex {
inline namespace v1_c305bcbf {

enum class Press : uint8_t { none, bc, astc };
/** What this card reads, of what the game has turned on (`textureCompressionBC`; `textureCompressionASTC_LDR` and `textureCompressionETC2`). */
inline Press pressOf(const Gpu& g) {
  const VkPhysicalDeviceFeatures& f = g.host.features;
  return f.textureCompressionBC ? Press::bc : f.textureCompressionASTC_LDR && f.textureCompressionETC2 ? Press::astc : Press::none;
}
/** The format of a picture of colours, as the screen has them, and of one of pairs of numbers from 0 to 1. */
inline VkFormat colorFormat(Press p) { return p == Press::bc ? VK_FORMAT_BC7_SRGB_BLOCK : p == Press::astc ? VK_FORMAT_ASTC_4x4_SRGB_BLOCK : VK_FORMAT_R8G8B8A8_SRGB; }
inline VkFormat pairFormat(Press p) { return p == Press::bc ? VK_FORMAT_BC5_UNORM_BLOCK : p == Press::astc ? VK_FORMAT_EAC_R11G11_UNORM_BLOCK : VK_FORMAT_R8G8_UNORM; }
/** Bytes that a picture takes; `unit` is a pixel's when it is not pressed. */
inline size_t pressedSize(Press p, uint32_t w, uint32_t h, uint32_t unit) { return p == Press::none ? (size_t)w * h * unit : (size_t)((w + 3) / 4) * ((h + 3) / 4) * 16; }

namespace press {
/** Sixteen bytes filled from the lowest bit on. */
struct Bits {
  uint64_t half[2] = {0, 0};
  int at = 0;
  void put(uint64_t v, int n) {
    if (at < 64) { half[0] |= v << at; if (at + n > 64) half[1] |= v >> (64 - at); }
    else half[1] |= v << (at - 64);
    at += n;
  }
  void out(uint8_t* to) const { for (int i = 0; i < 16; i++) to[i] = (uint8_t)(half[i >> 3] >> (i & 7) * 8); }
};

/** The two ends of the line through a block's colours along which they differ most. */
inline void ends(const float (&px)[16][3], float (&a)[3], float (&b)[3]) {
  float mid[3] = {0, 0, 0}, c[6] = {0, 0, 0, 0, 0, 0};
  for (const auto& p : px) for (int k = 0; k < 3; k++) mid[k] += p[k] / 16;
  for (const auto& p : px) { const float x = p[0] - mid[0], y = p[1] - mid[1], z = p[2] - mid[2]; c[0] += x * x, c[1] += x * y, c[2] += x * z, c[3] += y * y, c[4] += y * z, c[5] += z * z; }
  float w[3] = {c[0] + c[1] + c[2], c[1] + c[3] + c[4], c[2] + c[4] + c[5]};
  if (w[0] * w[0] + w[1] * w[1] + w[2] * w[2] < 1e-6f) w[0] = c[0] + 1e-3f, w[1] = c[3] + 1e-3f, w[2] = c[5] + 1e-3f;
  for (int i = 0; i < 4; i++) {
    const float x = c[0] * w[0] + c[1] * w[1] + c[2] * w[2], y = c[1] * w[0] + c[3] * w[1] + c[4] * w[2], z = c[2] * w[0] + c[4] * w[1] + c[5] * w[2], l = std::sqrt(x * x + y * y + z * z);
    if (l < 1e-9f) break;
    w[0] = x / l, w[1] = y / l, w[2] = z / l;
  }
  const float l = std::sqrt(w[0] * w[0] + w[1] * w[1] + w[2] * w[2]);
  float lo = 1e9f, hi = -1e9f;
  for (const auto& p : px) { const float t = ((p[0] - mid[0]) * w[0] + (p[1] - mid[1]) * w[1] + (p[2] - mid[2]) * w[2]) / l; lo = std::min(lo, t), hi = std::max(hi, t); }
  for (int k = 0; k < 3; k++) a[k] = std::min(255.0f, std::max(0.0f, mid[k] + w[k] / l * lo)), b[k] = std::min(255.0f, std::max(0.0f, mid[k] + w[k] / l * hi));
}
/** Which of `n` steps between two ends each pixel is nearest to; and how far off all of them are together. */
template <int N> float steps(const float (&px)[16][3], const float (&a)[3], const float (&b)[3], const float (&at)[N], uint8_t (&which)[16]) {
  float d[3] = {b[0] - a[0], b[1] - a[1], b[2] - a[2]}, all = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], off = 0;
  const float k = all > 0 ? 1 / all : 0;
  for (int i = 0; i < 16; i++) {
    const float t = ((px[i][0] - a[0]) * d[0] + (px[i][1] - a[1]) * d[1] + (px[i][2] - a[2]) * d[2]) * k;
    int s = std::min(N - 1, std::max(0, (int)(t * (N - 1) + 0.5f)));
    // (the steps are not quite even)
    if (s + 1 < N && std::fabs(at[s + 1] - t) < std::fabs(at[s] - t)) s++;
    if (s > 0 && std::fabs(at[s - 1] - t) < std::fabs(at[s] - t)) s--;
    which[i] = (uint8_t)s;
    for (int c = 0; c < 3; c++) { const float e = a[c] + d[c] * at[s] - px[i][c]; off += e * e; }
  }
  return off;
}
/** The ends that suit best where each pixel's step is settled (the least squares). */
template <int N> bool better(const float (&px)[16][3], const float (&at)[N], const uint8_t (&which)[16], float (&a)[3], float (&b)[3]) {
  float aa = 0, ab = 0, bb = 0, x[3] = {0, 0, 0}, y[3] = {0, 0, 0};
  for (int i = 0; i < 16; i++) { const float t = at[which[i]], s = 1 - t; aa += s * s, ab += s * t, bb += t * t; for (int c = 0; c < 3; c++) x[c] += s * px[i][c], y[c] += t * px[i][c]; }
  const float det = aa * bb - ab * ab;
  if (std::fabs(det) < 1e-4f) return false;
  for (int c = 0; c < 3; c++) a[c] = std::min(255.0f, std::max(0.0f, (x[c] * bb - y[c] * ab) / det)), b[c] = std::min(255.0f, std::max(0.0f, (y[c] * aa - x[c] * ab) / det));
  return true;
}

/** BC7, mode 6: one line through the block, sixteen steps along it, its ends seven bits a colour and one more that the three share. */
inline void bc7(const float (&px)[16][3], uint8_t* to) {
  static constexpr float AT[16] = {0, 4 / 64.f, 9 / 64.f, 13 / 64.f, 17 / 64.f, 21 / 64.f, 26 / 64.f, 30 / 64.f, 34 / 64.f, 38 / 64.f, 43 / 64.f, 47 / 64.f, 51 / 64.f, 55 / 64.f, 60 / 64.f, 1};
  float a[3], b[3], best = 1e30f;
  uint8_t which[16], kept[16]{};
  int ends_[2][3]{}, last[2]{};
  ends(px, a, b);
  for (int round = 0; round < 2; round++) {
    int e[2][3], p[2];
    float q[2][3];
    for (int k = 0; k < 2; k++) {
      const float* v = k ? b : a;
      float least = 1e30f;
      for (int bit = 0; bit < 2; bit++) {
        int t[3];
        float off = 0;
        for (int c = 0; c < 3; c++) t[c] = std::min(127, std::max(0, (int)((v[c] - (float)bit) * 0.5f + 0.5f))), off += (v[c] - (float)(t[c] * 2 + bit)) * (v[c] - (float)(t[c] * 2 + bit));
        if (off < least) { least = off, p[k] = bit; for (int c = 0; c < 3; c++) e[k][c] = t[c], q[k][c] = (float)(t[c] * 2 + bit); }
      }
    }
    const float off = steps(px, q[0], q[1], AT, which);
    if (off < best) best = off, std::memcpy(ends_, e, sizeof e), last[0] = p[0], last[1] = p[1], std::memcpy(kept, which, 16);
    if (round || best < 1 || !better(px, AT, which, a, b)) break;
  }
  // (the first pixel's step has a bit less: it has to be in the nearer half)
  if (kept[0] > 7) { for (uint8_t& w : kept) w = 15 - w; std::swap(last[0], last[1]); for (int c = 0; c < 3; c++) std::swap(ends_[0][c], ends_[1][c]); }
  Bits o;
  o.put(64, 7);
  for (int c = 0; c < 3; c++) o.put((uint64_t)ends_[0][c], 7), o.put((uint64_t)ends_[1][c], 7);
  o.put(127, 7), o.put(127, 7), o.put((uint64_t)last[0], 1), o.put((uint64_t)last[1], 1);
  for (int i = 0; i < 16; i++) o.put(kept[i], i ? 4 : 3);
  o.out(to);
}
/** ASTC, four by four: one line through the block, eight steps along it, its ends eight bits a colour. */
inline void astc(const float (&px)[16][3], uint8_t* to) {
  static constexpr float AT[8] = {0, 9 / 64.f, 18 / 64.f, 27 / 64.f, 37 / 64.f, 46 / 64.f, 55 / 64.f, 1};
  float a[3], b[3], best = 1e30f;
  uint8_t which[16], kept[16]{};
  int e[2][3]{};
  ends(px, a, b);
  for (int round = 0; round < 3; round++) {
    float q[2][3];
    for (int c = 0; c < 3; c++) q[0][c] = std::floor(a[c] + 0.5f), q[1][c] = std::floor(b[c] + 0.5f);
    const float off = steps(px, q[0], q[1], AT, which);
    if (off < best) { best = off, std::memcpy(kept, which, 16); for (int k = 0; k < 2; k++) for (int c = 0; c < 3; c++) e[k][c] = (int)q[k][c]; }
    else break;
    if (best < 1 || !better(px, AT, which, a, b)) break;
  }
  // (the end that is darker on the whole is the first, or the block would be read in another way)
  if (e[1][0] + e[1][1] + e[1][2] < e[0][0] + e[0][1] + e[0][2]) { for (uint8_t& w : kept) w = 7 - w; for (int c = 0; c < 3; c++) std::swap(e[0][c], e[1][c]); }
  Bits o;
  // (a grid of four by four steps of three bits; one part; its ends said directly)
  o.put(0x53, 11), o.put(0, 2), o.put(8, 4);
  for (int c = 0; c < 3; c++) o.put((uint64_t)e[0][c], 8), o.put((uint64_t)e[1][c], 8);
  // (the steps begin at the far end of the block and run back)
  for (int i = 0; i < 16; i++) for (int k = 0; k < 3; k++) if (kept[i] >> k & 1) { const int bit = 127 - i * 3 - k; o.half[bit >> 6] |= 1ull << (bit & 63); }
  o.out(to);
}
/** BC4, half of a BC5: eight steps between two numbers. */
inline void bc4(const uint8_t (&v)[16], uint8_t* to) {
  int lo = 255, hi = 0;
  for (int x : v) lo = std::min(lo, x), hi = std::max(hi, x);
  uint64_t o = (uint64_t)hi | (uint64_t)lo << 8;
  if (hi > lo) for (int i = 0; i < 16; i++) {
    // (from the first number, which is the greater, to the second; they are named 0, 2, 3 … 7, 1)
    const int s = ((hi - v[i]) * 14 + (hi - lo)) / ((hi - lo) * 2);
    o |= (uint64_t)(s == 0 ? 0 : s == 7 ? 1 : s + 1) << (16 + i * 3);
  }
  for (int i = 0; i < 8; i++) to[i] = (uint8_t)(o >> i * 8);
}
/** EAC, half of an R11G11: a middle, a measure, and one of sixteen rows of eight steps. Its pixels go down before they go across. */
inline void eac(const uint8_t (&v)[16], uint8_t* to) {
  static constexpr int8_t ROW[16][4] = {{2, 5, 8, 14}, {2, 6, 9, 12}, {1, 4, 7, 12}, {1, 3, 5, 12}, {2, 5, 7, 11}, {2, 6, 8, 10}, {3, 6, 7, 10}, {2, 4, 7, 10}, {1, 5, 7, 9}, {1, 4, 7, 9}, {1, 3, 7, 9}, {1, 4, 6, 9}, {2, 3, 6, 9}, {0, 1, 2, 9}, {3, 5, 7, 8}, {2, 4, 6, 8}};
  int lo = 255, hi = 0;
  for (int x : v) lo = std::min(lo, x), hi = std::max(hi, x);
  // (in eighths of a step of a byte, as they are read: base * 8 + 4 + step * measure * 8)
  int best = 1 << 30, base = 0, row = 0, much = 0;
  uint8_t which[16], kept[16]{};
  if (hi - lo <= 1) {
    // (a row that has a step of 0, or nearly: flat is flat)
    base = lo, row = 13, much = 1;
    for (int i = 0; i < 16; i++) kept[i] = v[i] > lo ? 5 : 4;
  } else for (int r = 0; r < 16; r++) {
    // (steps go from -row - 1 to row)
    const int far = ROW[r][3], width = far * 2 + 1;
    const int m = std::min(15, std::max(1, (hi - lo + width / 2) / width));
    for (int mm = m; mm <= std::min(15, m + 1); mm++) {
      const int b = std::min(255, std::max(0, (hi + lo + mm + 1) / 2));
      int off = 0;
      for (int i = 0; i < 16 && off < best; i++) {
        const int d = v[i] - b, side = d < 0;
        int near = 1 << 30, s = 0;
        for (int k = 0; k < 4; k++) { const int at = std::min(255, std::max(0, b + (side ? -ROW[r][k] - 1 : ROW[r][k]) * mm)) - v[i]; if (at * at < near) near = at * at, s = k; }
        which[i] = (uint8_t)(side ? s : s + 4), off += near;
      }
      if (off < best) best = off, base = b, row = r, much = mm, std::memcpy(kept, which, 16);
    }
  }
  uint64_t o = (uint64_t)base << 56 | (uint64_t)much << 52 | (uint64_t)row << 48;
  for (int x = 0; x < 4; x++) for (int y = 0; y < 4; y++) o |= (uint64_t)kept[y * 4 + x] << (45 - (x * 4 + y) * 3);
  for (int i = 0; i < 8; i++) to[i] = (uint8_t)(o >> (56 - i * 8));
}
}  // namespace press

/** Presses a picture: four bytes a pixel for colours (the fourth is not kept), two for pairs. What does not fill its last blocks is repeated in them. */
inline void pressed(Press p, bool color, const uint8_t* px, uint32_t w, uint32_t h, std::vector<uint8_t>& out) {
  const uint32_t unit = color ? 4 : 2;
  if (p == Press::none) { out.insert(out.end(), px, px + (size_t)w * h * unit); return; }
  size_t at = out.size();
  out.resize(at + pressedSize(p, w, h, unit));
  for (uint32_t y = 0; y < h; y += 4) for (uint32_t x = 0; x < w; x += 4, at += 16) {
    const auto pixel = [&](int i) { return px + ((size_t)((y + (uint32_t)(i >> 2)) % h) * w + (x + (uint32_t)(i & 3)) % w) * unit; };
    if (color) {
      float v[16][3];
      for (int i = 0; i < 16; i++) { const uint8_t* q = pixel(i); for (int c = 0; c < 3; c++) v[i][c] = q[c]; }
      p == Press::bc ? press::bc7(v, &out[at]) : press::astc(v, &out[at]);
    } else for (int c = 0; c < 2; c++) {
      uint8_t v[16];
      for (int i = 0; i < 16; i++) v[i] = pixel(i)[c];
      p == Press::bc ? press::bc4(v, &out[at + (size_t)c * 8]) : press::eac(v, &out[at + (size_t)c * 8]);
    }
  }
}

}  // namespace v1_c305bcbf
}  // namespace flex
#endif  // FLEX_PRESS_H
