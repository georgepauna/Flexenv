#include "rock.h"
#include "wear.h"

namespace env::land {
namespace {

/** How stone of a kind breaks: its cracks, the coarsest first; how deep it is cut into ribs, and how rough it is, beside granite. */
struct Break {
  /** A set of parallel cracks: how many metres of height from one to the next, how far they lean (0 level, 1 at 45 degrees), and how much of a step each makes, 0 to 1. */
  struct Cracks { double thick, lean, step; };
  List<Cracks> cracks;
  double rib, rough;
};
const Named<Break>& BREAKS() {
  static const Break LEVEL{{{11, 0.05, 1}, {3.7, 0.05, 0.7}}, 0.75, 0.7}, BLOCKS{{{17, 0.75, 0.62}, {7, -0.35, 0.5}}, 1, 1};
  static const Named<Break> all{
    {"granite", BLOCKS}, {"limestone", LEVEL},
    {"sandstone", {{{13, 0.04, 1}, {4.6, 0.04, 0.55}}, 0.55, 0.5}}, {"redrock", {{{15, 0.03, 1}, {5.2, 0.03, 0.6}}, 0.55, 0.45}},
    {"slate", {{{8, 1.15, 0.8}, {3.4, 1.15, 0.6}}, 0.9, 0.9}}, {"chalk", {{{9, 0.03, 0.25}}, 0.5, 0.35}},
    {"basalt", {{{14, 0.06, 0.95}, {5, 0.06, 0.4}}, 1.05, 0.8}}, {"lava", {{{6, 0.1, 0.5}}, 0.7, 1.5}},
  };
  return all;
}

}  // namespace

double clayOf(const Model& model) {
  double s = 0;
  for (const Form& f : model.forms) if (const auto* beds = f.as<form::Beds>()) s = smooth(0.65, 0.3, beds->hard);
  return s;
}
Rockwork rockworkOf(double seed, std::string_view stone, double coarse, double fine, double clay, double great) {
  const Break* known = BREAKS().find(stone);
  const Break& of = known ? *known : BREAKS().at("granite");
  const double rib = lerp(of.rib, 1.5, clay), rough = of.rough * (1 - 0.6 * clay);
  const uint32_t s = hash(seed, great > 1 ? "rockwork/great" : "rockwork");
  const double turn = roll2(s, 1, 1) * TAU;
  Rockwork out{.bend = noise2(s + 5)};
  constexpr double HIGH[3] = {0.17, 0.1, 0.075};
  double l = max(13, coarse * 4);
  for (int k = 0; k < 3 && l > fine * 4.5; l /= 2.3, k++) out.ribs.push_back({l, rib * l * HIGH[k], s + 101u * static_cast<uint32_t>(k)});
  l = max(8, coarse * 2.2);
  for (int k = 0; k < 2 && l > fine * 3; l /= 2.7, k++) out.lumps.push_back({l, rough * l * 0.075, noise2(s + 7001u + static_cast<uint32_t>(k))});
  for (const auto& [thick, lean, step] : of.cracks) if (thick * great > fine * 3) {
    const int k = static_cast<int>(out.cracks.size());
    const double way = turn + k * 1.9 * abs(lean);
    out.cracks.push_back({.thick = thick * great, .ax = lean * cos(way), .az = lean * sin(way), .step = step * (1 - 0.85 * clay), .seed = s + 31u * static_cast<uint32_t>(k)});
  }
  return out;
}

namespace {
/** Of a step of a crack: how much of it is tread, and how steep the tread is beside the face. */
constexpr double TREAD = 0.62, FLAT = 0.16, KNEE = TREAD * FLAT, RISE = (1 - KNEE) / (1 - TREAD);
constexpr double WHOLE = 1 / 4294967296.0;
struct Turned { double c, s; };
/** A wave across a way at a place, its phase thrown anew at every corner of a lattice and made one again: ribs that part, join and end, as those of a mountain side do. The cosine and the sine of where on it the place is. */
Turned wave(uint32_t seed, double x, double z, double dx, double dz) {
  const double i = floor(x), j = floor(z), u = x - i, v = z - j, p = u * u * (3 - 2 * u), q = v * v * (3 - 2 * v), a = u * dx + v * dz;
  const int ci = static_cast<int>(i), cj = static_cast<int>(j);
  double c = 0, s = 0;
  for (int k = 0; k < 4; k++) {
    const int m = k & 1, n = k >> 1;
    const double w = (m ? p : 1 - p) * (n ? q : 1 - q), t = a - m * dx - n * dz + hash2(seed, ci + m, cj + n) * WHOLE, f = t - floor(t) - 0.5;
    // (a sine and a cosine of a whole turn, near enough for a rib: two parabolas each)
    const double g = f < 0 ? f + 0.25 : 0.25 - f, h = f < 0 ? -1 : 1, e = 0.25 - (f < 0 ? -f : f);
    c -= w * 16 * g * (g < 0 ? 0.5 + g : 0.5 - g);
    s -= w * h * (1 - 16 * e * e);
  }
  const double l = sqrt(c * c + s * s), r = 1 / (0.12 + 0.88 * l);
  return {c * r, s * r};
}
}  // namespace

double rockAt(const Rockwork& r, double y, double x, double z, double gx, double gz, double share) {
  const double slope = sqrt(gx * gx + gz * gz), steep = slope <= 0.2 ? 0 : slope >= 0.75 ? 1 : smooth(0.2, 0.75, slope);
  double up = 0;
  for (const auto& l : r.lumps) {
    const double n = l.of(x / l.long_, z / l.long_);
    up += (0.5 - 1.7 * (n < 0 ? -n : n)) * l.high;
  }
  if (steep > 0) {
    // (bold in one place and all but gone in the next, nearer to one another here than there)
    const double bold = r.bend(x / 83 + 9.1, z / 83), some = clamp(0.62 + 1.25 * bold, 0.08, 1.5), wx = x + 27 * bold, wz = z - 27 * bold;
    double ax = gx, az = gz;
    for (std::size_t k = 0; k < r.ribs.size(); k++) {
      const auto& b = r.ribs[k];
      const double l = either(sqrt(ax * ax + az * az), 1), dx = -az / l, dz = ax / l;
      const Turned turned = wave(b.seed, wx / b.long_, wz / b.long_, dx, dz);
      // a sharp crest and a round gully; the next, finer ones run down the flanks of these (and turn by degrees over the crest, or the ground would be torn there)
      const double c = turned.c < -1 ? -1 : turned.c > 1 ? 1 : turned.c, h = b.high * steep * (k ? lerp(1, some, 0.7) : some), d = (-turned.s * 0.7 * TAU * h) / b.long_;
      up += (0.2 - 2 * sqrt((1 - c) * 0.5)) * h;
      ax += dx * d, az += dz * d;
    }
    const double n = r.bend(x / 140, z / 140);
    for (std::size_t k = 0; k < r.cracks.size(); k++) {
      const auto& b = r.cracks[k];
      const double v = (y + up * share + b.ax * x + b.az * z) / b.thick + n * 1.4, m = floor(v), f = v - m;
      // no two beds are as hard as one another, and the thin ones show in one place and not in the next
      up += ((f < TREAD ? f * FLAT : KNEE + (f - TREAD) * RISE) - f) * b.thick * b.step * steep * (0.35 + 0.65 * hash2(b.seed, m, 0) * WHOLE) * (k ? clamp(0.55 + 1.5 * n) : 1);
    }
  }
  return up * clamp(share);
}
void carve(const Model& model, Ground& g, Call<double(int)> holds) {
  const int nx = g.nx, nz = g.nz;
  const double cell = g.cell, long_ = clamp(cell * 15, 26, 170), hx = ((nx - 1) * cell) / 2, hz = ((nz - 1) * cell) / 2;
  Rockwork r = rockworkOf(model.seed, model.kinds.empty() ? "" : model.kinds[0].stone, long_ / 4, cell, clayOf(model), clamp(cell * 0.72, 1.2, 9));
  const Floats even = blur(g.h, nx, nz, static_cast<int>(max(1, round(long_ / 9 / cell))), 2);
  r.lumps.clear();
  // (half steps: the raster holds the walls and benches, and what is finer breaks them further)
  for (auto& b : r.cracks) b.step *= 0.5;
  for (auto& b : r.ribs) b.high *= 0.8;
  for (int j = 1; j < nz - 1; j++) for (int i = 1, k = j * nx + 1; i < nx - 1; i++, k++) {
    const double gx = (even[k + 1] - even[k - 1]) / (2 * cell), gz = (even[k + nx] - even[k - nx]) / (2 * cell), slope = sqrt(gx * gx + gz * gz);
    if (slope < 0.48) continue;
    // (what is all but a wall already is left one: cut in steps it would hang over)
    const double share = smooth(0.48, 0.95, slope) * (1 - 0.8 * smooth(0.95, 1.6, slope)) * holds(k) * (1 - g.keep[k]);
    if (share > 0.01) g.h[k] += rockAt(r, g.h[k], i * cell - hx, j * cell - hz, gx, gz, share);
  }
}
double treadAt(const Rockwork& r, double y, double x, double z) {
  if (r.cracks.empty()) return 0;
  const auto& b = r.cracks[0];
  const double v = (y + b.ax * x + b.az * z) / b.thick + r.bend(x / 140, z / 140) * 1.4, f = v - floor(v);
  return smooth(0, 0.06, f) * smooth(TREAD + 0.05, TREAD - 0.08, f);
}

}  // namespace env::land
