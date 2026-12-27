#include "flexenv_marks.h"
#include <cmath>

namespace flexenv {
using namespace flex;
using namespace kit;

namespace {
/** As in marks.ts: a cell of the net, metres; heaps that cells are thrown on; points across the picture of numbers, and how many rows it has; how steep a mask may be told to be. */
constexpr float CELL = 0.5f, STEEP = 16, ABOUT = 16;
constexpr uint32_t HEAPS = 1024, ACROSS = 128, ROWS = 96;
/** Points along a mask; how much of it a print is long, the rest being for what is heaped up round it; and masks there may be, some of them for patches. */
constexpr int SIDE = 128;
constexpr float FILLS = 0.72f, SPREADS = 0.8f;
constexpr size_t MASKS = 32, PATCHES = 16, PRINTS = 256, TO_A_HEAP = 10;

struct P { float x, y; };
/** A piece of a foot: from one round to another, each with its radius, and how deep it goes. The print is 1 long, `y` points to its toes and `x` to its right; a left one is drawn, and the right one is that in a mirror. */
struct Part { P a; float ra; P b; float rb, deep; };
const std::vector<Part>& partsOf(const std::string& name) {
  static const std::vector<Part> boot{{{0.01f, 0.16f}, 0.17f, {0.035f, 0.36f}, 0.125f, 0.92f}, {{-0.02f, 0.0f}, 0.115f, {0.0f, 0.15f}, 0.15f, 0.72f}, {{0.0f, -0.37f}, 0.12f, {0.0f, -0.25f}, 0.125f, 1.0f}};
  static const std::vector<Part> foot{{{-0.02f, -0.385f}, 0.112f, {-0.03f, -0.25f}, 0.1f, 1.0f}, {{-0.055f, -0.25f}, 0.075f, {-0.07f, 0.1f}, 0.085f, 0.72f}, {{-0.075f, 0.17f}, 0.09f, {0.07f, 0.2f}, 0.1f, 0.95f},
    {{0.095f, 0.355f}, 0.055f, {0.1f, 0.41f}, 0.058f, 0.9f}, {{0.005f, 0.395f}, 0.034f, {0.006f, 0.42f}, 0.034f, 0.8f}, {{-0.056f, 0.375f}, 0.03f, {-0.057f, 0.395f}, 0.03f, 0.78f}, {{-0.107f, 0.34f}, 0.029f, {-0.109f, 0.358f}, 0.028f, 0.75f}, {{-0.15f, 0.295f}, 0.027f, {-0.152f, 0.31f}, 0.026f, 0.72f}};
  // (the paw of a large beast, broad, with four toes and the marks of claws before them)
  static const std::vector<Part> paw{{{-0.14f, -0.27f}, 0.165f, {0.14f, -0.27f}, 0.165f, 1.0f}, {{-0.05f, -0.12f}, 0.165f, {0.05f, -0.12f}, 0.165f, 0.95f},
    {{-0.125f, 0.2f}, 0.1f, {-0.135f, 0.285f}, 0.085f, 1.0f}, {{0.125f, 0.2f}, 0.1f, {0.135f, 0.285f}, 0.085f, 1.0f}, {{-0.345f, 0.035f}, 0.092f, {-0.385f, 0.12f}, 0.078f, 0.95f}, {{0.345f, 0.035f}, 0.092f, {0.385f, 0.12f}, 0.078f, 0.95f},
    {{-0.148f, 0.42f}, 0.024f, {-0.155f, 0.485f}, 0.008f, 0.8f}, {{0.148f, 0.42f}, 0.024f, {0.155f, 0.485f}, 0.008f, 0.8f}, {{-0.435f, 0.25f}, 0.024f, {-0.46f, 0.31f}, 0.008f, 0.8f}, {{0.435f, 0.25f}, 0.024f, {0.46f, 0.31f}, 0.008f, 0.8f}};
  static const std::vector<Part> none;
  return name == "boot" ? boot : name == "foot" ? foot : name == "paw" ? paw : none;
}
float rise(float a, float b, float x) { const float t = std::clamp((x - a) / (b - a), 0.0f, 1.0f); return t * t * (3 - 2 * t); }
float dice(int x, int y) { uint32_t h = (uint32_t)x * 73856093u ^ (uint32_t)y * 19349663u; h = (h ^ h >> 13) * 0x5bd1e995u; return (float)((h ^ h >> 15) & 0xffff) / 65535.0f; }
/** Uneven numbers from -1 to 1 that go into one another, one to a way of 1. */
float uneven(float x, float y) {
  const float i = std::floor(x), j = std::floor(y), u = rise(0, 1, x - i), v = rise(0, 1, y - j);
  const int a = (int)i, b = (int)j;
  return 2 * ((dice(a, b) * (1 - u) + dice(a + 1, b) * u) * (1 - v) + (dice(a, b + 1) * (1 - u) + dice(a + 1, b + 1) * u) * v) - 1;
}
/** What is heaped up so far outside of a mark, as a share of how wide that heap is. */
float heaped(float out, bool flat) { return out <= 0 || out >= 1 ? 0 : -0.16f * (flat ? std::min(out / 0.35f, (1 - out) / 0.65f) : rise(0, 0.35f, out) * rise(1, 0.35f, out)); }

/** How deep a print is at a place in it, 0 to 1; less than 0 where it is heaped up. */
float printed(const std::vector<Part>& parts, bool boot, P p, bool flat) {
  float deep = 0, in = -1e9f;
  if (!flat) p.x += 0.007f * uneven(p.x * 13, p.y * 13) + 0.004f * uneven(p.x * 31, p.y * 31), p.y += 0.007f * uneven(p.y * 13 + 7, p.x * 13);
  for (size_t i = 0; i < parts.size(); i++) {
    const Part& o = parts[i];
    float d;
    if (flat) {
      // (few straight sides round it, and walls that are flat)
      const int sides = o.ra > 0.06f ? 7 : o.ra > 0.02f ? 5 : 3;
      d = 1e9f;
      for (int k = 0; k < sides; k++) { const float a = ((float)k + 0.37f * (float)i) / (float)sides * 6.2831853f, x = std::sin(a), y = std::cos(a); d = std::min(d, std::max(o.a.x * x + o.a.y * y + o.ra, o.b.x * x + o.b.y * y + o.rb) * 0.97f - p.x * x - p.y * y); }
      deep = std::max(deep, o.deep * std::clamp(d / std::min(0.07f, o.ra * 0.7f), 0.0f, 1.0f));
    } else {
      const float x = o.b.x - o.a.x, y = o.b.y - o.a.y, t = std::clamp(((p.x - o.a.x) * x + (p.y - o.a.y) * y) / std::max(x * x + y * y, 1e-9f), 0.0f, 1.0f);
      d = o.ra + (o.rb - o.ra) * t - std::hypot(p.x - o.a.x - x * t, p.y - o.a.y - y * t);
      deep = std::max(deep, o.deep * rise(0, std::min(0.055f, o.ra * 0.8f), d));
    }
    in = std::max(in, d);
  }
  if (deep <= 0) return heaped(-in / 0.15f, flat);
  if (flat) return deep;
  // (a sole has bars across it)
  if (boot) deep *= 1 - 0.2f * rise(0.35f, 0.75f, 0.5f + 0.5f * std::cos(p.y * 74 + 3 * std::fabs(p.x) * 6)) * rise(0.02f, 0.06f, in);
  return deep * (1 - 0.07f * (1 + uneven(p.x * 17, p.y * 17)));
}
/** How far within an outline a place is, metres; less than 0 outside. */
float within(const std::vector<Vec2>& o, double x, double z) {
  bool in = false;
  double near_ = 1e18;
  for (size_t i = 0, j = o.size() - 1; i < o.size(); j = i++) {
    const double ax = o[j][0], az = o[j][1], bx = o[i][0] - ax, bz = o[i][1] - az, t = std::clamp(((x - ax) * bx + (z - az) * bz) / std::max(bx * bx + bz * bz, 1e-12), 0.0, 1.0), dx = x - ax - bx * t, dz = z - az - bz * t;
    near_ = std::min(near_, dx * dx + dz * dz);
    if ((o[i][1] > z) != (az > z) && x < ax + (z - az) / bz * bx) in = !in;
  }
  return (float)(in ? std::sqrt(near_) : -std::sqrt(near_));
}
struct Around { double x, z, side; };
Around around(const Patch& p) {
  double x0 = 1e18, z0 = 1e18, x1 = -1e18, z1 = -1e18;
  for (const Vec2& o : p.outline) x0 = std::min(x0, o[0]), x1 = std::max(x1, o[0]), z0 = std::min(z0, o[1]), z1 = std::max(z1, o[1]);
  return {(x0 + x1) / 2, (z0 + z1) / 2, std::max({x1 - x0, z1 - z0, 0.2}) / SPREADS};
}
/** Where one lay it is pressed flat, and yet not as a floor is. */
float lain(const Patch& p, double x, double z) {
  const float d = within(p.outline, x, z) + 0.04f * uneven((float)std::fmod(x, 512) * 4, (float)std::fmod(z, 512) * 4);
  return d <= 0 ? heaped(-d / 0.22f, false) : rise(0, 0.16f, d) * (0.84f + 0.12f * uneven((float)std::fmod(x, 512) * 2.3f, (float)std::fmod(z, 512) * 2.3f) + 0.04f * uneven((float)std::fmod(x, 512) * 11, (float)std::fmod(z, 512) * 11));
}
/** The same mask of flat triangles: what it is at the points of a coarse net, and flat between them. */
std::vector<float> cut(const std::vector<float>& h, int squares) {
  std::vector<float> o(h.size());
  const auto at = [&](int i, int j) { const auto k = [&](int v) { return std::min(SIDE - 1, v * SIDE / squares); }; return h[(size_t)(k(j) * SIDE + k(i))]; };
  for (int y = 0; y < SIDE; y++) for (int x = 0; x < SIDE; x++) {
    const float u = (float)(x * squares) / SIDE, v = (float)(y * squares) / SIDE;
    const int i = (int)u, j = (int)v;
    const float s = u - (float)i, t = v - (float)j, a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
    o[(size_t)(y * SIDE + x)] = dice(i, j) < 0.5f ? (s > t ? a + (b - a) * s + (d - b) * t : a + (d - c) * s + (c - a) * t) : (s + t < 1 ? a + (b - a) * s + (c - a) * t : d + (c - d) * (1 - s) + (b - d) * (1 - t));
  }
  return o;
}
/** A mask as the card has it, every smaller one behind it: how deep, and how it slopes across and along. */
std::vector<uint8_t> packed(const std::vector<float>& h) {
  std::vector<float> v((size_t)SIDE * SIDE * 3);
  const auto at = [&](int x, int y) { return h[(size_t)(std::clamp(y, 0, SIDE - 1) * SIDE + std::clamp(x, 0, SIDE - 1))]; };
  for (int y = 0; y < SIDE; y++) for (int x = 0; x < SIDE; x++) { float* o = &v[(size_t)(y * SIDE + x) * 3]; o[0] = at(x, y), o[1] = (at(x + 1, y) - at(x - 1, y)) * SIDE / 2, o[2] = (at(x, y + 1) - at(x, y - 1)) * SIDE / 2; }
  std::vector<uint8_t> out;
  const auto byte = [](float f) { return (uint8_t)std::clamp(f * 255 + 0.5f, 0.0f, 255.0f); };
  for (int n = SIDE;; n /= 2) {
    for (int i = 0; i < n * n; i++) { const float* o = &v[(size_t)i * 3]; out.push_back(byte((o[0] + 0.25f) / 1.25f)), out.push_back(byte(128 / 255.0f + o[1] / STEEP * 127 / 255)), out.push_back(byte(128 / 255.0f + o[2] / STEEP * 127 / 255)), out.push_back(255); }
    if (n == 1) break;
    for (int y = 0; y < n / 2; y++) for (int x = 0; x < n / 2; x++) for (int c = 0; c < 3; c++) v[(size_t)(y * (n / 2) + x) * 3 + (size_t)c] = (v[(size_t)(2 * y * n + 2 * x) * 3 + (size_t)c] + v[(size_t)(2 * y * n + 2 * x + 1) * 3 + (size_t)c] + v[(size_t)((2 * y + 1) * n + 2 * x) * 3 + (size_t)c] + v[(size_t)((2 * y + 1) * n + 2 * x + 1) * 3 + (size_t)c]) / 4;
  }
  return out;
}
uint32_t heapOf(int x, int z) { uint32_t h = (uint32_t)x * 73856093u ^ (uint32_t)z * 19349663u; h ^= h >> 13; return h & (HEAPS - 1); }
}  // namespace

Marks::Marks(Gpu& g, bool flat) : gpu(g), flat_(flat), told_((size_t)ACROSS * ROWS * 4) {
  points = gpu.sampler(VK_FILTER_NEAREST, VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE), smooth = gpu.sampler(VK_FILTER_LINEAR, VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE);
  list_ = picture(gpu, VK_FORMAT_R32G32B32A32_SFLOAT, ACROSS, ROWS), masks_ = picture(gpu, VK_FORMAT_R8G8B8A8_UNORM, SIDE, SIDE, levelsOf(SIDE), 4, VK_IMAGE_USAGE_TRANSFER_SRC_BIT);
}
Marks::~Marks() {
  gpu.dropLater(list_), gpu.dropLater(masks_);
  gpu.later([g = &gpu, a = points, b = smooth] { g->vk.DestroySampler(g->host.device, a, nullptr), g->vk.DestroySampler(g->host.device, b, nullptr); });
}
int Marks::layerOf(const std::string& name) {
  for (size_t i = 0; i < kinds_.size(); i++) if (kinds_[i].name == name && !name.empty()) return (int)i;
  if (partsOf(name).empty()) return -1;
  if (kinds_.size() == MASKS) throw Refused("there are more kinds of print than there is room for");
  Mask m;
  return m.name = name, kinds_.push_back(std::move(m)), (int)kinds_.size() - 1;
}
void Marks::shape(const std::string& name, uint32_t wide, uint32_t high, const uint8_t* mask) {
  if (name.empty() || !wide || !high || !mask) throw Refused("a kind of print has a name, and a mask with something in it");
  int at = -1;
  for (size_t i = 0; i < kinds_.size(); i++) if (kinds_[i].name == name) at = (int)i;
  if (at < 0) {
    if (kinds_.size() == MASKS) throw Refused("there are more kinds of print than there is room for");
    at = (int)kinds_.size(), kinds_.emplace_back().name = name;
  }
  Mask& m = kinds_[(size_t)at];
  m.wide = wide, m.high = high, m.own.assign(mask, mask + (size_t)wide * high), m.sent = false;
}
void Marks::prints(const std::vector<Print>& all) {
  if (all == prints_) return;
  // (all are looked at before one is taken: a list that is refused leaves what was there)
  for (const Print& p : all) if (layerOf(p.shape) < 0) throw Refused("no print is a \"" + p.shape + "\": there are boot, foot, paw and what `shape` was told");
  prints_ = all, changed_ = true;
}
void Marks::patches(const std::vector<Patch>& all) {
  if (all == patches_) return;
  for (const Patch& p : all) if (p.outline.size() < 3) throw Refused("a patch has an outline of three points or more");
  patches_ = all, changed_ = true;
}
bool Marks::in(float x0, float z0, float x1, float z1) const {
  // (asked of every piece of ground in every frame, and nearly all of them have none)
  bool some = std::max(x1 - x0, z1 - z0) > 100;
  for (int z = (int)std::floor(z0 / ABOUT); z <= (int)std::floor(z1 / ABOUT) && !some; z++) for (int x = (int)std::floor(x0 / ABOUT); x <= (int)std::floor(x1 / ABOUT) && !some; x++) some = about_[heapOf(x, z)];
  if (!some) return false;
  for (const Lies& l : lies_) if (const float r = l.side * 0.7072f; l.x + r > x0 && l.x - r < x1 && l.z + r > z0 && l.z - r < z1) return true;
  return false;
}
/** Lays all that is listed by the cells it touches. */
void Marks::lay() {
  lies_.clear();
  // (a patch keeps its layer as long as it is listed: one that is gone leaves it to the next)
  for (Mask& m : kinds_) m.used = !m.name.empty();
  std::vector<int> layers;
  for (size_t i = patches_.size() > PATCHES ? patches_.size() - PATCHES : 0; i < patches_.size(); i++) {
    int at = -1;
    for (size_t k = 0; k < kinds_.size() && at < 0; k++) if (!kinds_[k].used && kinds_[k].patch == patches_[i]) at = (int)k, kinds_[k].used = true;
    layers.push_back(at);
  }
  for (size_t i = 0, first = patches_.size() - layers.size(); i < layers.size(); i++) {
    const Patch& p = patches_[first + i];
    int& at = layers[i];
    for (size_t k = 0; k < kinds_.size() && at < 0; k++) if (!kinds_[k].used) at = (int)k;
    if (at < 0) { if (kinds_.size() == MASKS) continue; at = (int)kinds_.size(), kinds_.emplace_back(); }
    if (Mask& m = kinds_[(size_t)at]; !m.used) m.used = true, m.patch = p, m.sent = false;
    const Around a = around(p);
    lies_.push_back({(float)a.x, (float)a.z, 0, -1, (float)a.side, (float)at, p.deep > 0 ? p.deep : 0.3f, 1});
  }
  for (size_t i = prints_.size() > PRINTS ? prints_.size() - PRINTS : 0; i < prints_.size(); i++) {
    const Print& p = prints_[i];
    const double n = std::hypot(p.to[0], p.to[1]);
    const bool own = !kinds_[(size_t)layerOf(p.shape)].own.empty();
    lies_.push_back({(float)p.x, (float)p.z, n > 0 ? (float)(p.to[0] / n) : 0, n > 0 ? (float)(p.to[1] / n) : -1, std::max(p.size, 0.02f) / (own ? 1 : FILLS), (float)layerOf(p.shape), p.deep > 0 ? p.deep : p.size * 0.24f, p.left ? 1.0f : -1.0f});
  }
  about_.fill(false);
  for (const Lies& l : lies_) {
    const float r = l.side * 0.7072f;
    for (int z = (int)std::floor((l.z - r) / ABOUT); z <= (int)std::floor((l.z + r) / ABOUT); z++) for (int x = (int)std::floor((l.x - r) / ABOUT); x <= (int)std::floor((l.x + r) / ABOUT); x++) about_[heapOf(x, z)] = true;
  }
  std::vector<std::vector<uint16_t>> heaps(HEAPS);
  for (size_t i = 0; i < lies_.size(); i++) {
    const Lies& l = lies_[i];
    const float r = l.side / 2 * (std::fabs(l.toX) + std::fabs(l.toZ));
    for (int z = (int)std::floor((l.z - r) / CELL); z <= (int)std::floor((l.z + r) / CELL); z++) for (int x = (int)std::floor((l.x - r) / CELL); x <= (int)std::floor((l.x + r) / CELL); x++) {
      std::vector<uint16_t>& h = heaps[heapOf(x, z)];
      if (!h.empty() && h.back() == i) continue;
      // (where so many lie over one another the first are trodden out)
      if (h.size() == TO_A_HEAP) h.erase(h.begin());
      h.push_back((uint16_t)i);
    }
  }
  std::fill(told_.begin(), told_.end(), 0.0f);
  uint32_t at = HEAPS;
  for (uint32_t h = 0; h < HEAPS; h++) {
    const uint32_t many = std::min((uint32_t)heaps[h].size(), (ACROSS * ROWS - at) / 2);
    told_[h * 4] = (float)at, told_[h * 4 + 1] = (float)many;
    for (uint32_t k = 0; k < many; k++, at += 2) {
      const Lies& l = lies_[heaps[h][heaps[h].size() - many + k]];
      const float is[8] = {l.x, l.z, l.toX / l.side, l.toZ / l.side, l.layer, l.deep, l.mirror, l.side};
      std::memcpy(&told_[at * 4], is, sizeof is);
    }
  }
}
void Marks::prepare(VkCommandBuffer cmd) {
  if (!begun_) gpu.turn(cmd, masks_.image, NEW, READ, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, 0, LOOKS, VK_ACCESS_SHADER_READ_BIT);
  if (changed_) lay(), send(gpu, cmd, list_, told_.data(), told_.size() * 4, 16, begun_ ? READ : NEW);
  begun_ = true, changed_ = false;
  if (kinds_.size() > masks_.layers) deepen(gpu, cmd, masks_, std::min((uint32_t)MASKS, std::max((uint32_t)kinds_.size(), masks_.layers * 2)));
  for (size_t i = 0; i < kinds_.size(); i++) if (Mask& m = kinds_[i]; m.used && !m.sent) {
    std::vector<float> h((size_t)SIDE * SIDE);
    const std::vector<Part>& parts = partsOf(m.name);
    const Around a = m.name.empty() ? around(m.patch) : Around{};
    for (int y = 0; y < SIDE; y++) for (int x = 0; x < SIDE; x++) {
      const float u = ((float)x + 0.5f) / SIDE - 0.5f, v = ((float)y + 0.5f) / SIDE - 0.5f;
      float& o = h[(size_t)(y * SIDE + x)];
      if (!m.own.empty()) {
        // (its first row is where it points to)
        const float s = std::clamp((u + 0.5f) * (float)m.wide - 0.5f, 0.0f, (float)m.wide - 1), t = std::clamp((0.5f - v) * (float)m.high - 0.5f, 0.0f, (float)m.high - 1);
        const uint32_t i0 = (uint32_t)s, j0 = (uint32_t)t, i1 = std::min(i0 + 1, m.wide - 1), j1 = std::min(j0 + 1, m.high - 1);
        const auto told = [&](uint32_t i_, uint32_t j_) { return (float)m.own[j_ * m.wide + i_] / 255; };
        const float p = s - (float)i0, q = t - (float)j0;
        o = (told(i0, j0) * (1 - p) + told(i1, j0) * p) * (1 - q) + (told(i0, j1) * (1 - p) + told(i1, j1) * p) * q;
      } else o = m.name.empty() ? lain(m.patch, a.x + u * a.side, a.z - v * a.side) : printed(parts, m.name == "boot", {u / FILLS, v / FILLS}, flat_);
    }
    if (flat_ && (m.name.empty() || !m.own.empty())) h = cut(h, m.name.empty() ? std::clamp((int)(a.side / 0.22), 8, 32) : 20);
    const std::vector<uint8_t> p = packed(h);
    send(gpu, cmd, masks_, p.data(), p.size(), 4, READ, (uint32_t)i), m.sent = true;
  }
}

}  // namespace flexenv
