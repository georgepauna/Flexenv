#include "grow.h"
#include "../../maths.h"
#include "../../noise.h"
#include "../../rng.h"
#include "wood.h"

namespace env::flora::trees {
namespace {
constexpr double RAD = TAU / 360;
constexpr int NEVER = std::numeric_limits<int>::max();
Numbers numbersOf(const Species& s) {
  Numbers p;
  eachField([&](std::string_view name, double& v) { v = s.p.get(name, v); }, p);
  return p;
}
double bottled(const Numbers& p, double t) { return p.bottle != 0 ? 1 + p.bottle * smooth(0, 0.4, t) * smooth(1.45, 0.55, t) : 1; }
}  // namespace

double taper(const Frame& f, double y) {
  const Numbers& p = f.p;
  const double k = f.s.form == "boughs" || f.s.form == "forks" ? 1.06 - (p.bottle != 0 ? 0.1 : 0.25) * clamp(y / max(f.clear, f.height * 0.3)) : f.s.form == "tiers" ? lerp(1.05, 0.02, pow(y / f.height, 0.9)) : lerp(1.05, p.snapped, pow(y / f.height, 1.25));
  return k * bottled(p, y / f.clear);
}
P3 stemAt(const Frame& f, int k, double y) {
  const P3 o = f.axis(y);
  const Stem stem = k < static_cast<int>(f.stems.size()) ? f.stems[k] : Stem{};
  const double d = f.stems.empty() ? 0 : f.trunk * 0.5 + stem.out * y;
  return {o[0] + cos(stem.angle) * d, y, o[2] + sin(stem.angle) * d};
}

namespace {
/** The side of a crown between its foot and its top as points (width, height), both 0 to 1. */
List<V2> profile(const Numbers& p) {
  List<V2> out;
  for (int i = 0; i <= 48; i++) {
    const double a = (i / 48.0 - 0.5) * (TAU / 2), n = a < 0 ? p.below : p.over, c = pow(max(0, cos(a)), 2 / n), s = pow(abs(sin(a)), 2 / n);
    out.push_back({c, a < 0 ? p.wide * (1 - s) : p.wide + (1 - p.wide) * s});
  }
  return out;
}
Fn<double(double)> outlineOf(const Numbers& p) {
  return [wide = p.wide, below = p.below, over = p.over](double t) {
    const double u = t < wide ? (wide - t) / max(wide, 1e-6) : (t - wide) / max(1 - wide, 1e-6), n = t < wide ? below : over;
    return u >= 1 ? 0 : pow(1 - pow(clamp(u), n), 1 / n);
  };
}

List<Lobe> lobesOf(const Frame& f) {
  const Numbers& p = f.p;
  const double crown = f.crown, height = f.height, clear = f.clear, deep = height - clear, near = roll2(f.seed, 1, 1) * TAU;
  const List<V2> line = profile(p);
  Rng r = stream(f.seed, "lobes");
  List<double> arc{0};
  for (std::size_t i = 1; i < line.size(); i++) arc.push_back(arc[i - 1] + (line[i][0] + line[i - 1][0] + 0.12) * long_({(line[i][0] - line[i - 1][0]) * crown, (line[i][1] - line[i - 1][1]) * deep, 0}) * (line[i][1] < p.wide ? 0.7 : 1));
  // (spread out evenly: each the farthest of many tries from those already there)
  List<Lobe> out;
  const double total = arc.back();
  for (int k = 0; k < p.lobes; k++) {
    const double wide = crown * p.lump * r.range(0.82, 1.2), high = min(wide * p.flat, deep * 0.48);
    P3 best{};
    double far = -1;
    for (int q = 0; q < 14; q++) {
      const double s = r() * total;
      const double a = r() * TAU;
      const double j = r.range(0.86, 1);
      std::size_t i = 1;
      while (i < line.size() - 1 && arc[i] < s) i++;
      const double t = (s - arc[i - 1]) / max(arc[i] - arc[i - 1], 1e-9), w = k ? lerp(line[i - 1][0], line[i][0], t) : 0.25, h = k ? lerp(line[i - 1][1], line[i][1], t) : 1;
      // (no crown is round: it reaches farther one way than another)
      const double reach = max(0, crown * (1 - 0.13 * (1 + cos(a - near)) * 0.5 - 0.06 * (1 + cos(a * 3 + near)) * 0.5) - wide), y = lerp(clear + high, height - high, h);
      const P3 o = f.axis(y), at{o[0] + cos(a) * w * reach * j, y, o[2] + sin(a) * w * reach * j};
      double d = INF;
      for (const Lobe& l : out) d = min(d, long_({l.at[0] - at[0], (l.at[1] - at[1]) / p.flat, l.at[2] - at[2]}) / (l.wide + wide));
      if (d > far) far = d, best = at;
    }
    out.push_back({best, wide, high});
  }
  return out;
}

Frame frame(const Species& s, int variant) {
  Numbers p = numbersOf(s);
  const double close = grewClose(variant) ? p.close : 0;
  const uint32_t seed = hash(variant + 1, s.id);
  Rng r = stream(seed, "size");
  const double grown = r(), height = lerp(s.height[0], s.height[1], mod(variant * 0.38196601 + grown * 0.3, 1));
  const double trunk = (height * s.girth * r.range(0.9, 1.1) * (1 - 0.2 * close)) / 2;
  const double crown = (height * s.spread * r.range(0.9, 1.1) * (1 - 0.5 * close)) / 2;
  const double clear = height * lerp(s.clear, 0.62, close) * r.range(0.88, 1.12);
  const double way = r() * TAU;
  const double lean = p.lean * r.range(0.3, 1);
  const double w1 = r() * TAU;
  const double w2 = r() * TAU;
  const double wander = p.crook * height * 0.02;
  p.lead = lerp(p.lead, 0.9, close), p.angle *= 1 - 0.35 * close, p.crook *= 1 - 0.4 * close;
  const auto axis = [=](double y) -> P3 {
    const double t = y / height, u = t * 7.3;
    return {cos(way) * lean * y + (sin(u + w1) - sin(w1)) * wander * smooth(0, 0.3, t), y, sin(way) * lean * y + (sin(u * 0.83 + w2) - sin(w2)) * wander * smooth(0, 0.3, t)};
  };
  Frame f{.s = s, .p = p, .seed = seed, .height = height, .trunk = trunk, .crown = crown, .clear = clear, .axis = axis, .lead = height * p.lead, .outline = outlineOf(p)};
  const double n = round(p.buttress != 0 ? p.roots : p.roots * r.range(0.85, 1.2));
  const double turn = r() * TAU;
  for (int i = 0; i < n; i++) {
    const double angle = turn + ((i + r.range(-0.28, 0.28)) / n) * TAU;
    f.roots.push_back({angle, r.range(0.6, 1.15)});
  }
  for (int i = 0; i < p.props; i++) {
    const double a = turn + i * GOLDEN, d = crown * r.range(0.24, 0.72);
    f.props.push_back({cos(a) * d, sin(a) * d});
  }
  if (p.stems > 1) for (int k = 0; k < p.stems; k++) f.stems.push_back({(roll2(seed, 0, 81) * 0.5 + k + roll2(seed, k, 82) * 0.4) * (TAU / p.stems), lerp(0.16, 0.34, roll2(seed, k, 83))});
  if (s.form == "boughs") {
    f.lobes = lobesOf(f);
    // (drawn out until the farthest of them is as far as the crown is wide)
    const P3 o = axis(lerp(clear, height, 0.5));
    const auto wide = [&] { double m = -INF; for (const Lobe& l : f.lobes) m = max(m, long_({l.at[0], 0, l.at[2]}) + l.wide * 0.95); return m; };
    for (int i = 0; i < 2; i++) {
      const double k = crown / wide();
      for (Lobe& l : f.lobes) l.at[0] = o[0] + (l.at[0] - o[0]) * k, l.at[2] = o[2] + (l.at[2] - o[2]) * k, l.wide *= sqrt(k);
    }
    f.crown = wide();
  }
  if (s.form == "tiers" && p.about == 0) {
    const int many = static_cast<int>(max(4, round(((height - clear) / crown) * 1.15)));
    for (int i = 0; i < many; i++) {
      const double uneven = i ? r.range(-0.22, 0.22) : 0, t = pow((i + uneven) / many, 0.92), hem = clear * 0.8 + (height - clear * 0.8) * t, peak = clear + (height - clear) * min(1, pow((i + 1.0) / many, 0.92) + 0.55 / many);
      f.skirts.push_back({hem, i == many - 1 ? height : peak, crown * max(0.12, f.outline(max(t, p.wide)) * (1 + uneven * 0.4))});
    }
  }
  return f;
}
}  // namespace
const Frame& frameOf(const Species& s, int variant) {
  static Once<std::pair<Str, int>, Frame> frames;
  return frames.of({s.id, variant}, [&] { return frame(s, variant); });
}

// ---- growing ---------------------------------------------------------------------------------------------
namespace {
struct Nodes {
  List<double> x, y, z, far;
  List<int> up, bough;
  int count() const { return static_cast<int>(x.size()); }
  P3 at(int i) const { return {x[i], y[i], z[i]}; }
  /** The way a node was come to. */
  P3 way(int i) const {
    const int u = up[i];
    return u < 0 ? P3{0, 1, 0} : unit({x[i] - x[u], y[i] - y[u], z[i] - z[u]});
  }
  int add(const P3& p, int from, int of) {
    far.push_back(from < 0 || of < 0 ? 0 : far[from] + long_(less(p, at(from)))), x.push_back(p[0]), y.push_back(p[1]), z.push_back(p[2]), up.push_back(from), bough.push_back(of);
    return count() - 1;
  }
};
/** A limb from a node to a place, setting out one way and coming in another, with kinks: gives its last node. */
int reach(Nodes& n, int from, const P3& to, double arch, double crook, double step, int bough, Rng& r) {
  const P3 a = n.at(from), d = less(to, a), go = unit(d), out = unit(plus(go, {0, 1, 0}, arch * 0.8)), end = unit(plus(go, {0, 1, 0}, -arch * 0.7));
  const double far = long_(d);
  const int many = static_cast<int>(max(2, ceil(far / step)));
  List<P3> kink;
  for (int i = 0; i <= ceil(many / 3.0) + 1; i++) kink.push_back(P3{r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)});
  int at = from;
  for (int i = 1; i <= many; i++) {
    const double t = double(i) / many, t2 = t * t, t3 = t2 * t, e = crook * step * 0.62 * min(1, (many - i) / 2.0) * min(1, i / 2.0);
    const P3 w = mixed(kink[i / 3], kink[i / 3 + 1], (i % 3) / 3.0);
    at = n.add(plus(plus(plus(plus(a, d, 3 * t2 - 2 * t3), out, (t3 - 2 * t2 + t) * far), end, (t3 - t2) * far), w, e), at, bough);
  }
  return at;
}
/** Leaf sites before they are told what they are. */
struct Bud {
  P3 at{}, out{};
  int node = 0;
  Opt<P3> way, face;
  double long_ = 0;
};
/** How far out of the middle of a lump a place is: 1 at its skin. */
double outOf(const Lobe& l, const P3& p) { return long_({(p[0] - l.at[0]) / l.wide, (p[1] - l.at[1]) / l.high, (p[2] - l.at[2]) / l.wide}); }
/** How dark it is about a place inside a crown of lumps: 0 at its skin. */
double depth(const List<Lobe>& lobes, const P3& p) {
  double sum = 0, own = 0;
  for (const Lobe& l : lobes) {
    const double q = 1 - outOf(l, p);
    if (q > 0) sum += q, own = max(own, q);
  }
  return sum - own * 0.3;
}

/** `thin`: from which node on it is all hanging twigs. */
struct Grown {
  Nodes n;
  List<Bud> buds;
  double skin = 0;
  int thin = NEVER;
};
Grown boughs(const Frame& f) {
  const Numbers& p = f.p;
  const uint32_t seed = f.seed;
  const double crown = f.crown, height = f.height, clear = f.clear, step = max(crown, (height - clear) / 2) / 15, low = clear * p.fork;
  const List<Lobe>& lobes = f.lobes;
  Grown g;
  Nodes& n = g.n;
  Rng r = stream(seed, "limbs");
  // the trunk, or several
  List<int> starts;
  // (a number that nothing asks for any more: without it every limb of every tree would grow another way)
  r();
  for (int k = 0; k < p.stems; k++) {
    const int many = static_cast<int>(ceil(f.lead / step));
    int at = -1;
    for (int i = 0; i <= many; i++) {
      const double y = (double(i) / many) * f.lead * (k ? r.range(0.97, 1) : 1);
      at = n.add(stemAt(f, k, y), at, -1);
      if (y >= low || i == many) starts.push_back(at);
    }
  }
  // a limb to every lump, the nearest first; one goes from the trunk or parts from a limb already there, whichever is less wood
  using Ranked = std::pair<int, double>;
  List<Ranked> order;
  for (const Lobe& l : lobes) order.push_back({static_cast<int>(order.size()), long_({l.at[0], 0, l.at[2]}) + abs(l.at[1] - low) * 0.6});
  sort(order, [](const Ranked& a, const Ranked& b) { return a.second - b.second; });
  const double upright = cos(p.angle * RAD);
  const int first = n.count();
  for (const Ranked& o : order) {
    const P3& to = lobes[o.first].at;
    int best = starts[0];
    double least = INF;
    const auto tries = [&](int q, bool limb) {
      const P3 d = less(to, n.at(q)), go = unit(d);
      const double c = limb ? dot(go, n.way(q)) : go[1], w = limb ? 0.82 : upright, cost = long_(d) * (1 + abs(c - w) * 1.3) + n.far[q] * p.share;
      if (cost < least && (!limb || c > 0.3)) least = cost, best = q;
    };
    for (const int q : starts) tries(q, false);
    for (int q = first; q < n.count(); q++) tries(q, true);
    if (long_(less(to, n.at(best))) > step * 0.6) reach(n, best, to, p.arch, p.crook, step, o.first, r);
  }
  // twigs: places that want one, over the skins of the lumps; each draws the nearest wood towards it until it is reached
  List<P3> pulls, outs;
  const P3 middle = f.axis(height * 0.6), heart{middle[0], lerp(clear, height, 0.3), middle[2]};
  double all = 0;
  for (const Lobe& l : lobes) all += l.wide * (l.wide + 2 * l.high);
  Rng q = stream(seed, "twigs");
  const Gradient3 knob = noise3(hash(seed, "knobs"));
  for (std::size_t i = 0; i < lobes.size(); i++) {
    const Lobe& l = lobes[i];
    const double size = l.wide * (l.wide + 2 * l.high);
    const int many = static_cast<int>(max(6, round((p.twigs * 1.75 * size) / all)));
    const double turn = q() * TAU, share = (size * 4.18879) / many;
    for (int k = 0; k < many; k++) {
      const double h = 1 - (2 * (k + 0.5)) / many, w = sqrt(1 - h * h), a = turn + k * GOLDEN + q.range(-0.3, 0.3);
      const P3 d{cos(a) * w, h, sin(a) * w};
      const double in = clamp(q.range(0.8, 0.92) + 0.2 * knob(d[0] * 2.1 + i * 7.0, d[1] * 2.1, d[2] * 2.1), 0.6, 1);
      const double drop = q();
      const P3 at{l.at[0] + d[0] * l.wide * in, l.at[1] + d[1] * l.high * in, l.at[2] + d[2] * l.wide * in}, away = unit(less(at, heart)), face = unit({d[0] / l.wide, d[1] / l.high, d[2] / l.wide});
      // (a bough bears its leaves on top and round its rim: from below one looks into it)
      if (dot(face, away) < -0.45 || (d[1] < -0.3 && drop < 0.8)) continue;
      if (some(lobes, [&](const Lobe& o) { return &o != &l && outOf(o, at) < 0.72; })) continue;
      g.skin += share, pulls.push_back(at), outs.push_back(unit(plus(times(face, 0.85), away, 0.35)));
    }
  }
  const std::size_t A = pulls.size();
  List<int> near(A, -1);
  List<double> d2(A, INF);
  Bytes alive(A, 1);
  const double kill = step * 1.25 * step * 1.25, inert = 0.55;
  Rng jit = stream(seed, "jitter");
  const auto see = [&](int k) {
    const double x = n.x[k], y = n.y[k], z = n.z[k];
    for (std::size_t a = 0; a < A; a++) if (alive[a]) {
      const double dx = pulls[a][0] - x, dy = pulls[a][1] - y, dz = pulls[a][2] - z, d = dx * dx + dy * dy + dz * dz;
      if (d < d2[a]) d2[a] = d, near[a] = k;
    }
  };
  for (const int k : starts) if (n.y[k] > clear) see(k);
  for (int k = first; k < n.count(); k++) see(k);
  std::unordered_map<int, int> kids;
  for (int turn = 0; turn < 60 && n.count() < 3600; turn++) {
    // (which nodes are pulled at, in the order they were found, and which way all that pulls at each does together)
    struct Head { int node; P3 pull; };
    List<Head> heads;
    List<int> place(n.x.size(), -1);
    for (std::size_t a = 0; a < A; a++) if (alive[a] && near[a] >= 0) {
      if (d2[a] < kill) { alive[a] = 0; continue; }
      const int k = near[a];
      const double d = 1 / sqrt(d2[a]);
      if (place[k] < 0) place[k] = static_cast<int>(heads.size()), heads.push_back({k, {0, 0, 0}});
      P3& h = heads[place[k]].pull;
      h[0] += (pulls[a][0] - n.x[k]) * d, h[1] += (pulls[a][1] - n.y[k]) * d, h[2] += (pulls[a][2] - n.z[k]) * d;
    }
    if (heads.empty()) break;
    List<int> news;
    for (const Head& h : heads) {
      const int k = h.node;
      int& had = kids[k];
      // (pulled two ways alike a bud would sprout for ever on the spot: it gives up, and what it pulled at takes its place as it is)
      if (had > 3) {
        for (std::size_t a = 0; a < A; a++) if (near[a] == k) alive[a] = 0;
        continue;
      }
      const double on = inert * (had++ ? 0.2 : 1);
      const P3 sways{jit.range(-1, 1), jit.range(-1, 1) + p.rise * 3, jit.range(-1, 1)}, go = unit(plus(plus(unit(h.pull), n.way(k), on), sways, 0.12 + 0.3 * p.crook));
      news.push_back(n.add(plus(n.at(k), go, step), k, n.bough[k] < 0 ? k : n.bough[k]));
    }
    for (const int k : news) see(k);
  }
  for (int pass = 0; pass < 2; pass++) for (int k = n.count() - 1; k > first; k--) {
    // (the corners the growing left are drawn out, all but those a crooked tree keeps)
    const int u = n.up[k], w = u < 0 ? -1 : n.up[u];
    if (w < 0 || n.bough[u] < 0) continue;
    const double t = 0.32 * (1 - 0.6 * p.crook);
    for (List<double>* c : {&n.x, &n.y, &n.z}) (*c)[u] += (((*c)[k] + (*c)[w]) / 2 - (*c)[u]) * t;
  }
  for (std::size_t a = 0; a < A; a++) if (near[a] >= 0) g.buds.push_back({.at = pulls[a], .out = outs[a], .node = near[a], .long_ = p.leaf});
  if (p.strands == 0) return g;
  // hanging twigs: from the outermost buds, out a little and then straight down
  g.thin = n.count();
  List<Ranked> outer;
  for (const Bud& b : g.buds) {
    const int i = static_cast<int>(outer.size());
    outer.push_back({i, long_({b.at[0], 0, b.at[2]}) + roll2(seed, i, 5) * crown * 0.9});
  }
  sort(outer, [](const Ranked& a, const Ranked& b) { return b.second - a.second; });
  outer = slice(outer, 0, static_cast<int>(p.strands));
  Bytes taken(g.buds.size(), 0);
  List<Bud> hung;
  Rng s = stream(seed, "strands");
  for (const Ranked& o : outer) {
    const Bud& b = g.buds[o.first];
    taken[o.first] = 1;
    const P3 flat = unit({b.out[0] + 1e-6, 0, b.out[2]});
    const double most = b.at[1] - height * 0.035 * s.range(0.8, 2.6);
    const double drop = min(most, height * p.hang * s.range(0.6, 1.15));
    if (drop < p.leaf * 0.7) { hung.push_back(b); continue; }
    const int many = static_cast<int>(max(2, round(drop / (p.leaf * 0.85)))), bough = n.bough[b.node];
    int at = n.add(b.at, b.node, bough);
    const double go = s.range(0.1, 0.26) * min(drop, 3);
    const double waves = s() * TAU;
    for (int k = 1; k <= many; k++) {
      const double t = double(k) / many;
      const P3 was = n.at(at), to{b.at[0] + flat[0] * go * sqrt(t) + sin(waves + t * 4) * 0.05, b.at[1] - drop * t * (0.55 + 0.45 * t), b.at[2] + flat[2] * go * sqrt(t) + cos(waves + t * 4) * 0.05};
      at = n.add(to, at, bough);
      hung.push_back({.at = was, .out = unit({flat[0], 0.25, flat[2]}), .node = at, .way = unit(less(to, was)), .long_ = p.leaf * 1.25});
      g.skin += p.leaf * p.leaf * 0.4;
    }
  }
  List<Bud> buds;
  for (std::size_t i = 0; i < g.buds.size(); i++) if (!taken[i]) buds.push_back(g.buds[i]);
  append(buds, hung);
  g.buds = std::move(buds);
  return g;
}

/** A straight trunk with boughs in rings, each carrying sprays to both sides of it. */
Grown tiers(const Frame& f) {
  const Numbers& p = f.p;
  const double crown = f.crown, height = f.height, clear = f.clear, many = max(6, p.tiers), top = height - p.leaf * 0.35;
  const int up = static_cast<int>(ceil(height / 0.8));
  Grown g;
  Nodes& n = g.n;
  Rng r = stream(f.seed, "tiers");
  List<int> trunk;
  for (int i = 0; i <= up; i++) trunk.push_back(n.add(f.axis((double(i) / up) * top), i - 1, -1));
  int bough = 0;
  for (int i = 0; i < many; i++) {
    const double t0 = (i + 0.5) / many;
    const int count = static_cast<int>(max(3, round(p.each * lerp(1.3, 0.6, t0) + r.range(-0.6, 0.6))));
    const double turn = i * GOLDEN + r() * 0.6;
    for (int k = 0; k < count; k++) {
      const double t = clamp(t0 + r.range(-0.55, 0.55) / many);
      const double wide = max(crown * 0.06, crown * f.outline(t) * (1 - (p.leaf * (p.about != 0 ? 0.45 : 0.3)) / crown)) * r.range(1 - p.jag * 1.6, 1);
      const double yt = lerp(clear, height, t), rise = 1 / tan(clamp(lerp(p.base, p.top, pow(t, 0.8)) + r.range(-6, 6), 9, 171) * RAD), net = rise - p.sag + p.lift;
      // (the outline is where a bough ends; where it leaves the trunk goes by how it climbs)
      const double y0 = clamp(yt - max(0, net) * wide, clear * (net > 1 ? 0.55 : 0.9), height * 0.97);
      const double a = turn + (double(k) / count) * TAU + r.range(-0.2, 0.2);
      const double bow = r.range(-0.15, 0.15);
      const P3 o = f.axis(y0);
      const int steps = static_cast<int>(max(3, min(9, round((wide * (1 + max(0, net))) / 0.55))));
      int at = trunk[static_cast<int>(clamp(round((y0 / top) * up), 1, up))];
      List<P3> line;
      const double room = min(1, (height * 0.99 - y0) / max(0.01, net * wide));
      double total = 0;
      for (int j = 0; j <= steps; j++) {
        const double s = double(j) / steps, b = a + bow * s * s, climb = (rise * s - p.sag * s * s + p.lift * s * s * s) * wide * (net > 0 ? room : 1);
        line.push_back({o[0] + cos(b) * wide * s, y0 + climb, o[2] + sin(b) * wide * s});
        if (j) at = n.add(line[j], at, bough), total += long_(less(line[j], line[j - 1]));
      }
      const int from = n.count() - steps;
      bough++;
      if (p.about != 0) {
        // round about the bough's outer part, as on a twig of any broad tree
        const int spots = static_cast<int>(max(1, round((total * (1 - p.bare)) / (p.leaf * 0.5))));
        for (int q = 0; q < spots; q++) {
          const double s = p.bare + (1 - p.bare) * ((q + 0.7) / spots);
          const int j = static_cast<int>(min(steps - 1, floor(s * steps)));
          const P3 go = unit(less(line[j + 1], line[j])), c = mixed(line[j], line[j + 1], s * steps - j), side = swung(square({0, 1, 0}, go), go, q * GOLDEN + k), flat = unit({c[0] - o[0] + 1e-6, 0, c[2] - o[2]});
          g.buds.push_back({.at = plus(c, side, p.leaf * 0.12), .out = unit({flat[0] + side[0] * 0.5, 0.35 + side[1] * 0.4, flat[2] + side[2] * 0.5}), .node = from + j, .way = unit(plus(go, side, 0.55)), .long_ = p.leaf});
          g.skin += p.leaf * p.leaf * 0.5;
        }
        continue;
      }
      const int spots = static_cast<int>(max(1, round((total * (1 - p.bare)) / (p.leaf * 0.42))));
      for (int q = 0; q <= spots; q++) {
        const double s = p.bare + (1 - p.bare) * (double(q) / spots);
        const int j = static_cast<int>(min(steps - 1, floor(s * steps))), node = from + j;
        const P3 go = unit(less(line[j + 1], line[j])), c = mixed(line[j], line[j + 1], s * steps - j), flat = square({0, 1, 0}, go), over = unit({go[0], 0.9, go[2]}), left = unit({go[2], 0, -go[0]});
        const double size = clamp(total * (1 - s) * p.spray * 1.4 + p.leaf * 0.55, p.leaf * 0.5, p.leaf * 1.35);
        if (q == spots) g.buds.push_back({.at = c, .out = over, .node = node, .way = go, .face = flat, .long_ = size * 1.1});
        else for (const int side : {-1, 1}) {
          const P3 w = unit(plus(plus(times(go, 0.62), left, side * 0.8), {0, 1, 0}, -p.hangs * r.range(0.6, 1.3))), roof = unit(plus(square(flat, w), left, side * p.hangs * 0.5));
          g.buds.push_back({.at = c, .out = unit({over[0] + left[0] * side * 0.4, over[1], over[2] + left[2] * side * 0.4}), .node = node, .way = w, .face = roof, .long_ = size * r.range(0.8, 1.15)});
        }
      }
      g.skin += wide * wide * 0.5;
    }
  }
  return g;
}

/** A tree that forks and forks again, and holds its tufts up side by side: grown back from the tufts to the trunk. */
Grown forks(const Frame& f) {
  const Numbers& p = f.p;
  const double height = f.height, clear = f.clear;
  Grown g;
  Nodes& n = g.n;
  Rng r = stream(f.seed, "forks");
  const int many = static_cast<int>(ceil(clear / 0.4));
  int at = -1;
  for (int i = 0; i <= many; i++) at = n.add(f.axis((double(i) / many) * clear), at, -1);
  const P3 top = n.at(at);
  const double rim = f.crown - p.leaf * 0.7, whole = 1 + ceil(p.twigs);
  List<P3> tips, out;
  List<int> all;
  for (int k = 0; k < p.twigs; k++) {
    const double w = sqrt((k + 0.5) / p.twigs), a = k * GOLDEN + r.range(-0.15, 0.15), u = w * w;
    tips.push_back({top[0] + cos(a) * w * rim, height - p.leaf * 0.75 - u * u * (height - clear) * 0.42 - r() * 0.15, top[2] + sin(a) * w * rim}), out.push_back(unit({cos(a) * w * 0.9, 1.05 - w * 0.55, sin(a) * w * 0.9})), all.push_back(k);
  }
  const auto apart = [&](int a, int b) { return long_(less(tips[a], tips[b])); };
  const auto grow = [&](const auto& grow, int from, const List<int>& of, int order, int bough) -> void {
    if (of.size() == 1) {
      const int tip = of[0], end = reach(n, from, tips[tip], -0.35, p.crook, 0.35, bough, r);
      for (int k = 0; k < 2; k++) g.buds.push_back({.at = tips[tip], .out = out[tip], .node = end, .way = out[tip], .long_ = p.leaf});
      return;
    }
    // two parts, or three at the first fork, by the two (or three) farthest apart
    const std::size_t parts = order == 0 ? 4 : of.size() > 5 && r.chance(0.3) ? 3 : 2;
    List<int> heads{of[static_cast<std::size_t>(floor(r() * double(of.size())))]};
    const auto off = [&](int i) { double d = INF; for (const int h : heads) d = min(d, apart(i, h)); return d; };
    while (heads.size() < parts) {
      int b = of[0];
      for (const int i : of) if (off(i) > off(b)) b = i;
      heads.push_back(b);
    }
    List<List<int>> sets(parts);
    for (const int i : of) {
      std::size_t b = 0;
      for (std::size_t q = 0; q < parts; q++) if (apart(i, heads[q]) < apart(i, heads[b])) b = q;
      sets[b].push_back(i);
    }
    for (std::size_t q = 0; q < parts; q++) {
      const List<int>& set = sets[q];
      if (set.empty()) continue;
      P3 sum{0, 0, 0};
      for (const int i : set) sum = plus(sum, tips[i]);
      const P3 mid = times(sum, 1 / double(set.size()));
      const double t = 1 - pow(double(set.size()) / whole, 0.42);
      const P3 to{lerp(top[0], mid[0], pow(t, 0.85)), lerp(top[1], mid[1], t), lerp(top[2], mid[2], pow(t, 0.85))};
      const int b = order == 0 ? static_cast<int>(q) : bough;
      grow(grow, set.size() > 1 && long_(less(to, n.at(from))) > 0.25 ? reach(n, from, to, -0.25, p.crook, 0.4, b, r) : from, set, order + 1, b);
    }
  };
  grow(grow, at, all, 0, 0);
  g.skin = TAU * rim * rim * 0.7;
  return g;
}

/** What is left of a tree: a pole and the stubs of its boughs. */
Grown stubs(const Frame& f) {
  const Numbers& p = f.p;
  const double crown = f.crown, height = f.height, clear = f.clear;
  Grown g;
  Nodes& n = g.n;
  Rng r = stream(f.seed, "stubs");
  const int many = static_cast<int>(ceil(height / 0.5));
  List<int> trunk;
  for (int i = 0; i <= many; i++) trunk.push_back(n.add(f.axis((double(i) / many) * height), i - 1, -1));
  for (int k = 0; k < p.stubs; k++) {
    const double t = (k + r()) / p.stubs;
    const int from = trunk[static_cast<int>(round(lerp(clear, height * 0.94, t) / height * many))];
    const double a = k * GOLDEN + r.range(-0.5, 0.5);
    const double far = crown * lerp(1, 0.4, t) * (k == 0 ? 1 : r.range(0.25, 1));
    const double tilt = 1 / tan(clamp(lerp(p.base, p.top, t) + r.range(-14, 14), 15, 165) * RAD);
    const P3 c = n.at(from);
    const int end = reach(n, from, {c[0] + cos(a) * far, min(c[1] + far * tilt, height * 0.98), c[2] + sin(a) * far}, p.arch, p.crook, 0.35, k, r);
    if (r.chance(0.5) && far > crown * 0.4) {
      const int before = n.up[n.up[end]], mid = before >= 0 ? before : end;
      const P3 q = n.at(mid);
      const double off = r.range(0.5, 1);
      const double b = a + off * (r.chance(0.5) ? 1 : -1);
      reach(n, mid, {q[0] + cos(b) * far * 0.4, q[1] + far * r.range(0, 0.35), q[2] + sin(b) * far * 0.4}, 0, p.crook, 0.35, k, r);
    }
  }
  return g;
}

/** Things in such an order that the first so many of them are always spread over all of it. */
List<Site> spread(const List<Site>& all, uint32_t seed) {
  const int n = static_cast<int>(all.size());
  List<Site> out;
  out.reserve(all.size());
  if (n > 1500) {
    List<std::pair<int, double>> order;
    for (int i = 0; i < n; i++) order.push_back({i, roll2(seed, i, 0)});
    sort(order, [](const auto& a, const auto& b) { return a.second - b.second; });
    for (const auto& o : order) out.push_back(all[o.first]);
    return out;
  }
  List<double> far(all.size(), 1e9);
  for (int k = 0, at = static_cast<int>(floor(roll2(seed, 0, 1) * n)); k < n; k++) {
    out.push_back(all[at]), far[at] = -1;
    const P3& p = all[at].at;
    int best = -1;
    double d = -1;
    for (int i = 0; i < n; i++) {
      if (far[i] < 0) continue;
      const P3& o = all[i].at;
      const double x = o[0] - p[0], y = o[1] - p[1], z = o[2] - p[2], q = x * x + y * y + z * z;
      if (q < far[i]) far[i] = q;
      if (far[i] > d) d = far[i], best = i;
    }
    at = best;
  }
  return out;
}

Tree tree(const Species& s, int variant) {
  Tree t{frameOf(s, variant)};
  const Numbers& p = t.p;
  const double trunk = t.trunk, height = t.height, clear = t.clear, crown = t.crown;
  const bool tiered = s.form == "tiers", crowned = s.form == "boughs" || s.form == "forks";
  Grown g = (s.form == "boughs" ? boughs : tiered ? tiers : s.form == "forks" ? forks : stubs)(t);
  const Nodes& n = g.n;
  const List<Bud>& buds = g.buds;
  const int N = n.count(), thin = g.thin;
  // wood as thick as what it carries asks: a limb's section is what its boughs' come to
  List<double> flow(N, 0), &r = t.r;
  List<List<int>> kids(N);
  Bytes gone(N, 0);
  r.resize(N);
  for (const Bud& b : buds) flow[b.node] += b.node < thin ? 1 : 0.15;
  for (int i = N - 1; i >= 0; i--) {
    if (flow[i] == 0) flow[i] = 0.5;
    if (n.up[i] >= 0) flow[n.up[i]] += flow[i], kids[n.up[i]].push_back(i);
  }
  double all = flow[0];
  if (p.stems > 1) {
    all = 0;
    for (int i = 0; i < N; i++) all += n.up[i] < 0 ? flow[i] : 0;
    all *= 0.7;
  }
  for (int i = 0; i < N; i++) {
    const double y = n.y[i];
    const int u = n.up[i];
    if (crowned) r[i] = trunk * pow(min(1, flow[i] / all), 1 / p.pipe) * (n.bough[i] < 0 ? taper(t, y) : 0.92);
    else if (n.bough[i] < 0) r[i] = trunk * taper(t, y);
    else {
      // (a bough of a pole: by how long it is from here to its end)
      double d = 0;
      for (int end = i; !kids[end].empty(); end = kids[end][0]) d += long_(less(n.at(kids[end][0]), n.at(end)));
      r[i] = tiered ? min(r[u] * 0.75, 0.012 + d * 0.0105) : min(r[u] * 0.8, trunk * 0.09 + d * 0.05);
    }
    if (i >= thin) r[i] = min(r[i], 0.013);
    // (it has shoulders, and no steps, where limbs leave it)
    if (n.bough[i] < 0 && u >= 0) r[i] = max(r[i], (r[u] / bottled(p, n.y[u] / clear) - (y - n.y[u]) * 0.55) * bottled(p, y / clear));
  }
  // limbs: along the thickest wood from each parting to the end
  List<Limb> limbs;
  Rng cut = stream(t.seed, "broken");
  List<int> open;
  const auto carries = [&](int k) { return (n.bough[k] < 0 ? 1e6 : 0) + flow[k]; };
  for (int i = 0; i < N; i++) if (n.up[i] < 0) open.push_back(i);
  while (!open.empty()) {
    const int head = open.back();
    open.pop_back();
    if (gone[head]) continue;
    const bool root = n.up[head] < 0;
    Limb limb{root ? List<int>{head} : List<int>{n.up[head], head}, p.snapped > 0.1 && root, root};
    for (int at = head; !kids[at].empty();) {
      // (a hanging twig is no end of the bough it hangs from: a bough does not turn so sharply)
      int next = -1;
      for (const int k : kids[at]) if ((head >= thin || k < thin) && (next < 0 || carries(k) > carries(next))) next = k;
      for (const int k : kids[at]) if (k != next) open.push_back(k);
      if (next < 0) break;
      limb.nodes.push_back(at = next);
    }
    if (p.broken != 0 && !root && limb.nodes.size() > 3 && cut.chance(p.broken)) {
      const std::size_t keep = static_cast<std::size_t>(max(2, floor(double(limb.nodes.size()) * cut.range(0.3, 0.8))));
      for (std::size_t k = keep; k < limb.nodes.size(); k++) gone[limb.nodes[k]] = 1;
      limb.nodes.resize(keep), limb.broken = true;
    }
    limbs.push_back(std::move(limb));
  }
  for (int i = 0; i < N; i++) if (n.up[i] >= 0 && gone[n.up[i]]) gone[i] = 1;
  t.limbs = filter(limbs, [&](const Limb& l) { return !gone[l.nodes[1]]; });
  sort(t.limbs, [&](const Limb& a, const Limb& b) { return a.root != b.root ? double(b.root) - double(a.root) : r[b.nodes[1]] - r[a.nodes[1]]; });
  // how far a gale moves each part: the trunk as a rod that bends, a limb by how long and thin it is
  const double most = height * 0.105;
  List<double> &sway = t.sway, &phase = t.phase;
  sway.resize(N), phase.resize(N);
  for (int i = 0; i < N; i++) {
    const int u = n.up[i];
    const double h = n.y[i] / height;
    if (u < 0 || n.bough[i] < 0) sway[i] = h * h * height * 0.03 * p.whip * clamp(0.03 / s.girth, 0.3, 1.5);
    // (what hangs is moved by its foot, and swings in one piece)
    else sway[i] = sway[u] + long_(less(n.at(i), n.at(u))) * (i >= thin ? 0.016 : 0.085) * p.whip * clamp(0.05 / r[i], 0.15, 1.5);
    sway[i] = min(sway[i], most), phase[i] = n.bough[i] < 0 ? 0.5 : mod(n.bough[i] * 0.381966 + 0.5, 1);
  }
  List<Site> sites;
  if (s.leaf != "bare") for (const Bud& b : buds) {
    const P3 way = b.way ? *b.way : unit(plus(plus(unit(less(b.at, n.at(b.node))), n.way(b.node), 0.4), b.out, 0.5)), axis = t.axis(b.at[1]);
    const double h = clamp((b.at[1] - clear) / max(height - clear, 1e-6));
    const double dark = t.lobes.empty() ? 0.75 * clamp(1 - long_({b.at[0] - axis[0], 0, b.at[2] - axis[2]}) / max(crown * t.outline(h), 0.3)) : depth(t.lobes, b.at);
    sites.push_back({.at = b.at, .way = way, .out = unit({b.out[0], b.out[1] + 0.3, b.out[2]}), .light = clamp(0.7 + 0.25 * b.out[1] + 0.2 * h - 0.6 * dark, 0.44, 1.12), .long_ = b.long_, .sway = sway[b.node], .phase = phase[b.node], .face = b.face});
  }
  t.sites = spread(sites, hash(t.seed, "order"));
  if (p.tuft != 0) for (std::size_t i = 0; i < buds.size(); i++) if (i % 2 == 0 || tiered) {
    const P3& at = buds[i].at;
    if (!some(t.lobes, [&](const Lobe& l) { return long_(less(l.at, at)) < l.wide * 0.8; })) t.lobes.push_back({at, crown * p.tuft, crown * p.tuft * p.flat});
  }
  // (as near as one number for the whole crown comes to what its leaves do)
  double full = 0, moved = 0;
  for (const Site& l : t.sites) {
    const double h2 = (l.at[1] / height) * (l.at[1] / height);
    full += h2 * h2, moved += l.sway * h2;
  }
  t.bends = min(full != 0 ? moved / full : sway[t.limbs[0].nodes.back()], most);
  t.x = n.x, t.y = n.y, t.z = n.z, t.up = n.up, t.skin = g.skin;
  return t;
}
}  // namespace
const Tree& treeOf(const Species& s, int variant) {
  static Once<std::pair<Str, int>, Tree> trees;
  return trees.of({s.id, variant}, [&] { return tree(s, variant); });
}

}  // namespace env::flora::trees
