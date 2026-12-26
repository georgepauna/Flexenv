#include "ore.h"
#include "../maths.h"
#include "../rng.h"
#include "../surface/colour.h"
#include "field.h"

namespace env::rocks {
const List<Ore>& ORES() {
  static const List<Ore> all{
    {.id = "copper", .label = "Copper", .says = "A green vein, and green stains that run down the rock from it", .in = {{"granite", 1}, {"slate", 1}, {"redrock", 1}}, .color = "#1f8a68", .varies = "#2c8f86", .kind = "matte", .surface = {}, .vein = {}, .stain = "#4fa585"},
    {.id = "tin", .label = "Tin", .says = "Dark glittering seams in veins of white quartz", .in = {{"granite", 1}, {"slate", 1}}, .color = "#63564d", .varies = "#756355", .kind = "metal", .surface = "chitin", .vein = "#ece7dc", .stain = {}},
    {.id = "iron", .label = "Iron", .says = "Bands of rust red along the beds of the rock", .in = {{"sandstone", 1}, {"limestone", 1}}, .color = "#74301a", .varies = "#8a4322", .kind = "matte", .surface = {}, .vein = {}, .stain = "#a8562a"},
    {.id = "flint", .label = "Flint", .says = "Rows of black lumps", .in = {{"chalk", 1}}, .color = "#26282c", .varies = "#35322f", .kind = "matte", .surface = {}, .vein = {}, .stain = {}},
  };
  return all;
}
namespace {
/** One in how many of the forms that bear any does. */
constexpr int ONE_IN = 6;
double shareIn(const Ore& o, const Str& stone) {
  for (const auto& [s, v] : o.in) if (s == stone) return v;
  return 0;
}
}  // namespace
/** The forms that bear any, and those shaped like them. */
bool bears(std::string_view form) { return form == "boulder" || form == "crag" || form == "outcrop" || form == "tor"; }
int oreAt(uint32_t h, int px, int pz, int number, const Str& stone) {
  const int i = px * 4096 + number;
  if (roll2(h, i, pz) * ONE_IN >= 1) return 0;
  const List<Ore>& all = ORES();
  double sum = 0;
  for (const Ore& o : all) sum += shareIn(o, stone);
  double left = roll2(h + 1, i, pz) * sum;
  for (std::size_t k = 0; k < all.size(); k++) if (const double much = shareIn(all[k], stone); much > 0 && (left -= much) < 0) return static_cast<int>(k) + 1;
  return 0;
}
const Ore& oreOf(const Str& id) {
  if (const Ore* it = find(ORES(), [&](const Ore& o) { return o.id == id; })) return *it;
  Str all;
  for (const Ore& o : ORES()) all += (all.empty() ? "" : ", ") + o.id;
  throw Refused("no ore \"" + id + "\": there are " + all);
}

Lode lodeOf(const Str& id, const Str& form, int variant, const P3& size) {
  const double H = size[1], big = sqrt(size[0] * size[2]);
  Lode l{.ore = oreOf(id), .sheets = {}, .big = big, .seed = hash(variant, form + "/" + id)};
  const auto roll = [&](int i) { return roll2(l.seed, i, 0); };
  const double turn = roll(0) * TAU;
  // (turned from one another, so that from wherever one stands one of them is seen across the face)
  const auto steep = [&](int i, double by, double up, double half) {
    const double a = turn + i * by + (roll(i * 4 + 1) - 0.5) * 0.5, s = sqrt(1 - up * up);
    l.sheets.push_back({.n = {cos(a) * s, up, sin(a) * s}, .d = H * 0.5 * up + (roll(i * 4 + 2) - 0.5) * 0.36 * big * s, .half = half, .wave = big, .salt = i * 5.3});
  };
  // (it dips a little, and swells no more than the rock is high, or the whole of a level top would lie in it)
  const auto level = [&](double y, int i, double half) {
    const double a = turn + i, t = 0.11;
    l.sheets.push_back({.n = {cos(a) * t, sqrt(1 - t * t), sin(a) * t}, .d = H * y, .half = half, .wave = min(big, H), .salt = i * 5.3});
  };
  if (id == "copper") for (int i = 0; i < 2; i++) steep(i, 1.9, 0.5 + 0.24 * roll(i * 4 + 3), (0.011 * big + 0.012) * (i ? 0.7 : 1));
  else if (id == "tin") for (int i = 0; i < 2; i++) steep(i, 1.3, 0.12 + 0.4 * roll(i * 4 + 3), (0.024 * big + 0.024) * (i ? 0.7 : 1));
  else if (id == "iron") for (int i = 0; i < 3; i++) level(P3{0.2, 0.46, 0.74}[i] + (roll(i * 4 + 1) - 0.5) * 0.12, i, (0.032 * H + 0.012) * (0.6 + 0.8 * roll(i * 4 + 2)));
  else {
    const Doubles rows = H > 2.4 ? Doubles{0.18, 0.4, 0.62, 0.83} : Doubles{0.3, 0.68};
    for (int i = 0; i < static_cast<int>(rows.size()); i++) level(rows[i] + (roll(i * 4 + 1) - 0.5) * 0.08, i, 0);
  }
  return l;
}
namespace {
/** How far a place is from the middle of a sheet, which swells a little one way and the other. */
double off(const Lode& l, const Sheet& s, double x, double y, double z) {
  const double big = l.big, salt = s.salt, k = 1.7 / big, m = 6.3 / big;
  return s.n[0] * x + s.n[1] * y + s.n[2] * z - s.d + 0.075 * s.wave * lump(x * k + salt, y * k + 3.1, z * k + salt) + 0.02 * s.wave * lump(x * m + 1.7, y * m + salt, z * m + 5.9);
}
/** Half how thick it is there: it pinches and swells. */
double halfAt(const Lode& l, const Sheet& s, double x, double y, double z) {
  const double k = 5 / l.big;
  return s.half * clamp(0.8 + 1.15 * lump(x * k + s.salt, y * k, z * k + 7.7), 0.12, 1.8);
}
/** How much of a vein is ore: now nearly all of it, now a thread. */
double seamAt(const Lode& l, const Sheet& s, double x, double y, double z) {
  const double k = 10 / l.big;
  return clamp(0.3 + 1.1 * lump(x * k, y * k + s.salt, z * k + 1.3), 0.03, 0.8);
}
}  // namespace
double stainAt(const Lode& l, double x, double y, double z) {
  if (!l.ore.stain) return 0;
  const double far = l.ore.id == "copper" ? 0.26 : 0.13, k = 8 / l.big, patch = lump(x * k + 2.2, y * k * 0.16, z * k + 4.4), below = far * l.big, above = 0.04 * l.big;
  double much = 0;
  for (const Sheet& s : l.sheets) {
    const double f = off(l, s, x, y, z);
    much = max(much, smooth(f < 0 ? below : above, 0, abs(f)) * clamp(0.56 + 1.1 * patch, 0.1, 1));
  }
  return much;
}

namespace {
void lumps(const Lode& l, Doubles& at, List<uint32_t>& tri, Bytes& of, int round, bool few);
}  // namespace
namespace {
/** What a triangle is cut into: a piece with few corners, on one side of every line. */
struct Piece {
  std::array<uint32_t, 16> ring;
  int corners = 0;
  uint8_t side = 0;
  void add(uint32_t v) { ring[corners++] = v; }
};
struct Line {
  int way;
  const Doubles* by;
  uint8_t bit;
};
}  // namespace
Laced laced(const Lode& l, const Skin& s, int round, bool few) {
  Doubles at = s.at;
  List<uint32_t> tri = s.tri;
  Bytes of(tri.size() / 3);
  if (l.ore.id == "flint") lumps(l, at, tri, of, round, few);
  else for (std::size_t n = 0; n < l.sheets.size(); n++) {
    // at each corner how far it is from the sheet, and half how thick vein and ore are there. Between corners they are as the line
    // from one to the other has it: so the edges of a vein run straight through a triangle, and none through another
    const Sheet& v = l.sheets[n];
    const bool vein = l.ore.vein.has_value();
    Doubles f, wide, seam;
    for (std::size_t i = 0; i < at.size(); i += 3) {
      const double x = at[i], y = at[i + 1], z = at[i + 2], h = halfAt(l, v, x, y, z);
      f.push_back(off(l, v, x, y, z)), wide.push_back(h), seam.push_back(vein ? h * seamAt(l, v, x, y, z) : h);
    }
    List<Line> lines;
    if (vein) lines.push_back({1, &wide, 4}), lines.push_back({-1, &wide, 8});
    if (!vein || !few || !n) lines.push_back({1, &seam, 1}), lines.push_back({-1, &seam, 2});
    std::unordered_map<uint64_t, uint32_t> had;
    List<uint32_t> to;
    Bytes toOf;
    to.reserve(tri.size() * 3 / 2), toOf.reserve(of.size() * 3 / 2);
    const auto between = [&](uint32_t a, uint32_t b, double A, double B) {
      const auto [it, fresh] = had.try_emplace(a < b ? uint64_t{a} << 32 | b : uint64_t{b} << 32 | a, static_cast<uint32_t>(f.size()));
      if (fresh) {
        // (never so near a corner that a splinter would be left)
        const double t = clamp(A / (A - B), 0.04, 0.96);
        const auto add = [&](Doubles& x, std::size_t p, std::size_t q) { const double from = x[p], far = x[q]; x.push_back(from + (far - from) * t); };
        add(f, a, b), add(wide, a, b), add(seam, a, b);
        for (std::size_t k = 0; k < 3; k++) add(at, std::size_t{a} * 3 + k, std::size_t{b} * 3 + k);
      }
      return it->second;
    };
    List<Piece> pieces, next;
    for (std::size_t t = 0; t < of.size(); t++) {
      pieces.assign(1, Piece{.ring = {tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]}, .corners = 3});
      for (const Line& line : lines) {
        next.clear();
        for (const Piece& piece : pieces) {
          std::array<double, 16> w{};
          for (int i = 0; i < piece.corners; i++) w[i] = (*line.by)[piece.ring[i]] - line.way * f[piece.ring[i]];
          Piece into{.ring = {}, .corners = 0, .side = static_cast<uint8_t>(piece.side | line.bit)}, out{.ring = {}, .corners = 0, .side = piece.side};
          for (int i = 0; i < piece.corners; i++) {
            const int j = i + 1 < piece.corners ? i + 1 : 0;
            (w[i] > 0 ? into : out).add(piece.ring[i]);
            if ((w[i] > 0) != (w[j] > 0)) {
              const uint32_t m = between(piece.ring[i], piece.ring[j], w[i], w[j]);
              into.add(m), out.add(m);
            }
          }
          if (into.corners) next.push_back(into);
          if (out.corners) next.push_back(out);
        }
        std::swap(pieces, next);
      }
      for (const Piece& piece : pieces) {
        const uint8_t is = (piece.side & 3) == 3 ? ORE : (piece.side & 12) == 12 && of[t] == STONE ? VEIN : of[t];
        for (int i = 1; i + 1 < piece.corners; i++) to.push_back(piece.ring[0]), to.push_back(piece.ring[i]), to.push_back(piece.ring[i + 1]), toOf.push_back(is);
      }
    }
    tri = std::move(to), of = std::move(toOf);
  }
  return {.skin = {.at = std::move(at), .tri = std::move(tri), .near = s.near}, .of = std::move(of)};
}

namespace {
struct Ball { List<P3> at; Ints tri; };
const Ball& ballOf(int round) {
  static const Ball ball = [] {
    constexpr double G = 1.618033988749895;
    Ball b{.at = {{-1, G, 0}, {1, G, 0}, {-1, -G, 0}, {1, -G, 0}, {0, -1, G}, {0, 1, G}, {0, -1, -G}, {0, 1, -G}, {G, 0, -1}, {G, 0, 1}, {-G, 0, -1}, {-G, 0, 1}}, .tri = {0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1}};
    for (P3& p : b.at) for (double& v : p) v = v / 1.9021130325903071;
    return b;
  }();
  static const Ball gem{.at = {{1, 0, 0}, {0, 1, 0}, {0, 0, 1}, {-1, 0, 0}, {0, -1, 0}, {0, 0, -1}}, .tri = {0, 1, 2, 1, 3, 2, 3, 4, 2, 4, 0, 2, 1, 0, 5, 3, 1, 5, 4, 3, 5, 0, 4, 5}};
  return round ? ball : gem;
}
/** Lumps in rows round the rock, where its beds come out of it: put on what skin it has, so that they sit on it at every level. */
void lumps(const Lode& l, Doubles& at, List<uint32_t>& tri, Bytes& of, int round, bool few) {
  const std::size_t had = tri.size();
  const Ball& ball = ballOf(round);
  const double big = l.big, r0 = 0.045 + 0.013 * big;
  const uint32_t seed = l.seed;
  const int many = static_cast<int>(clamp(env::round((3.4 * big) / (0.3 + 0.045 * big)), 8, 26));
  for (int row = 0; row < static_cast<int>(l.sheets.size()); row++) {
    // where the skin goes through the bed: a piece of a line for each triangle
    Doubles cut;
    for (std::size_t t = 0; t < had; t += 3) {
      P3 f{};
      for (int k = 0; k < 3; k++) f[k] = off(l, l.sheets[row], at[tri[t + k] * 3], at[tri[t + k] * 3 + 1], at[tri[t + k] * 3 + 2]);
      if ((f[0] > 0) == (f[1] > 0) && (f[1] > 0) == (f[2] > 0)) continue;
      for (int k = 0; k < 3; k++) {
        const int e = (k + 1) % 3;
        const uint32_t a = tri[t + k] * 3, b = tri[t + e] * 3;
        const double u = f[k] / (f[k] - f[e]);
        if ((f[k] > 0) != (f[e] > 0)) for (int c = 0; c < 3; c++) cut.push_back(at[a + c] + (at[b + c] - at[a + c]) * u);
      }
    }
    for (int i = 0; i < many; i++) {
      const int own = row * 64 + i;
      const auto roll = [&](int k) { return roll2(seed + 1 + static_cast<uint32_t>(k), own, 0); };
      if (roll(0) < 0.16 || (few && i % 2 == 1)) continue;
      // the farthest out that a line from its middle meets it
      const double a = (TAU * (i + 0.7 * roll(1))) / many, c = cos(a), d = sin(a);
      double far = 0, y = 0;
      for (std::size_t q = 0; q < cut.size(); q += 6) {
        const double x0 = cut[q], z0 = cut[q + 2], dx = cut[q + 3] - x0, dz = cut[q + 5] - z0, D = dx * d - dz * c;
        if (abs(D) < 1e-9) continue;
        const double u = (z0 * c - x0 * d) / D, out = (x0 + dx * u) * c + (z0 + dz * u) * d;
        if (u >= 0 && u <= 1 && out > far) far = out, y = cut[q + 1] + (cut[q + 4] - cut[q + 1]) * u;
      }
      if (far == 0 || y < r0) continue;
      const double r = r0 * (0.65 + 0.7 * roll(2)), long_ = r * (1.05 + 0.75 * roll(3)), X = (far - 0.15 * r) * c, Z = (far - 0.15 * r) * d;
      const auto first = static_cast<uint32_t>(at.size() / 3);
      for (int k = 0; k < static_cast<int>(ball.at.size()); k++) {
        const P3& p = ball.at[k];
        const double b = 0.82 + 0.36 * roll2(seed + 7, own, k), e = p[0] * long_ * b, h = p[1] * r * 0.72 * b, o = p[2] * r * 0.85 * b;
        at.push_back(X + o * c + e * d), at.push_back(y + h), at.push_back(Z + o * d - e * c);
      }
      for (std::size_t t = 0; t < ball.tri.size(); t++) tri.push_back(first + static_cast<uint32_t>(ball.tri[t]));
      of.insert(of.end(), ball.tri.size() / 3, ORE);
    }
  }
}
}  // namespace

Parted parted(const Buffers& b, const Bytes& of, const Lode& l, const Paint& on, bool facet) {
  static constexpr const char* NAMES[3] = {"stone", "ore", "vein"};
  const Ore& ore = l.ore;
  const surface::Rgb own = surface::rgb(on.color), as = ore.stain ? surface::rgb(*ore.stain) : own;
  const auto lit = [](double v) { return surface::LIGHT()[static_cast<std::size_t>(v)]; };
  const auto hex = [](const P3& c) { char s[8]; std::snprintf(s, sizeof s, "#%02x%02x%02x", static_cast<unsigned>(c[0]), static_cast<unsigned>(c[1]), static_cast<unsigned>(c[2])); return Str(s); };
  P3 top{}, plain{}, turned{};
  for (int k = 0; k < 3; k++) top[k] = max(own[k], as[k]), plain[k] = lit(own[k]) / lit(top[k]), turned[k] = lit(as[k]) / lit(top[k]) - plain[k];
  Paint stone = on;
  if (ore.stain) {
    stone.color = hex(top);
    if (on.varies) {
      surface::Rgb c = surface::rgb(*on.varies);
      for (int k = 0; k < 3; k++) c[k] = clamp(env::round(surface::shown(lit(c[k]) / plain[k])), 0, 255);
      stone.varies = hex(c);
    }
  }
  const Floats& P = b.position;
  const List<uint32_t>& index = *b.index;
  Parted out;
  for (uint8_t kind = 0; kind < 3; kind++) {
    List<uint32_t> from, idx;
    List<int> to(P.size() / 3, -1);
    Doubles much;
    for (std::size_t t = 0; t < of.size(); t++) if (of[t] == kind) {
      const std::size_t p = index[t * 3], q = index[t * 3 + 1], r = index[t * 3 + 2];
      const double flat = facet && !kind ? stainAt(l, (P[p * 3] + P[q * 3] + P[r * 3]) / 3, (P[p * 3 + 1] + P[q * 3 + 1] + P[r * 3 + 1]) / 3, (P[p * 3 + 2] + P[q * 3 + 2] + P[r * 3 + 2]) / 3) : 0;
      for (const std::size_t v : {p, q, r}) {
        if (to[v] < 0) to[v] = static_cast<int>(from.size()), from.push_back(static_cast<uint32_t>(v)), much.push_back(kind ? 0 : facet ? flat : stainAt(l, P[v * 3], P[v * 3 + 1], P[v * 3 + 2]));
        idx.push_back(static_cast<uint32_t>(to[v]));
      }
    }
    if (idx.empty()) continue;
    const auto take = [&](const Floats& f, int per) {
      Floats o(from.size() * per);
      for (std::size_t i = 0; i < from.size(); i++) for (int k = 0; k < per; k++) o[i * per + k] = f[std::size_t{from[i]} * per + k];
      return o;
    };
    Buffers part{.position = take(P, 3), .normal = take(b.normal, 3), .color = take(b.color, 3), .uv = take(b.uv, 2), .index = std::move(idx)};
    if (!kind) for (std::size_t i = 0; i < from.size(); i++) for (int k = 0; k < 3; k++) part.color[i * 3 + k] = part.color[i * 3 + k] * (plain[k] + turned[k] * 0.9 * much[i]);
    out.parts[NAMES[kind]] = std::move(part);
    Paint paint = stone;
    if (kind == VEIN) paint = {.color = *ore.vein, .varies = {}, .turns = {}, .kind = "matte", .surface = on.surface, .picture = {}, .both = {}};
    else if (kind == ORE) paint = {.color = ore.color, .varies = ore.varies, .turns = {}, .kind = ore.kind, .surface = ore.surface ? ore.surface : on.surface, .picture = {}, .both = {}};
    out.paints[NAMES[kind]] = std::move(paint);
  }
  return out;
}

}  // namespace env::rocks
