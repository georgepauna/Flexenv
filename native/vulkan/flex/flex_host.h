// What Flexitect, Flexoid and Flexenv share so that one game can draw all three: the qualities, what a game hands over of its
// Vulkan, and the description of a frame, so that houses, people and land stand in one light and throw their shadows into one map.
// This file, and every file beside it, is the same letter for letter in all three libraries. None of them reads another.
//
// Vulkan 1.1 is the floor and no extension is asked for. The game owns the device, the window and the frame; a library makes its
// own buffers and pictures and records into the game's command buffers. Nothing here submits anything.
#pragma once
#if defined(FLEX_HOST_H) && FLEX_HOST_H != 0x1e1dbc4b
#error "Two libraries of this program carry different copies of the shared files in flex/. Give all of them the same copy."
#endif
#ifndef FLEX_HOST_H
#define FLEX_HOST_H 0x1e1dbc4b
#ifndef VK_NO_PROTOTYPES
#define VK_NO_PROTOTYPES
#endif
#include <vulkan/vulkan.h>
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstring>

namespace flex {
inline namespace v1_1e1dbc4b {

// ---- the qualities ----------------------------------------------------------------------------------------------------

enum class Level : uint8_t { phone, low, medium, high, ultra };
inline constexpr const char* LEVELS[5] = {"phone", "low", "medium", "high", "ultra"};

/** How much a machine is asked to do. A game takes a level and may change single values of it; it says nothing of how a thing looks. */
struct Quality {
  /** Pixels along a side of a surface's picture. */
  int texture = 256;
  /** Pixels along a side of a shadow map, 0 for no shadows; how many maps one behind another; the most places one is looked up in for a pixel; and to how many metres shadows go. */
  int shadow = 2048;
  int cascades = 2;
  int taps = 5;
  float shade = 180;
  /** Metres to which things are drawn. */
  float reach = 1600;
  /** A thing's level of detail is chosen as if it stood this many times closer. */
  float closer = 1;
  /** Pixels high at which a thing is let go. */
  float least = 7;
  /** Lamps near the eye that light what is round them, for the whole frame. */
  int lamps = 16;
  /** Reflections. */
  bool mirror = false;
  /** Lines, shade in corners, light that spills. Without it everything is drawn straight to the screen. */
  bool finish = true;
  /** Samples a pixel: 1 and 4 are all that Vulkan promises. */
  int samples = 4;
  /** Anisotropic filtering, where the device has it. */
  int aniso = 8;
  /** The game's own, by no level: the share of the screen's pixels along each side that is drawn, and the milliseconds of a frame for making things. */
  float scale = 1;
  float spare = 4;
};
inline constexpr Quality QUALITIES[5] = {
    // texture, shadow, cascades, taps, shade, reach, closer, least, lamps, mirror, finish, samples, aniso
    {128, 0, 0, 0, 0, 500, 0.5f, 14, 4, false, false, 4, 2},
    {256, 1024, 2, 5, 90, 900, 0.75f, 10, 8, false, false, 4, 4},
    {256, 2048, 2, 5, 180, 1600, 1, 7, 16, false, true, 4, 8},
    {512, 2048, 2, 5, 320, 2600, 1.5f, 5, 32, true, true, 4, 8},
    {1024, 4096, 2, 9, 600, 5000, 2, 3, 64, true, true, 4, 16},
};
inline constexpr const Quality& qualityOf(Level l) { return QUALITIES[(int)l]; }
/** A level by its name, `medium` for a name there is none of. */
inline Level levelOf(const char* name) {
  for (int i = 0; i < 5; i++) if (!std::strcmp(name, LEVELS[i])) return (Level)i;
  return Level::medium;
}

// ---- numbers ----------------------------------------------------------------------------------------------------------

struct V3 {
  float x = 0, y = 0, z = 0;
  friend constexpr V3 operator+(V3 a, V3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
  friend constexpr V3 operator-(V3 a, V3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
  friend constexpr V3 operator*(V3 a, float k) { return {a.x * k, a.y * k, a.z * k}; }
};
inline constexpr float dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline constexpr V3 cross(V3 a, V3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
inline float length(V3 a) { return std::sqrt(dot(a, a)); }
inline V3 normal(V3 a) { const float l = length(a); return l > 0 ? a * (1 / l) : V3{0, 1, 0}; }

/** Sixteen numbers, a column after another, as GLSL has them. */
struct M4 {
  float m[16] = {1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1};
  float operator()(int row, int column) const { return m[column * 4 + row]; }
  float& operator()(int row, int column) { return m[column * 4 + row]; }
  friend M4 operator*(const M4& a, const M4& b) {
    M4 o;
    for (int c = 0; c < 4; c++) for (int r = 0; r < 4; r++) { float s = 0; for (int k = 0; k < 4; k++) s += a(r, k) * b(k, c); o(r, c) = s; }
    return o;
  }
  V3 at(V3 p) const { return {m[0] * p.x + m[4] * p.y + m[8] * p.z + m[12], m[1] * p.x + m[5] * p.y + m[9] * p.z + m[13], m[2] * p.x + m[6] * p.y + m[10] * p.z + m[14]}; }
  V3 along(V3 p) const { return {m[0] * p.x + m[4] * p.y + m[8] * p.z, m[1] * p.x + m[5] * p.y + m[9] * p.z, m[2] * p.x + m[6] * p.y + m[10] * p.z}; }
};
/** Something that stands somewhere, turned about +Y, as `rotation.y` of three.js. */
inline M4 stood(V3 at, float turn = 0, float size = 1) {
  const float c = std::cos(turn) * size, s = std::sin(turn) * size;
  M4 o;
  o.m[0] = c, o.m[2] = -s, o.m[5] = size, o.m[8] = s, o.m[10] = c, o.m[12] = at.x, o.m[13] = at.y, o.m[14] = at.z;
  return o;
}
/** Turned by an angle about an axis through a point. */
inline M4 turned(V3 axis, float angle, V3 through = {}) {
  const V3 a = normal(axis);
  const float c = std::cos(angle), s = std::sin(angle), t = 1 - c;
  M4 o;
  o.m[0] = t * a.x * a.x + c, o.m[1] = t * a.x * a.y + s * a.z, o.m[2] = t * a.x * a.z - s * a.y;
  o.m[4] = t * a.x * a.y - s * a.z, o.m[5] = t * a.y * a.y + c, o.m[6] = t * a.y * a.z + s * a.x;
  o.m[8] = t * a.x * a.z + s * a.y, o.m[9] = t * a.y * a.z - s * a.x, o.m[10] = t * a.z * a.z + c;
  const V3 d = through - o.along(through);
  o.m[12] = d.x, o.m[13] = d.y, o.m[14] = d.z;
  return o;
}
/** The way back of something that turns, moves and grows by one measure in all directions. */
inline M4 undone(const M4& a) {
  const float k = 1 / std::max(1e-20f, a.m[0] * a.m[0] + a.m[1] * a.m[1] + a.m[2] * a.m[2]);
  M4 o;
  for (int r = 0; r < 3; r++) for (int c = 0; c < 3; c++) o(r, c) = a(c, r) * k;
  const V3 t = o.along({a.m[12], a.m[13], a.m[14]});
  o.m[12] = -t.x, o.m[13] = -t.y, o.m[14] = -t.z;
  return o;
}
/** The camera's own frame (it looks along -z, +y is up in it): from the world into it. */
inline M4 looking(V3 eye, V3 at, V3 up = {0, 1, 0}) {
  const V3 z = normal(eye - at), x = normal(cross(up, z)), y = cross(z, x);
  M4 o;
  o(0, 0) = x.x, o(0, 1) = x.y, o(0, 2) = x.z, o(0, 3) = -dot(x, eye);
  o(1, 0) = y.x, o(1, 1) = y.y, o(1, 2) = y.z, o(1, 3) = -dot(y, eye);
  o(2, 0) = z.x, o(2, 1) = z.y, o(2, 2) = z.z, o(2, 3) = -dot(z, eye);
  return o;
}
/** A lens for this frame: +y is up in the world and down in Vulkan's picture, and depth is 1 at `near` and 0 at `far`, which keeps it fine a long way off. `high` is how much is seen up and down, in radians. */
inline M4 lens(float high, float wideByHigh, float near_, float far_) {
  const float f = 1 / std::tan(high / 2);
  M4 o;
  o.m[0] = f / wideByHigh, o.m[5] = -f, o.m[10] = near_ / (far_ - near_), o.m[11] = -1, o.m[14] = far_ * near_ / (far_ - near_), o.m[15] = 0;
  return o;
}

/** The six sides of what a camera or a shadow map sees; a thing is outside when it lies wholly behind one of them. */
struct Seen {
  float side[6][4];
  Seen() : Seen(M4{}) {}
  explicit Seen(const M4& clip) {
    for (int i = 0; i < 3; i++) for (int k = 0; k < 2; k++) {
      float* p = side[i * 2 + k];
      // (depth goes from 0 to 1, the other two from -1 to 1)
      for (int c = 0; c < 4; c++) p[c] = i == 2 ? (k ? clip(3, c) - clip(2, c) : clip(2, c)) : clip(3, c) + (k ? -clip(i, c) : clip(i, c));
      const float l = std::sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]);
      if (l > 1e-12f) for (int c = 0; c < 4; c++) p[c] /= l;
    }
  }
  bool ball(V3 at, float radius) const {
    for (const auto& p : side) if (p[0] * at.x + p[1] * at.y + p[2] * at.z + p[3] < -radius) return false;
    return true;
  }
  /** A box by its middle and its three half sides, each a way in the world. */
  bool box(V3 at, V3 a, V3 b, V3 c) const {
    for (const auto& p : side) {
      const V3 n{p[0], p[1], p[2]};
      if (dot(n, at) + p[3] < -(std::fabs(dot(n, a)) + std::fabs(dot(n, b)) + std::fabs(dot(n, c)))) return false;
    }
    return true;
  }
};

// ---- a frame ----------------------------------------------------------------------------------------------------------

/** What a game hands over once. */
struct Host {
  VkInstance instance = VK_NULL_HANDLE;
  VkPhysicalDevice card = VK_NULL_HANDLE;
  VkDevice device = VK_NULL_HANDLE;
  PFN_vkGetInstanceProcAddr get = nullptr;
  /** The family of the queue that the game's command buffers go to; it draws, computes and copies. */
  uint32_t family = 0;
  VkPipelineCache cache = VK_NULL_HANDLE;
  /** How many frames are on their way at once. A frame's `slot` is one of them, and the card is done with it when it comes round again. */
  uint32_t slots = 2;
  /** What the game has turned on when it made the device; each has a way without it. */
  VkPhysicalDeviceFeatures features{};
  /** `VK_KHR_draw_indirect_count` or Vulkan 1.2's `drawIndirectCount`, and `VK_KHR_depth_stencil_resolve`. */
  bool drawCount = false;
  bool depthResolve = false;
};

/**
 * What a material draws into: a render pass and what its pictures are. `ink` tells whether it has the second picture, for lines and hollows; `straight`, that no finish comes after, and
 * the material lays its light out for the screen by itself (the picture's format has the screen's curve: `…_SRGB`). `Finish::target` (flex_finish.h) is the one that goes with a finish.
 */
struct Target {
  VkRenderPass pass = VK_NULL_HANDLE;
  uint32_t subpass = 0;
  VkSampleCountFlagBits samples = VK_SAMPLE_COUNT_4_BIT;
  bool ink = false;
  bool straight = true;
};

/** A lamp of the frame, in the world. */
struct Lamp {
  V3 at;
  /** Where its light is lost, metres. */
  float reach = 8;
  /** Its light, brightness and all. */
  V3 color;
  /** How much it wavers, 0 to 1. */
  float flicker = 0;
  /** It goes with somebody (a torch) and lights rooms too; one that stands outside does not shine through walls into them. */
  bool carried = false;
};

/** How light is laid out on a screen: as a film and its print do, plainly (colours stay what they are until they are nearly white), or by the curve that three.js calls ACES. */
enum class Tone : uint32_t { film, plain, aces };
/** What the shade of hills is read from: a picture of two numbers a point, how high the shade reaches there and how soft its edge is, both in metres. It lies from `from` (x, z) on and is `size` metres wide and deep. */
struct Hills { VkImageView view = VK_NULL_HANDLE; float from[2] = {0, 0}, size[2] = {0, 0}; };
/** What the shade of clouds is read from: a picture with smaller ones of itself that goes on for ever, its red how much cloud there is and its alpha the large unevenness; how far it has drifted; from how much on there is a cloud; and how much of the sun one takes, 0 for no clouds. */
struct Clouds { VkImageView view = VK_NULL_HANDLE; float drift[2] = {0, 0}; float from = 1, takes = 0; };
/** The wind: metres a second along x and z; how gusty it is, 0 to 1; and how many metres of air have gone by since the beginning, which cannot be had from the time, for the wind changes. */
struct Wind { float x = 0, z = 0, gusts = 0; double run = 0; };
/** Water that an eye may be under: how high it stands, how thick it is to a metre, whether the eye is under it, its colour, and how fast each colour fades with depth. */
struct Under { float level = -1e6f, thick = 0; bool here = false; V3 color, fades; };
/** What lies on things: how deep the snow is in metres and from what height on, and the seed of its ragged edge; how wet things are, and how much stands in pools, each 0 to 1. */
struct Lying { float snow = 0, line = -1e6f; uint32_t seed = 0; float wet = 0, pools = 0; };
/** What is done to the whole of a picture for a look: by the finish (flex_finish.h), and without one the colour alone, by the materials (`Frame::look`). How a thing is lit and hatched is its material's. */
struct Look {
  /** How wide a line is, in points of a screen that is 1080 high (0 for none); its colour; how much it has of the colour it goes round instead; and how much is drawn of folds within a thing. */
  float line = 0;
  V3 lineColor{0.0075f, 0.0065f, 0.0048f};
  float lineOwn = 0, folds = 0.5f;
  /** How many times as wide the line is that goes round a whole thing (a row of 64 and up), where it stands before the sky, the ground or what is well behind it. */
  float outline = 1;
  /** How much of the light from all round a corner loses, and how much light spills over what is brighter than the screen. */
  float hollows = 0.6f, bloom = 0.35f;
  /** How much darker the picture's corners are. */
  float corners = 0.05f;
  /** How wide the strokes of a brush are, 0 for none; and how strong colour is, 1 for as it is. */
  float smear = 0, saturation = 1;
  /** The colour of what little an eye sees by night, and how much of that there is. */
  V3 shadow{0.0103f, 0.0144f, 0.0296f};
  float night = 1;
  /** How far an eye opens in the dark of a wood, in powers of two that are still ordinary (Flexenv has 0.35 where it draws and 0.9 where it paints); less than 0 for an eye that does not. */
  float opens = 0.9f;
};

/**
 * What a lens does: at how many metres before the eye the picture is sharp, 0 for everywhere; and how wide a disc it makes of a point of light that is far off, as a part of the picture's height (0.03 at the most). What is nearer or further is
 * soft by as much more as it is further from there; what is nearer than a third of the way there no more than that. The finish does it (flex_finish.h), and only there: without one a picture is sharp everywhere.
 */
struct Focus { float at = 0, soft = 0.012f; };

/** What a game says of a frame. Light is counted as three.js counts it: a white wall that the sun shines on squarely is `sun / pi` bright. */
struct Frame {
  uint32_t slot = 0;
  /** From the world to the camera's frame, and its lens (`looking`, `lens`). */
  M4 view, projection;
  float near_ = 0.06f, far_ = 1600;
  /** Of the picture that is drawn into, in pixels. */
  float width = 0, height = 0;
  /** Pixels to a point of the screen: a line is as wide on a fine screen as on a coarse one. */
  float point = 1;
  /** Seconds, for whatever moves by itself. A shader is given what is left over whole times 16384 of them, or its steps would grow coarse after some hours: so whatever moves there goes round a whole number of times in 16384 seconds. */
  double time = 0;
  /** The way to the sun (or the moon), and its light. */
  V3 sunTo{0.4f, 0.75f, 0.5f}, sun{3.9f, 2.9f, 1.8f};
  /** A second sun, which throws no shadows; no light where there is none. */
  V3 secondTo{0, 1, 0}, second{};
  /** To how many metres the nearest shadow map goes. 0 leaves it to the quality, which is right for houses; a game about people wants it at some 8, for the shade of a hat's brim on a face. */
  float close = 0;
  /** The light from all round (`skyOf`). */
  std::array<V3, 9> sky{};
  /** The air: its colour; the colour it has towards the sun; how much of it there is to a metre, by how much less that is for every metre up, and from what height on. How the blue goes first (three times 1 for a plain fog). */
  V3 fog{0.88f, 0.8f, 0.66f}, glow{0.88f, 0.8f, 0.66f}, hue{1, 1, 1};
  float thick = 0, thins = 0, ground = 0;
  float exposure = 1;
  Tone tone = Tone::film;
  /**
   * The look that the finish was made with. Without a finish the materials do by it what is colour alone, so that a picture has the same colours either way: `saturation`, `corners`, `shadow` and `night`. Lines, hollows, spilt light, the brush and
   * the eye that opens need the whole picture, and are the finish's. Read in `Stage::begin`; none leaves colours as they are.
   */
  const Look* look = nullptr;
  Focus focus;
  Wind wind;
  Hills hills;
  Clouds clouds;
  Under under;
  Lying lying;
  const Lamp* lamps = nullptr;
  uint32_t lampCount = 0;
};

inline float lightness(V3 c) { return 0.2126f * c.x + 0.7152f * c.y + 0.0722f * c.z; }
/** How light the screen shows a grey light of `x`, exposure counted in, by `Tone::film`: `flexPrint` in GLSL. */
inline float printed(float x) {
  if (x >= 0.4435f) return 1 - 0.52f * std::exp(-2.2115f * (x - 0.4435f));
  if (x >= 0.2f) return 1.15f * x - 0.03f;
  const float u = std::max(x, 0.0f) * 5, s = std::sqrt(u);
  return u * (0.016140f + s * (0.111074f + s * (0.133204f + s * (0.113117f - s * 0.174042f))));
}
/** How light a grey card lies that has the open sky over it. */
inline float openLight(const Frame& f) {
  const V3 up = f.sky[0] + f.sky[1] - f.sky[6] - f.sky[8];
  return std::max(1e-5f, (lightness(up) + lightness(f.sun) * std::max(normal(f.sunTo).y, 0.12f) / 3.14159265f) * 0.2f);
}
/** What of a look is colour alone, as `flexVivid` and `flexDusk` in GLSL take it: how much stronger colour is, how much darker the picture's corners are, one over how light open country is; what colour the shade has, and how much of a night it is. */
struct Colouring { float vivid = 0, corners = 0, open = 0, dim[3] = {0, 0, 0}, night = 0; };
inline Colouring colouringOf(const Look& l, const Frame& f) {
  const float light = openLight(f), deep = std::max(1e-3f, lightness(l.shadow));
  // (what is mixed on a palette the materials have mixed so already: only what is stronger than that is left to do)
  return {l.saturation > 1.1f ? l.saturation - 1 : 0, l.corners, 1 / light, {std::sqrt(l.shadow.x / deep), std::sqrt(l.shadow.y / deep), std::sqrt(l.shadow.z / deep)}, l.night * std::min(1.0f, std::max(0.0f, (std::log2(0.022f) - std::log2(light)) / 2.4f))};
}

/**
 * The light from all round as nine numbers a colour, from what the sky is in each direction: `of(way)` is how bright it is there.
 * A white wall that faces `n` is then as bright as the sum of them by 1, y, z, x, xy, yz, 3zz-1, xz, xx-yy (`flexSky` in GLSL).
 */
template <class Of> std::array<V3, 9> skyOf(Of of) {
  constexpr float Y[9] = {0.282095f, 0.488603f, 0.488603f, 0.488603f, 1.092548f, 1.092548f, 0.315392f, 1.092548f, 0.546274f};
  // (each band is let through by as much as a wall, which gathers half a sky, leaves of it)
  constexpr float KEPT[9] = {1, 2.0f / 3, 2.0f / 3, 2.0f / 3, 0.25f, 0.25f, 0.25f, 0.25f, 0.25f};
  std::array<V3, 9> o{};
  float all = 0;
  const int N = 32;
  for (int j = 0; j < N; j++) for (int i = 0; i < N * 2; i++) {
    const float up = ((j + 0.5f) / N - 0.5f) * 3.14159265f, a = (i + 0.5f) / N * 3.14159265f, c = std::cos(up);
    const V3 w{c * std::cos(a), std::sin(up), c * std::sin(a)}, l = of(w) * c;
    const float b[9] = {1, w.y, w.z, w.x, w.x * w.y, w.y * w.z, 3 * w.z * w.z - 1, w.x * w.z, w.x * w.x - w.y * w.y};
    for (int k = 0; k < 9; k++) o[k] = o[k] + l * b[k];
    all += c;
  }
  for (int k = 0; k < 9; k++) o[k] = o[k] * (4 * 3.14159265f / all * Y[k] * Y[k] * KEPT[k]);
  return o;
}

}  // namespace v1_1e1dbc4b
}  // namespace flex
#endif  // FLEX_HOST_H
