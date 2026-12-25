#include "raise.h"
#include "../noise.h"
#include "dunes.h"
#include "line.h"
#include "raster.h"

namespace env::land {
namespace {

bool meets(const Opt<Rect>& b, double x, double z) { return !b || (x >= (*b)[0] && x <= (*b)[2] && z >= (*b)[1] && z <= (*b)[3]); }

/** A line whose end lies outside the place goes on the way it was going, through all the country round. */
Ring goingOn(const Ring& line, const V2& size) {
  const double w = size[0], d = size[1], more = 6 * max(w, d);
  Ring out = line;
  const auto past = [&](const V2& p) { return abs(p[0]) >= w * 0.499 || abs(p[1]) >= d * 0.499; };
  const auto on = [&](const V2& a, const V2& b) {
    const double dx = b[0] - a[0], dz = b[1] - a[1], l = either(len(dx, dz), 1);
    return V2{b[0] + (dx / l) * more, b[1] + (dz / l) * more};
  };
  if (out.size() > 1 && past(out[0])) out.insert(out.begin(), on(out[1], out[0]));
  if (out.size() > 1 && past(out.back())) out.push_back(on(out[out.size() - 2], out.back()));
  return out;
}

/** Raises a spot by `y`, but only by as much as that is over what stands there already. */
void over(Spot& s, double y) {
  if (y <= 0) return;
  const double up = s.up > 0 ? smax(s.up, y, 0.4 * min(s.up, y)) : y;
  s.h += up - s.up, s.up = up;
}
/** 1 on whole numbers, 0 half way between them. */
double fold(double p) { return abs(2 * (p - floor(p)) - 1); }

Former base(const form::Base& f) {
  return {.lay = [height = f.height, tilt = f.tilt](double x, double z, Spot& s) { s.h += height - (tilt ? (*tilt)[0] * x + (*tilt)[1] * z : 0); }};
}

Former rolls(const form::Rolls& f, uint32_t seed) {
  Rng r = rng(seed);
  const double ox = r.range(-50, 50), oz = r.range(-50, 50);
  const Octaves o{.octaves = 6, .gain = 0.28 + f.rough * 0.3};
  const auto soft = fbm2(seed, o);
  const auto sharp = ridged2(seed + 1, o);
  const auto wx = fbm2(seed + 2, {.octaves = 2}), wz = fbm2(seed + 3, {.octaves = 2});
  const double w = orElse(f.warp, 0), fade = orElse(f.fade, 50), k = 0.62 / f.length, height = f.height, crest = f.crest;
  Former out;
  if (f.within) out.box = boxOf(*f.within);
  out.lay = [=, ring = f.within ? Opt<Line>(Line(*f.within, true)) : Opt<Line>()](double x, double z, Spot& s) mutable {
    const double share = ring ? 1 - smooth(-fade, 0, ring->off(x, z)) : 1;
    if (share <= 0) return;
    double u = x * k + ox, v = z * k + oz;
    if (w > 0) {
      const double a = wx(u * 0.8, v * 0.8) * w, b = wz(u * 0.8, v * 0.8) * w;
      u += a, v += b;
    }
    s.h += share * height * (crest <= 0 ? soft(u, v) * 1.9 : crest >= 1 ? sharp(u, v) * 2.2 - 1.1 : lerp(soft(u, v) * 1.9, sharp(u, v) * 2.2 - 1.1, crest));
  };
  return out;
}

Former range(const form::Range& f, uint32_t seed, const Model& model) {
  Rng r = rng(seed);
  const double ox = r.range(-50, 50), oz = r.range(-50, 50);
  const Ring way = goingOn(f.line, model.size);
  const int more = way.size() > f.line.size() && way[1][0] == f.line[0][0] && way[1][1] == f.line[0][1] ? 1 : 0;
  List<double> tall;
  for (int i = 0; i < static_cast<int>(way.size()); i++) tall.push_back(f.heights[clamp(i - more, 0, static_cast<int>(f.heights.size()) - 1)]);
  Line line(way);
  const double W = f.width, rough = f.rough, sharp = f.sharp, apart = W * 0.62;
  const auto wob = fbm2(seed + 9, {.octaves = 3});
  const auto crag = ridged2(seed, {.octaves = 5, .gain = 0.55});
  const auto run = noise2(seed + 5), bend = noise2(seed + 6);
  // along the crest summits and saddles, and how rough it is there
  const auto crest = [=](double a) { return 1 - rough * 0.42 * (1 - fold(a * 0.8 + run(a * 0.7, 3.3) * 0.5)) + rough * 0.1 * run(a * 2.3, 9.1); };
  const auto broken = [=](double x, double z, double q) { return lerp(1, 0.66 + 0.5 * crag((x / W) * 2.1 + oz, (z / W) * 2.1 + ox), rough * smooth(1, 0.7, q)); };
  // (what is asked for is how high its highest summit in the place stands, and not what is left of that by chance)
  double most = 1, asked = 1;
  for (std::size_t i = 0; i + 1 < way.size(); i++) for (int n = 0; n < 24; n++) {
    const double t = n / 24.0, x = lerp(way[i][0], way[i + 1][0], t), z = lerp(way[i][1], way[i + 1][1], t), high = lerp(tall[i], tall[i + 1], smooth(0, 1, t));
    if (abs(x) < model.size[0] / 2 && abs(z) < model.size[1] / 2) asked = max(asked, high), most = max(most, high * crest((line.gone[i] + (line.gone[i + 1] - line.gone[i]) * t) / W) * broken(x, z, 0));
  }
  const double whole = clamp(asked / most, 1, 1.7);
  return {
    .box = grown(boxOf(way), W * 1.35),
    .lay = [=](double x, double z, Spot& s) mutable {
      const double wx = x + wob(x / W + ox, z / W + oz) * W * 0.34, wz = z + wob(z / W + ox + 40, x / W + oz) * W * 0.34, q = line.near(wx, wz) / W;
      if (q >= 1) return;
      const int at = line.at;
      const double a = line.along / W, t = smooth(0, 1, line.t), high = lerp(tall[at], tall[at + 1], t);
      // down each side spurs, those of one side between those of the other
      const double spur = smooth(0, 1, fold((line.along / apart) + (line.side > 0 ? 0 : 0.5) + bend(a * 1.3 + ox, line.side * 3.7) * 0.55)), ends = smooth(0, 0.6, min(line.along, line.long_ - line.along) / W);
      // (drawn no steeper than country stands, or the first slip would take its top away)
      const double steepest = max(1.02, (0.86 * W) / max(1, high)), steep = pow(1 - q, min(steepest, lerp(1.9, lerp(2.5, 1.12, spur), ends))), old = (1 - smoother(0, 1, q)) * lerp(0.72, 1, spur), body = lerp(old, steep, sharp);
      over(s, high * whole * crest(a) * body * broken(x, z, q));
    },
  };
}

Former hollow(const form::Hollow& f, uint32_t seed, Under under) {
  Rng r = rng(seed);
  const double ox = r.range(-50, 50), oz = r.range(-50, 50);
  const V2 at = f.at;
  const double R = f.radius, depth = f.depth, level = under(at[0], at[1]), flat = orElse(f.flat, 0.3), rim = orElse(f.rim, 0);
  const auto edge = fbm2(seed, {.octaves = 3});
  return {
    .box = Rect{at[0] - R * 1.9, at[1] - R * 1.9, at[0] + R * 1.9, at[1] + R * 1.9},
    .lay = [=](double x, double z, Spot& s) {
      const double dx = (x - at[0]) / R, dz = (z - at[1]) / R, q = len(dx, dz) * (1 + 0.32 * edge(dx * 1.1 + ox, dz * 1.1 + oz));
      if (q >= 1.7) return;
      s.h = lerp(s.h, level, 0.75 * (1 - smooth(0.2, 1.1, q))) - depth * (1 - smoother(flat, 1, q)) + rim * smooth(0.55, 1, q) * (1 - smooth(1, 1.7, q));
      s.keep = max(s.keep, 1 - smooth(1, 1.25, q));
    },
  };
}

Former shelf(const form::Shelf& f, uint32_t seed) {
  Rng r = rng(seed);
  const double ox = r.range(-50, 50), oz = r.range(-50, 50);
  const Rect b = boxOf(f.outline);
  const double wide = sqrt((b[2] - b[0]) * (b[3] - b[1])), L = clamp(wide * 0.22, f.edge, f.edge * 14), height = f.height, edge = f.edge, rough = f.rough;
  const auto bay = fbm2(seed, {.octaves = 5, .gain = 0.52}), top = fbm2(seed + 1, {.octaves = 4});
  const double n = max(0, round(orElse(f.steps, 0)));
  return {
    .box = grown(b, L * 0.4),
    .lay = [=, ring = Line(f.outline, true)](double x, double z, Spot& s) mutable {
      const double off = ring.off(x, z) + bay(x / L + ox, z / L + oz) * L * 0.42 * rough, t = clamp(-off / edge);
      if (t <= 0) return;
      double y = smoother(0, 1, t);
      if (n > 0) {
        const double p = t * n, i = min(n - 1, floor(p));
        y = (i + smooth(0.5, 1, p - i) * 0.86 + (p - i) * 0.14) / n;
      }
      s.h += height * y + rough * min(4, height * 0.04) * top(x / 90 + ox, z / 90 + oz) * t;
      if (height > edge * 0.45) s.rock = max(s.rock, smooth(0.02, 0.1, t) * smooth(1.0, 0.9, t) * smooth(0.45, 0.9, height / edge));
    },
  };
}

Former valley(const form::Valley& f, uint32_t seed, const Model& model, Under under, Under uncut) {
  Rng r = rng(seed);
  const double ox = r.range(-50, 50), oz = r.range(-50, 50);
  // its floor is graded: the ground along the line, evened and never rising the way it falls, less the depth
  const Ring way = goingOn(f.line, model.size);
  Line line(way);
  const int n = static_cast<int>(max(8, min(240, round(line.long_ / max(8, f.floor + f.sides * 0.25)))));
  Doubles raw, was;
  for (int i = 0; i <= n; i++) {
    const V2 p = line.place((line.long_ * i) / n);
    raw.push_back(under(p[0], p[1])), was.push_back(uncut(p[0], p[1]) - raw[i]);
  }
  Doubles sorted = was;
  sort(sorted, [](double a, double b) { return a - b; });
  const double usual = sorted[n >> 2];
  // (where it joins another as deep it comes in on the floor of that, and digs no pit there)
  Doubles joined, even;
  for (int i = 0; i <= n; i++) joined.push_back(was[i] > usual + 1 ? raw[i] + min(was[i] - usual, f.depth) * smooth(0.4, 0.75, f.depth / (was[i] - usual)) : raw[i]);
  const int span = static_cast<int>(max(1, round((n * min(line.long_, max(model.size[0], model.size[1]))) / line.long_ / 7)));
  for (int i = 0; i <= n; i++) {
    double t = 0;
    int m = 0;
    for (int k = max(0, i - span); k <= min(n, i + span); k++) t += joined[k], m++;
    even.push_back(t / m);
  }
  const bool down = even[0] >= even[n];
  for (int i = 1; i <= n; i++) {
    const int k = down ? i : n - i, last = down ? k - 1 : k + 1;
    even[k] = min(even[k], even[last] - (0.0015 * line.long_) / n);
  }
  const auto sway = fbm2(seed, {.octaves = 3}), side = fbm2(seed + 1, {.octaves = 4, .gain = 0.55});
  const double half = f.floor / 2, sides = f.sides, depth = f.depth, round_ = f.round, wide = half + f.sides, W = max(f.floor, f.sides), sways = min(f.floor * 0.3, f.sides * 0.18);
  return {
    .box = grown(boxOf(way), wide * 1.35),
    .cuts = true,
    .lay = [=](double x, double z, Spot& s) mutable {
      const double d = line.near(x + sway(x / W / 2 + ox, z / W / 2) * sways, z + sway(z / W / 2 + oz, x / W / 2 + 7) * sways);
      double q = (d - half) / sides;
      if (q >= 1.3) return;
      q *= 1 + 0.4 * side((x / sides) * 1.4 + ox, (z / sides) * 1.4 + oz) * smooth(0, 0.35, q);
      if (q >= 1) return;
      const double p = (line.along / line.long_) * n;
      const int i = static_cast<int>(min(n - 1, floor(p)));
      const double floor_ = lerp(even[i], even[i + 1], p - i) - depth, c = q <= 0 ? 0 : lerp(lerp(q, smooth(0, 1, q), 0.4), q * q * q * (1.35 - 0.35 * q), round_);
      const double y = q <= 0 ? floor_ : lerp(floor_ + max(0, q) * 1.5, max(s.h, floor_), clamp(c));
      if (y < s.h) s.h = y;
    },
  };
}

Former coast(const form::Coast& f, uint32_t seed) {
  Rng r = rng(seed);
  const double ox = r.range(-50, 50), oz = r.range(-50, 50), S = f.shore, rough = f.rough, deep = f.deep, cliff = orElse(f.cliff, 0);
  const auto wob = fbm2(seed, {.octaves = 7, .gain = 0.58}), bed = fbm2(seed + 4, {.octaves = 4}), face = fbm2(seed + 5, {.octaves = 3});
  const auto pick = noise2(seed + 3);
  return {
    .lay = [=, ring = Line(f.outline, true)](double x, double z, Spot& s) mutable {
      const double off = ring.off(x, z) + wob(x / (S * 4.4) + ox, z / (S * 4.4) + oz) * S * 2.6 * rough, m = -off;
      if (m >= S) return;
      // (cliffs stand on some stretches of the shore and beaches lie on others)
      const double c = cliff <= 0 ? 0 : cliff >= 1 ? 1 : smooth(-0.16, 0.16, pick(x / (S * 2.3) + oz, z / (S * 2.3) + ox) + (cliff - 0.5) * 1.5);
      if (m > 0) {
        const double beach = (2.8 * m) / (m + 13), soft = lerp(beach, s.h, smoother(0, 1, m / S));
        const double ledge = 3 + 9 * (face(x / 60, z / 60) + 0.6), foot = -1 + 2.2 * smooth(0, ledge, m) + face(x / 9, z / 9) * 0.7, hard = lerp(foot, s.h, smoother(ledge, ledge + 3 + max(0, s.h) * 0.22, m));
        // (what is under the sea already, an arm of it say, stays)
        s.h = lerp(s.h, lerp(soft, hard, c), smooth(-2, 1, s.h));
        s.rock = max(s.rock, c * smooth(ledge * 0.6, ledge, m) * smooth(S * 0.9, S * 0.5, m));
      } else {
        const double g = smooth(0, S * 2.6, off), sand = -0.045 * min(off, 55), rock = -5 * smooth(0, 14, off) - 0.02 * min(off, 100);
        s.h = min(s.h, lerp(sand, rock, c)) - deep * lerp(g * g, g, c * 0.5) * (1 + 0.16 * bed(x / S + ox, z / S + oz));
      }
    },
  };
}

/** How fast a cone falls away from its top, and how high of its height a volcano's crater is struck off. (One with a crater would have gone on above it by a fifth.) */
double slimOf(const form::Peak& f) { return clamp((0.92 * f.radius) / (f.height * (orElse(f.crater, 0) != 0 ? 1.19 : 1)) - 0.5, 0.15, f.shape == "volcano" ? 2.7 : 2.2); }
double lipOf(const form::Peak& f) { return (exp(-slimOf(f) * orElse(f.crater, 0)) - exp(-slimOf(f))) / (1 - exp(-slimOf(f))); }
/** The pit in the top of a volcano. It is laid when the wear is done: streams would have opened it on one side, as they do when the fire has been out for long. */
Former pit(const form::Peak& f, uint32_t seed) {
  const double R = f.radius * *f.crater, cx = f.at[0], cz = f.at[1], deep = min(0.6 * f.height, 0.75 * R), rough = f.rough;
  const auto lobe = fbm2(seed + 6, {.octaves = 4}), n = fbm2(seed + 7, {.octaves = 4});
  const auto floor_ = std::make_shared<double>(0);
  return {
    .box = Rect{cx - R * 1.8, cz - R * 1.8, cx + R * 1.8, cz + R * 1.8},
    .late = "rock",
    .look = [=](Under at) {
      // (the lowest of its rim says how high its floor lies)
      double low = INF;
      for (int i = 0; i < 24; i++) low = min(low, at(cx + R * cos((i / 24.0) * TAU), cz + R * sin((i / 24.0) * TAU)));
      *floor_ = low - deep;
    },
    .lay = [=](double x, double z, Spot& s) {
      const double dx = (x - cx) / R, dz = (z - cz) / R, w = len(dx, dz) * (1 + 0.25 * rough * lobe(dx * 0.8, dz * 0.8)), wall = smoother(0.4, 1.02, w), rim = s.h + 0.09 * R * smooth(1.8, 1, w) * (1 + 0.8 * n(dx * 2.1, dz * 2.1));
      s.h = lerp(min(rim, *floor_ + deep * 0.06 * n(dx * 4, dz * 4 + 9)), rim, wall);
      s.keep = max(s.keep, smooth(1.1, 0.9, w)), s.rock = max(s.rock, smooth(1.3, 1.05, w) * smooth(0.45, 0.65, w));
    },
  };
}
Former peak(const form::Peak& f, uint32_t seed) {
  Rng r = rng(seed);
  const double R = f.radius, H = f.height, cx = f.at[0], cz = f.at[1], ox = r.range(-50, 50), oz = r.range(-50, 50), wild = f.rough;
  const auto lobe = fbm2(seed + 1, {.octaves = 4, .gain = 0.55}), rough = fbm2(seed + 2, {.octaves = 5, .gain = 0.55});
  const auto crag = ridged2(seed + 3, {.octaves = 5, .gain = 0.55});
  // the ridges of a horn, three to five, thrown round it
  const int many = r.int_(3, 5);
  const double turn = r() * TAU;
  Ring arms;
  for (int i = 0; i < many; i++) {
    const double a = turn + ((i + r.range(-0.22, 0.22)) / many) * TAU;
    arms.push_back({cos(a), sin(a)});
  }
  const enum { dome, shield, cone, horn, volcano, other } shape = f.shape == "dome" ? dome : f.shape == "shield" ? shield : f.shape == "cone" ? cone : f.shape == "horn" ? horn : f.shape == "volcano" ? volcano : other;
  const double crater = orElse(f.crater, 0), slim = slimOf(f), foot = exp(-slim), lip = lipOf(f), stands = crater > 0 && shape == volcano ? max(H * 0.5, H - 0.09 * R * crater) / lip : H;
  return {
    .box = Rect{cx - R * 1.5, cz - R * 1.5, cx + R * 1.5, cz + R * 1.5},
    .lay = [=](double x, double z, Spot& s) {
      const double dx = x - cx, dz = z - cz, d = len(dx, dz), ux = d > 0 ? dx / d : 0, uz = d > 0 ? dz / d : 0, near = d / R;
      // its outline goes in and out by the way one looks from the top, and by the place
      const double q = near * (1 + (0.3 * lobe(ux * 0.9 + ox, uz * 0.9 + oz) + 0.3 * lobe((x / R) * 1.7 + oz, (z / R) * 1.7 + ox)) * (0.25 + wild) * smooth(0.05, 0.6, near));
      if (q >= 1) return;
      const double g = 1 - q, n = rough((x / R) * 3.1 + ox, (z / R) * 3.1 + oz);
      double y = 0, rock = 0;
      if (shape == dome) y = (1 - q * q) * (1 - q * q) * (1 + 0.22 * wild * n);
      else if (shape == shield) y = pow(g, 1.35) * (1 - 0.35 * q * g) * (1 + 0.14 * wild * n);
      else if (shape == cone) y = ((exp(-slim * q) - foot) / (1 - foot)) * (1 + 0.26 * wild * n * smooth(0, 0.3, q));
      else if (shape == horn) {
        double c = -1;
        for (const V2& a : arms) c = max(c, a[0] * ux + a[1] * uz);
        const double ridge = smooth(0.55, 1, c);
        y = pow(g, min(lerp(2.7, 1.25, ridge), max(1.05, (1.25 * R) / H))) * lerp(1, 0.72 + 0.42 * crag((x / R) * 2.4 + ox, (z / R) * 2.4 + oz), wild * smooth(0, 0.15, q)), rock = smooth(0.7, 0.4, q) * 0.8;
      } else if (shape == volcano) {
        // streams of old lava, broad and low, run down from the top
        const double flow = rough(ux * 2.6 + ox, uz * 2.6 + q * 0.6 + oz);
        y = ((exp(-slim * q) - foot) / (1 - foot)) * (1 + wild * (0.2 * flow * smooth(crater, crater + 0.3, q) + 0.08 * n));
        // (no stream has worked back as far as its top yet)
        if (crater > 0) y = min(y, lip), s.keep = max(s.keep, 0.9 * (1 - smooth(1.2, 3, q / crater)));
      }
      over(s, stands * y);
      s.rock = max(s.rock, rock);
    },
  };
}

/**
 * A table or a tower of rock: a flat top, a sheer wall that goes in and out in bays and buttresses, a ledge where softer rock lies under
 * the hard, and what fell from it lying against its foot as steep as it can. The wear would make a hill of it: it is what the wear left.
 */
Former table(const form::Peak& f, uint32_t seed) {
  Rng r = rng(seed);
  const double R = f.radius, H = f.height, cx = f.at[0], cz = f.at[1], ox = r.range(-50, 50), oz = r.range(-50, 50), rough = f.rough;
  const bool butte = f.shape == "butte";
  const auto lobe = fbm2(seed + 1, {.octaves = 3, .gain = 0.55}), bay = fbm2(seed + 2, {.octaves = 4, .gain = 0.4}), top = fbm2(seed + 3, {.octaves = 3});
  // how much of its height is fallen stone, how far that reaches, and the ledge over it
  const double heap = min(H * r.range(0.26, 0.38) * (butte ? 1.1 : 1), R * 0.34), reach = heap / 0.6, ledge = H > 60 ? H * r.range(0.1, 0.2) : 0, shelf = ledge > 0 ? min(R * 0.12, ledge * r.range(0.6, 1.3)) : 0, T = max(R * 0.16, R - reach - shelf), wall = max(0.8, H * 0.05), long_ = clamp(T * 0.45, 14, 160);
  // (rough ones have had their edges eaten off, and are round over their walls)
  const double head = 0.42 * smooth(0.78, 0.9, rough);
  const auto level = std::make_shared<double>(0);
  return {
    .box = Rect{cx - R * 1.6, cz - R * 1.6, cx + R * 1.6, cz + R * 1.6},
    .late = "rock",
    .look = [=, said = f.top](Under at) {
      // (from the lower ground about it: another may stand against its side)
      Doubles foot;
      for (int i = 0; i < 20; i++) foot.push_back(at(cx + R * 1.05 * cos((i / 20.0) * TAU), cz + R * 1.05 * sin((i / 20.0) * TAU)));
      sort(foot, [](double a, double b) { return a - b; });
      *level = said ? *said : H + (foot[0] + foot[1] + foot[2] + foot[3]) / 4;
    },
    .lay = [=](double x, double z, Spot& s) {
      const double dx = x - cx, dz = z - cz, d = len(dx, dz), ux = d > 0 ? dx / d : 0, uz = d > 0 ? dz / d : 0;
      if (*level <= s.h) return;
      // metres outside the edge of its top; the outline goes in and out by the way one looks from the middle, and by the place
      const double wild = 0.25 + rough, e = d * (1 - 0.34 * wild * lobe(ux * 0.9 + ox, uz * 0.9 + oz)) - T + bay(x / long_ + oz, z / long_ + ox) * long_ * 0.5 * wild * smooth(0, 0.5 * T, d);
      double y = 0, rock = 1;
      if (e <= 0) y = 1 - head * (1 + e / T) * (1 + e / T) + (0.012 * top(x / 70 + ox, z / 70 + oz) * min(120, H)) / H, rock = 0.35 + 0.65 * smooth(-10, 0, e);
      else {
        const double low = heap / H, high = (heap + ledge) / H, gully = 1 + 0.4 * rough * bay(ux * 3.7 + oz, uz * 3.7 + ox);
        if (e < wall) y = lerp(1 - head, high, e / wall);
        else if (e < wall + shelf) y = lerp(high, low + 0.4 * (high - low), (e - wall) / shelf);
        else {
          const double t = (e - wall - shelf) / (reach * gully), foot = shelf > 0 ? smooth(0, 0.06, t) : 1;
          if (t >= 1) return;
          y = lerp(low + 0.4 * (high - low), low * (1 - t) * (1.12 - 0.12 * t), foot), rock = 0.9 * (1 - smooth(0, 0.14, t));
        }
      }
      const double up = s.h + (*level - s.h) * y;
      if (up > s.h) s.h = up, s.rock = max(s.rock, rock);
    },
  };
}

Former former(const Form& form, uint32_t seed, const Model& model, Under under, Under uncut) {
  if (const auto* f = form.as<form::Base>()) return base(*f);
  if (const auto* f = form.as<form::Rolls>()) return rolls(*f, seed);
  if (const auto* f = form.as<form::Range>()) return range(*f, seed, model);
  if (const auto* f = form.as<form::Peak>()) return f->shape == "mesa" || f->shape == "butte" ? table(*f, seed) : peak(*f, seed);
  if (const auto* f = form.as<form::Hollow>()) return hollow(*f, seed, under);
  if (const auto* f = form.as<form::Shelf>()) return shelf(*f, seed);
  if (const auto* f = form.as<form::Valley>()) return valley(*f, seed, model, under, uncut);
  if (const auto* f = form.as<form::Coast>()) return coast(*f, seed);
  return dunes(std::get<form::Dunes>(form.base()), seed, model);
}

Former crater(const V2& c, double R, double fresh, uint32_t seed, Under under) {
  const auto edge = fbm2(seed, {.octaves = 3}), n = fbm2(seed + 1, {.octaves = 4});
  const double cx = c[0], cz = c[1], great = smooth(150, 420, R), sharp = smooth(0.1, 0.75, fresh);
  const double deep = ((0.42 * R) / (1 + R / 700)) * lerp(0.38, 1, sharp), rim = 0.085 * R * lerp(0.22, 1, sharp) * lerp(1, 0.6, great), flat = lerp(0.05, 0.5, max(great, 1 - sharp) * 0.9);
  double level = 0;
  for (int i = 0; i < 8; i++) level += under(cx + R * 0.9 * cos((i / 8.0) * TAU), cz + R * 0.9 * sin((i / 8.0) * TAU)) / 8;
  return {
    .box = Rect{cx - R * 2.8, cz - R * 2.8, cx + R * 2.8, cz + R * 2.8},
    .lay = [=](double x, double z, Spot& s) {
      const double dx = (x - cx) / R, dz = (z - cz) / R, d = len(dx, dz);
      if (d >= 2.8) return;
      const double q = d * (1 + 0.16 * edge(dx * 0.9, dz * 0.9 + 5)), a = clamp((q - flat) / (1 - flat)), wall = great > 0 ? lerp(a * a, (floor(a * 3) + smooth(0.45, 1, a * 3 - floor(a * 3))) / 3, great * 0.45 * sharp) : lerp(a * a, smooth(0, 1, a), 1 - sharp);
      if (q < 1) {
        const double top = 0.3 * deep * great * (1 - smooth(0.02, 0.24, q * (1 + 0.5 * n(dx * 5, dz * 5)))) * lerp(0.6, 1, sharp);
        s.h = lerp(lerp(level, s.h, 0.3 + 0.7 * smooth(0.5, 1, q)) - deep, s.h + rim, wall) + top + n(dx * 4, dz * 4) * 0.03 * deep;
        s.keep = max(s.keep, smooth(0.25, 0.5, fresh));
      } else {
        const double q3 = 1 / (q * q * q);
        s.h += rim * q3 * (1 + 0.5 * n(dx * 3.3, dz * 3.3)) * smooth(2.7, 1.4, q);
      }
      s.up = 0;
    },
  };
}
/** Pits, the oldest first: each blots out what was there, and the old ones have lost their edges. */
struct Struck { V2 at; double R, age; uint32_t seed; };
List<Struck> craters(const form::Craters& f, uint32_t seed, const Model& model) {
  const double w = model.size[0], d = model.size[1], lo = f.radius[0], hi = f.radius[1];
  const Opt<Line> ring = f.within ? Opt<Line>(Line(*f.within, true)) : Opt<Line>();
  const Rect b = f.within ? boxOf(*f.within) : Rect{-w / 2, -d / 2, w / 2, d / 2};
  List<Struck> all;
  const auto strike = [&](int from, int many, Rng& r, auto where) {
    for (int i = 0; i < many; i++) {
      const V2 at = where();
      const double u = r(), age = r();
      // small ones are many and great ones few, but one is as great as they come
      all.push_back({at, i == 0 && from == 0 ? hi : lo / sqrt(1 - u * (1 - (lo * lo) / (hi * hi))), age, hash2(seed, from, i)});
    }
  };
  Rng r = rng(seed);
  strike(0, f.count, r, [&] {
    for (int t = 0; t < 40; t++) {
      const double x = r.range(b[0], b[2]), z = r.range(b[1], b[3]);
      if (!ring || ring->holds(x, z)) return V2{x, z};
    }
    return V2{(b[0] + b[2]) / 2, (b[1] + b[3]) / 2};
  });
  // (and as many to the same ground outside the place, where they are anywhere)
  if (!ring && model.beyond == "same") {
    Rng o = rng(hash(seed, "round"));
    strike(1, min(600, f.count * 15), o, [&] {
      const double x = o.range(-2, 2) * w, z = o.range(-2, 2) * d;
      return abs(x) < w / 2 && abs(z) < d / 2 ? V2{x + (x < 0 ? -w / 2 : w / 2), z} : V2{x, z};
    });
  }
  sort(all, [](const Struck& p, const Struck& q) { return either(q.age - p.age, q.R - p.R); });
  return all;
}

}  // namespace

List<Former> formersOf(const Model& model) {
  List<Former> all;
  // the ground at a place as it is before a form is laid: what a valley is cut into, what a crater was struck in
  const auto ground = [&all](bool uncut) {
    return [&all, uncut](double x, double z) {
      Spot spot;
      for (const Former& f : all) if (!f.late && !(uncut && f.cuts) && meets(f.box, x, z)) f.lay(x, z, spot);
      return spot.h;
    };
  };
  const auto under = ground(false), uncut = ground(true);
  for (std::size_t k = 0; k < model.forms.size(); k++) {
    const Form& f = model.forms[k];
    const uint32_t seed = hash(model.seed, "form/" + std::to_string(k) + "/" + Str(f.visit([](const auto& one) { return one.kind; })));
    if (const auto* struck = f.as<form::Craters>()) for (const Struck& c : craters(*struck, seed, model)) all.push_back(crater(c.at, c.R, 1 - c.age, c.seed, under));
    else if (!f.is<form::Beds>()) all.push_back(former(f, seed, model, under, uncut));
    if (const auto* p = f.as<form::Peak>(); p && p->shape == "volcano" && orElse(p->crater, 0) != 0) all.push_back(pit(*p, seed));
  }
  // no country is dead level: enough of a swell for water to know which way to go
  const auto swell = fbm2(hash(model.seed, "swell"), {.octaves = 3, .gain = 0.45});
  const double L = clamp(max(model.size[0], model.size[1]) * 0.3, 90, 700);
  all.push_back({.lay = [=](double x, double z, Spot& s) { s.h += 0.7 * swell(x / L + 0.31, z / L + 0.57); }});
  return all;
}

Raised raise(const List<Former>& formers, const Frame& frame, const Opt<Str>& late, Floats from) {
  const int nx = frame.nx, nz = frame.nz, N = nx * nz;
  const double cell = frame.cell, hx = ((nx - 1) * cell) / 2, hz = ((nz - 1) * cell) / 2;
  Raised out{frame, from.empty() ? Floats(N, 0.0) : std::move(from), Floats(N, 0.0), Floats(N, 0.0)};
  Floats up(N, 0.0);
  Floats &h = out.h, &keep = out.keep, &rock = out.rock;
  // (tables of rock are what is left of one country: each is told from the plain, and none stands on another)
  const Floats plain = late == "rock" ? h : Floats();
  const Floats& seen = late == "rock" ? plain : h;
  for (const Former& g : formers) {
    if (g.late != late) continue;
    if (g.look) g.look([&](double x, double z) { return cubic(seen, nx, nz, (x + hx) / cell, (z + hz) / cell); });
    const Rect b = g.box ? *g.box : Rect{-INF, -INF, INF, INF};
    const int i0 = static_cast<int>(min(nx, max(0, ceil((b[0] + hx) / cell)))), i1 = static_cast<int>(max(-1, min(nx - 1, floor((b[2] + hx) / cell)))), j0 = static_cast<int>(min(nz, max(0, ceil((b[1] + hz) / cell)))), j1 = static_cast<int>(max(-1, min(nz - 1, floor((b[3] + hz) / cell))));
    for (int j = j0; j <= j1; j++) for (int i = i0, k = j * nx + i0; i <= i1; i++, k++) {
      Spot s{h[k], up[k], keep[k], rock[k]};
      g.lay(i * cell - hx, j * cell - hz, s);
      h[k] = s.h, up[k] = s.up, keep[k] = s.keep, rock[k] = s.rock;
    }
  }
  return out;
}

}  // namespace env::land
