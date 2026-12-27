#include "crown.h"
#include "../../maths.h"
#include "../../noise.h"
#include "../../rng.h"
#include "../seen.h"

namespace env::flora::trees {
namespace {
/** Three numbers from -1 to 1, a thing's own. */
P3 wild(uint32_t seed, int k, int of) { return {roll2(seed, k, of) * 2 - 1, roll2(seed, k, of + 1) * 2 - 1, roll2(seed, k, of + 2) * 2 - 1}; }
/** Light as a tint: warmer where it is bright, bluer where it is dim, more so in a painter's hand. */
P3 lit(double l, double hue = 0, double paint = 0) { return {l * (1 + hue + (l - 0.8) * (0.2 + paint * 0.12)), l, l * (1 - hue * 0.6 + (0.8 - l) * (0.45 + paint * 0.2))}; }
double swayOf(const Tree& t, double y) { return min(1, (y / t.height) * (y / t.height)) * t.bends; }
/** How far out of a lump a place `d` from its middle is: 1 at its skin. */
double beside(const P3& d, double wide, double high) { return long_({d[0] / wide, d[1] / high, d[2] / wide}); }

// ---- cards -----------------------------------------------------------------------------------------------
struct Hand {
  /** How far a card may turn from the way its site faces, 0 to 1, and how wide it is beside its length. */
  double loose = 1, wide = 1;
  /** How much of a painter's colour is in its light and shade, 0 or 1; how dim it is at its foot. */
  double paint = 0, deep = 0.8;
};
/** A flat card seen from its edge is a line of leaves like a needle: folded over its diagonal it never is one, and with each corner facing a little its own way the light goes round it as round a bunch of leaves. */
void cupped(Sink& to, int from, const P3& face, const P3& side, const P3& up, double deep) {
  for (int i = 0; i < 4; i++) {
    const double a = i % 2 ? 0.45 : -0.45, b = i > 1 ? 0.4 : -0.3, back = i % 3 ? 0 : -deep;
    double* const pos = &to.pos[(from + i) * 3];
    double* const nor = &to.nor[(from + i) * 3];
    const P3 n = unit({nor[0] + side[0] * a + up[0] * b, nor[1] + side[1] * a + up[1] * b, nor[2] + side[2] * a + up[2] * b});
    for (int c = 0; c < 3; c++) pos[c] += face[c] * back, nor[c] = n[c];
  }
}
/** Dim where it leaves the twig and light at its tip: what tells one spray from the next. And every other picture is turned over, so that no two beside each other are the same. */
void shaded(Sink& to, int from, double foot, double tip, bool turned) {
  for (int i = from; i < to.count(); i++) {
    const double l = to.uv[i * 2 + 1] < 0.4 ? foot : tip;
    for (int c = i * 3; c < i * 3 + 3; c++) to.col[c] *= l;
    if (turned) to.uv[i * 2] = 1 - to.uv[i * 2];
  }
}
/** A card's foot moved so that it does not reach out of the crown, or into the ground: large cards make no larger tree. */
void within(const Tree& t, P3& foot, const P3& up, const P3& side, double size, double wide) {
  const double x = foot[0] + up[0] * size, z = foot[2] + up[2] * size, far = either(sqrt(x * x + z * z), 1), out = far + (abs(side[0] * x + side[2] * z) / far) * wide * 0.5 - t.crown * 1.02, tall = abs(side[1]) * wide * 0.5;
  if (out > 0) foot[0] -= (x / far) * out, foot[2] -= (z / far) * out;
  foot[1] -= max(0, max(foot[1], foot[1] + up[1] * size) + tall - t.height * 1.01);
  foot[1] += max(0, t.height * 0.02 - min(foot[1], foot[1] + up[1] * size) + tall);
}
/** One card at a site, its picture's foot on the twig and its front out of the crown, so that the eye outside meets fronts. */
void spray(const Tree& t, Sink& to, const Site& s, int k, double size, const Hand& h) {
  const uint32_t seed = t.seed;
  const P3 a = wild(seed, k, 11), b = wild(seed, k, 21), up = unit(s.face ? plus(s.way, a, 0.18) : plus(plus(times(s.way, 0.8), s.out, 0.3), a, 0.75 * h.loose)), face0 = square(s.face ? plus(*s.face, b, 0.2) : plus(s.out, b, 1.05 * h.loose), up), face = dot(face0, s.out) < 0 ? times(face0, -1) : face0, side = cross(up, face);
  P3 foot = s.face ? s.at : plus(plus(s.at, b, size * 0.26), up, -size * 0.42);
  within(t, foot, up, side, size, size * h.wide);
  to.tint = lit(s.light * (0.93 + 0.14 * roll2(seed, k, 5)), (roll2(seed, k, 6) - 0.5) * 0.12, h.paint);
  const int at = to.count();
  to.card(foot, up, side, size, size * h.wide, unit(plus(s.out, face, 0.2)), 0, P3{s.sway, size * 0.02, s.phase}, P3{s.sway * 1.05, size * 0.07, s.phase});
  cupped(to, at, face, side, up, size * (s.face ? 0.06 : 0.17));
  shaded(to, at, h.deep, 1.06, roll2(seed, k, 7) < 0.5);
}
/** A card that starts from its site's twig and goes one way from there, its face as far to the light as that allows. */
void fan(const Tree& t, Sink& to, const Site& s, int k, double size, const P3& way, bool inner) {
  const P3 b = wild(t.seed, k, 21), face0 = square(plus(s.out, b, 0.75), way), face = dot(face0, s.out) < 0 ? times(face0, -1) : face0, side = cross(way, face);
  P3 foot = plus(plus(plus(s.at, way, -size * 0.22), b, size * 0.08), s.out, inner ? -size * 0.9 : 0);
  within(t, foot, way, side, size, size);
  to.tint = lit(s.light * (inner ? 0.74 : 1) * lerp(0.9, 1.1, roll2(t.seed, k, 5)), (roll2(t.seed, k, 6) - 0.5) * 0.14);
  const int at = to.count();
  to.card(foot, way, side, size, size, unit(plus(s.out, face, 0.2)), 0, P3{s.sway, size * 0.02, s.phase}, P3{s.sway * 1.05, size * 0.07, s.phase});
  cupped(to, at, face, side, way, size * 0.17);
  shaded(to, at, 0.8, 1.08, roll2(t.seed, k, 7) < 0.5);
}
}  // namespace
void sprays(const Tree& t, Sink& to, int many, const Look& look, double most) {
  const int n = static_cast<int>(t.sites.size());
  const Numbers& p = t.p;
  const uint32_t seed = t.seed;
  if (!n) return;
  const bool hangs = p.hang > 0.3, about = p.about > 0, faced = t.sites[0].face.has_value();
  Hand h{.wide = faced ? 0.8 : hangs ? 0.44 : 1};
  if (faced) {
    const int use = min(n, many);
    const double grow = sqrt(double(n) / use);
    for (int k = 0; k < use; k++) spray(t, to, t.sites[k], k, t.sites[k].long_ * grow * (1 + 0.15 * look.chunk), h);
    return;
  }
  const double size = p.leaf * (1 + 0.3 * look.chunk), want = round((t.skin * p.full * 2.9) / (size * size)), use = min(want, many), grown = min(size * sqrt(want / use), t.crown * most);
  // (large ones lie in the plates of a crown that has plates, or they would fill the sky between them)
  const bool level = p.flat < 0.45 && grown > size * 1.25;
  if (level) h.loose = 0.45;
  for (int k = 0; k < use; k++) {
    const Site& s = t.sites[k % n];
    const int ring = k / n;
    const double a = ring * GOLDEN + roll2(seed, k % n, 44) * TAU, long_ = grown * lerp(0.78, 1.18, roll2(seed, k, 9));
    // (what hangs from the top of a weeping crown first lies over it: else its limbs would show bare up there)
    const double over = hangs ? 1.6 * smooth(0.62, 0.95, s.at[1] / t.height) : 0;
    if (level || hangs || about) {
      Site one = s;
      if (over != 0) one.way = unit(plus(s.way, {s.out[0], 0.75, s.out[2]}, over));
      else if (level) one.way = unit({s.way[0] + s.out[0] * 0.5, s.way[1] * 0.2, s.way[2] + s.out[2] * 0.5});
      spray(t, to, one, k, long_, h);
      continue;
    }
    // every seventh stays behind in the shade, where the eye looks into the crown
    const bool inner = k % 7 == 6 && p.airy < 0.7;
    const double wide = ring ? lerp(0.55, 1.5, roll2(seed, k, 45)) : 0.2;
    const P3 one = square({cos(a), 0.2, sin(a)}, s.way), other = cross(s.way, one), way = unit(plus(plus(plus(times(s.way, 0.7), s.out, 0.25), one, wide * cos(a)), other, wide * sin(a)));
    fan(t, to, s, k, long_, way, inner);
  }
}
void brush(const Tree& t, Sink& to, int many) {
  const int use = min(static_cast<int>(t.sites.size()), many);
  const double size = min(t.crown * 0.5, t.p.leaf * 2.8, max(t.p.leaf * 1.4, sqrt((t.skin * 2) / use)));
  for (int k = 0; k < use; k++) {
    Site s = t.sites[k];
    s.at = plus(plus(s.at, s.way, -size * 0.35), s.out, -size * 0.36), s.way = unit(plus(s.way, s.out, 0.6)), s.light = 0.6;
    spray(t, to, s, k + 5000, size * lerp(0.8, 1.2, roll2(t.seed, k, 13)), {.loose = 0.4, .wide = 0.9});
  }
}
void shingles(const Tree& t, Sink& to, int many, double paint) {
  const double low = t.skirts[0].hem, round_ = sqrt(double(many)) * 0.57;
  const int rings = static_cast<int>(max(4, floor(many / round_)));
  const double step = (t.height * 0.96 - low) / rings;
  const uint32_t seed = hash(t.seed, "shingles");
  for (int q = 0, k = 0; q < rings; q++) {
    const double h = double(q) / rings, y = lerp(low, t.height * 0.96, h), wide = t.crown * max(0.05, t.outline(max(t.p.wide, h)));
    const int n = static_cast<int>(min(many - k, round(round_ * lerp(1.27, 0.73, h))));
    for (int i = 0; i < n; i++, k++) {
      const double a = ((i + 0.5 * roll2(seed, k, 1)) / n) * TAU + q * GOLDEN, far = wide * lerp(0.82, 1.1, roll2(seed, k, 2)), hem = y + (roll2(seed, k, 3) - 0.5) * wide * 0.36, top = min(t.height, hem + max(far * lerp(0.45, 1.5, h), step * 1.6));
      const P3 out{cos(a), 0, sin(a)}, high = t.axis(top), foot = t.axis(hem), from = plus({high[0], top, high[2]}, out, far * 0.04), way = less({foot[0] + out[0] * far, hem, foot[2] + out[2] * far}, from), up = unit(way), side = cross(up, square({out[0], 0.8, out[2]}, up));
      const double size = long_(way);
      to.tint = lit((0.6 + 0.36 * h) * lerp(0.88, 1.1, roll2(seed, k, 4)), (roll2(seed, k, 5) - 0.5) * 0.12, paint);
      const int at = to.count();
      to.card(from, up, side, size, min(size * 1.1, (far * TAU * lerp(1.4, 1, t.p.airy)) / n), unit({out[0], 0.6, out[2]}), 0, P3{swayOf(t, top), 0, 0.5}, P3{swayOf(t, hem), size * 0.03, roll2(seed, q, 6)});
      shaded(to, at, 0.72, 1.06, roll2(seed, k, 7) < 0.5);
    }
  }
}
void roofs(const Tree& t, Sink& to, int many, const Look& look) {
  const Numbers& p = t.p;
  const uint32_t seed = hash(t.seed, "roofs");
  List<const Limb*> all;
  for (const Limb& l : t.limbs) if (!l.root) all.push_back(&l);
  sort(all, [&](const Limb* a, const Limb* b) { return t.y[a->nodes[0]] - t.y[b->nodes[0]]; });
  const int count = static_cast<int>(all.size()), use = min(count, (many + 1) / 2);
  const double grown = pow(double(count) / use, 0.6);
  for (int k = 0; k < use; k++) {
    const List<int>& n = all[static_cast<std::size_t>(floor(((k + 0.5) * count) / use))]->nodes;
    const auto at = [&](int i) { return P3{t.x[i], t.y[i], t.z[i]}; };
    const P3 foot = at(n[0]), end = at(n.back()), go = unit(less(end, foot));
    // (its needles reach out past the wood, and its picture is bare where the twig begins: that is put behind the trunk)
    const double far = long_(less(end, foot)), size = (far + p.leaf * 0.45) * 1.16, h = clamp((end[1] - t.clear) / (t.height - t.clear)), wide = min(size * 1.4, (p.leaf * 0.95 + far * p.spray * 0.4) * (1 + 0.15 * look.chunk) * grown);
    const P3 from = plus(plus(end, go, p.leaf * 0.45 - size), less(at(n[n.size() / 2]), mixed(foot, end, 0.5)), 1.2), left = unit({go[2], 0, -go[0]});
    for (const int side : {-1, 1}) {
      const P3 down = unit(plus(times(left, side), {0, 1, 0}, -(p.hangs + 0.25 * (grown - 1)) * lerp(0.8, 1.3, roll2(seed, k, side + 1)))), one = square(down, go), face = cross(one, go), out = unit({go[0] * 0.7, 1, go[2] * 0.7});
      to.tint = lit((0.62 + 0.34 * h) * lerp(0.86, 1.1, roll2(seed, k, side + 5)), (roll2(seed, k, side + 9) - 0.5) * 0.12);
      const int first = to.count();
      to.card(plus(from, one, wide * 0.4), go, dot(face, out) < 0 ? times(one, -1) : one, size, wide, out, 0, P3{swayOf(t, foot[1]), 0, t.phase[n[1]]}, P3{t.sway[n.back()], 0.04, t.phase[n[1]]});
      shaded(to, first, 0.62, 1.08, roll2(seed, k, side + 13) < 0.5);
    }
  }
}

// ---- masses ----------------------------------------------------------------------------------------------
List<Lobe> masses(const Tree& t, int many, double least) {
  // (flat lumps are gathered with those beside them and not with those above, or a cedar's plates would come out as a heap)
  const List<Lobe>& all = t.lobes;
  const double steep = 1 / clamp(t.p.flat * 1.4, 0.25, 1);
  const auto dist = [&](const P3& a, const P3& b) { return long_({a[0] - b[0], (a[1] - b[1]) * steep, a[2] - b[2]}); };
  const auto thick = [&](Lobe l) { l.high = max(l.high, l.wide * least); return l; };
  if (static_cast<int>(all.size()) <= many) return map(all, thick);
  // (each begins at the lump that is farthest from all those before)
  List<P3> heads{all[0].at};
  List<double> near = map(all, [&](const Lobe& l) { return dist(l.at, heads[0]); });
  while (static_cast<int>(heads.size()) < many) {
    heads.push_back(all[std::max_element(near.begin(), near.end()) - near.begin()].at);
    for (std::size_t i = 0; i < all.size(); i++) near[i] = min(near[i], dist(all[i].at, heads.back()));
  }
  List<List<const Lobe*>> sets;
  for (int pass = 0; pass < 4; pass++) {
    sets.assign(heads.size(), {});
    for (const Lobe& l : all) {
      std::size_t k = 0;
      double nearest = INF;
      for (std::size_t i = 0; i < heads.size(); i++) if (const double d = dist(l.at, heads[i]); d < nearest) nearest = d, k = i;
      sets[k].push_back(&l);
    }
    for (std::size_t i = 0; i < sets.size(); i++) if (!sets[i].empty()) {
      P3 sum{0, 0, 0};
      for (const Lobe* l : sets[i]) sum = plus(sum, l->at);
      heads[i] = times(sum, 1 / double(sets[i].size()));
    }
  }
  List<Lobe> out;
  for (const auto& set : sets) if (!set.empty()) {
    P3 lo{INF, INF, INF}, hi{-INF, -INF, -INF};
    for (const Lobe* l : set) for (int c = 0; c < 3; c++) {
      const double half = c == 1 ? l->high : l->wide;
      lo[c] = min(lo[c], l->at[c] - half), hi[c] = max(hi[c], l->at[c] + half);
    }
    out.push_back(thick({{(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2}, ((hi[0] - lo[0] + hi[2] - lo[2]) / 4) * 0.94, (hi[1] - lo[1]) / 2}));
  }
  return out;
}
List<Lobe> joined(const List<Lobe>& lumps, double near) {
  const auto reach = [](const Lobe& l, const P3& d) { return 1 / beside(d, l.wide, l.high); };
  return map(lumps, [&](const Lobe& l) -> Lobe {
    double gap = INF;
    for (const Lobe& o : lumps) {
      if (&o == &l || o.at[1] > l.at[1]) continue;
      const P3 d = less(l.at, o.at), u = unit(d);
      gap = min(gap, long_(d) / (reach(o, u) + reach(l, u) * 0.75));
    }
    const double k = gap == INF ? 1 : clamp(gap / near, 1, 1.35);
    if (k == 1) return l;
    return {{l.at[0], l.at[1] - l.high * (k - 1) * 0.7, l.at[2]}, l.wide * lerp(1, k, 0.5), l.high * k};
  });
}
namespace {
/** The ball of twenty faces has an edge at its top, which makes a flat roof of a lump: turned so that one of its corners is there. */
const mesh::Ball& peaked() {
  static const mesh::Ball turned{map(mesh::ball(0).ways, [](const P3& w) { return P3{w[0] * 0.850650808 - w[1] * 0.525731112, w[0] * 0.525731112 + w[1] * 0.850650808, w[2]}; }), mesh::ball(0).faces};
  return turned;
}
}  // namespace
void lump(const Tree& t, Sink& to, const Lobe& l, int cuts, const Lump& o) {
  const mesh::Ball& ball = cuts ? mesh::ball(cuts) : peaked();
  const int first = to.count();
  const Gradient3 f = noise3(o.seed);
  const List<P3> p = map(ball.ways, [&](const P3& w) {
    const double k = o.grow * (1 + o.rough * f(w[0] * 1.7 + 3, w[1] * 1.7, w[2] * 1.7));
    return P3{l.at[0] + w[0] * l.wide * k, l.at[1] + w[1] * l.high * k * (w[1] < 0 ? o.under : 1), l.at[2] + w[2] * l.wide * k};
  });
  List<P3> n(p.size(), P3{0, 0, 0});
  for (const auto& s : ball.faces) {
    const P3 g = cross(less(p[s[1]], p[s[0]]), less(p[s[2]], p[s[0]]));
    for (const int q : s) n[q] = plus(n[q], g);
  }
  const double phase = roll2(o.seed, 1, 2);
  for (std::size_t i = 0; i < p.size(); i++) to.vertex(p[i], unit(n[i]), {p[i][0] + p[i][2], p[i][1]}, o.tint(ball.ways[i], p[i]), P3{swayOf(t, p[i][1]), 0.02, phase});
  for (const auto& s : ball.faces) to.tri(first + s[0], first + s[1], first + s[2]);
}
void hull(const Tree& t, Sink& to, const List<Lobe>& lumps, const Hull& o) {
  const uint32_t seed = hash(t.seed, "hull");
  double all = 0;
  P3 from{}, half{};
  for (const Lobe& l : lumps) { const double v = l.wide * l.wide * l.high; all += v, from = plus(from, l.at, v); }
  from = times(from, 1 / all);
  for (const Lobe& l : lumps) half = {max(half[0], abs(l.at[0] - from[0]) + l.wide), max(half[1], abs(l.at[1] - from[1]) + l.high), max(half[2], abs(l.at[2] - from[2]) + l.wide)};
  const mesh::Ball& b = mesh::ball(o.cuts);
  const int n = static_cast<int>(b.ways.size()), first = static_cast<int>(to.count());
  const double loose = o.cuts > 2 ? 0.1 : o.cuts > 1 ? 0.18 : 0.3, phase = roll2(seed, 1, 2);
  List<P3> ways, nor(n, P3{});
  Doubles far(n), beside(n), many(n);
  for (int i = 0; i < n; i++) {
    const P3 w = unit(plus(b.ways[i], wild(seed, i, 3), loose * 0.5)), d{w[0] * half[0], w[1] * half[1], w[2] * half[2]};
    ways.push_back(d);
    for (const Lobe& l : lumps) {
      const P3 g{d[0] / l.wide, d[1] / l.high, d[2] / l.wide}, h{(from[0] - l.at[0]) / l.wide, (from[1] - l.at[1]) / l.high, (from[2] - l.at[2]) / l.wide};
      const double a = dot(g, g), c = dot(g, h), left = c * c - a * (dot(h, h) - 1);
      if (left > 0) far[i] = max(far[i], (sqrt(left) - c) / a);
    }
    far[i] = max(far[i], 0.3);
  }
  // (between two lumps it does not go down to where they meet: leaves bridge that)
  for (const auto& f : b.faces) for (int e = 0; e < 3; e++) { const int p = f[e], q = f[(e + 1) % 3]; beside[p] += far[q], beside[q] += far[p], many[p]++, many[q]++; }
  List<P3> at;
  for (int i = 0; i < n; i++) at.push_back(plus(from, ways[i], lerp(far[i], beside[i] / many[i], 0.35) * (1 + (roll2(seed, i, 7) - 0.5) * 2 * o.rough)));
  double low = INF;
  for (const P3& p : at) low = min(low, p[1]);
  if (o.hangs != 0 && low > 0) for (int i = 0; i < n; i++) { const double k = clamp((from[1] - at[i][1]) / (from[1] - low)); at[i][1] -= low * o.hangs * k * k * lerp(0.6, 1.1, roll2(seed, i, 8)), at[i][0] += (at[i][0] - from[0]) * o.hangs * k, at[i][2] += (at[i][2] - from[2]) * o.hangs * k; }
  if (o.roof != 0) for (P3& p : at) if (p[1] < from[1]) {
    const P3 c = t.axis(p[1]);
    const double out = clamp(long_({p[0] - c[0], 0, p[2] - c[2]}) / t.crown), u = (from[1] - p[1]) / (from[1] - low), high = low + (t.height - low) * o.roof * (1 - out * out);
    p[1] = max(p[1], lerp(from[1], high, u));
  }
  for (const auto& f : b.faces) { const P3 g = cross(less(at[f[1]], at[f[0]]), less(at[f[2]], at[f[0]])); for (const int q : f) nor[q] = plus(nor[q], g); }
  for (int i = 0; i < n; i++) { nor[i] = unit(nor[i]); to.vertex(at[i], nor[i], {at[i][0] + at[i][2], at[i][1]}, o.tint(nor[i], at[i]), P3{swayOf(t, at[i][1]), 0.02, phase}); }
  // (a leaf that stood off by itself would be a dark spike to whoever sees it from its edge: so it is a piece of the skin that rises to a low peak, broad at its foot from every side. None in a fold, where it would lie dark on what is lit)
  for (int i = 0; i < static_cast<int>(b.faces.size()); i++) {
    const auto& f = b.faces[i];
    const P3 out = unit(plus(plus(nor[f[0]], nor[f[1]]), nor[f[2]]));
    if (roll2(seed, i, 11) * static_cast<double>(b.faces.size()) >= o.leaves || dot(out, unit(ways[f[0]])) < 0.75) { to.tri(first + f[0], first + f[1], first + f[2]); continue; }
    const P3 p = plus(times(plus(plus(at[f[0]], at[f[1]]), at[f[2]]), 1.0 / 3), out, o.leaf * lerp(0.2, 0.45, roll2(seed, i, 15)));
    const int top = to.vertex(p, out, {p[0] + p[2], p[1]}, o.tint(out, p), P3{swayOf(t, p[1]), 0.04, phase});
    for (int e = 0; e < 3; e++) to.tri(first + f[e], first + f[(e + 1) % 3], top);
  }
}
List<Lobe> beads(const Tree& t, int many) {
  List<Lobe> out;
  for (int i = 0; i < many; i++) {
    const double h = (i + 0.5) / many, low = t.clear * 0.8;
    out.push_back({t.axis(lerp(low, t.height, h)), t.crown * max(0.1, t.outline(h)) * 0.86, ((t.height - low) / many) * 0.62});
  }
  return out;
}
List<Lobe> drapes(const Tree& t, int many) {
  const uint32_t seed = hash(t.seed, "drapes");
  const double base = maxOf(map(t.lobes, [](const Lobe& l) { return l.at[1]; }));
  List<Lobe> out;
  for (int i = 0; i < many; i++) {
    const double a = ((i + 0.3 * roll2(seed, i, 1)) / many) * TAU, d = t.crown * lerp(0.56, 0.76, roll2(seed, i, 2)), wide = t.crown * lerp(0.2, 0.28, roll2(seed, i, 3)) * sqrt(9.0 / many), foot = t.height * lerp(0.05, 0.24, roll2(seed, i, 4)), top = lerp(base, t.height, 0.1) - (d / t.crown) * t.height * 0.12;
    const P3 c = t.axis(top);
    out.push_back({{c[0] + cos(a) * d, (top + foot) / 2, c[2] + sin(a) * d}, wide, (top - foot) / 2});
  }
  return out;
}
void skirts(const Tree& t, Sink& to, const Skirted& o) {
  const double low = t.skirts[0].hem;
  const int use = min(o.many, static_cast<int>(t.skirts.size()));
  List<double> hems;
  for (int q = 0; q <= use; q++) hems.push_back(lerp(low, t.height, 1 - (1 - double(q) / use) * (1 - (0.22 * q) / use)));
  for (int q = 0; q < use; q++) {
    const double hem = hems[q], peak = q == use - 1 ? t.height : lerp(hems[q + 1], hems[min(use, q + 2)], 0.45), wide = t.crown * max(0.16, t.outline(max(t.p.wide, (hem - low) / (t.height - low)))) * o.grow, high = peak - hem, h = (hem - t.clear) / (t.height - t.clear), turn = roll2(t.seed, q, 31) * TAU, many = max(3, round(o.sides / 2.6)), drop = wide * o.droop;
    const P3 c = t.axis(hem), top = t.axis(peak);
    const List<Hoop> rings = o.plain ? List<Hoop>{{plus(c, {0, -drop, 0}), wide}, {top, 0}} : List<Hoop>{{plus(c, {0, high * 0.1, 0}), wide * 0.35}, {plus(c, {0, -drop, 0}), wide}, {mixed(plus(c, {0, -drop * 0.3, 0}), top, 0.36), wide * 0.66}, {top, 0}};
    const uint32_t star = hash(t.seed, "star" + std::to_string(q));
    const auto wave = [&](double x, int i) {
      const double e = i == (o.plain ? 0 : 1) ? 1 : 0.4;
      // (every other point of a star is out and hangs, and none is as long as the next)
      if (o.star != 0) { const int k = toInt(round((x / TAU) * o.sides)) % o.sides; const double w = k % 2 ? -1 : 1, by = roll2(star, k, i) - 0.5; return V2{1 + (o.star * w + by * 0.24) * e, -max(0, w + by) * o.star * wide * 0.5 * e}; }
      const double w = sin(x * many + turn) * 0.6 + sin(x * 2 + turn * 3) * 0.4;
      return V2{1 + o.wave * w * e, -abs(w) * o.wave * wide * 0.5 * e};
    };
    lathe(to, rings, {.sides = o.sides, .shape = wave, .tint = [&](int i) { return o.tint(h, o.plain ? i * 2 + 1 : i); }, .moves = [&](int i) { return P3{swayOf(t, rings[i].at[1]), i == 1 ? 0.03 : 0, roll2(t.seed, q, 32)}; }});
  }
}
void flame(const Tree& t, Sink& to, const Flame& o) {
  const Gradient3 f = noise3(t.seed);
  List<Hoop> rings;
  for (int i = 0; i <= o.rings; i++) {
    const double h = double(i) / o.rings, u = h * h * (3 - 2 * h) * 0.5 + h * 0.5;
    rings.push_back({t.axis(lerp(t.clear * 0.8, t.height, u)), i == o.rings || i == 0 ? 0 : max(0.1, t.outline(u)) * t.crown * o.grow});
  }
  lathe(to, rings, {.sides = o.sides, .shape = [&](double a, int i) { return V2{1 + o.rough * f(cos(a) * 1.6, rings[i].at[1] / t.crown * 0.7, sin(a) * 1.6), 0}; }, .tint = [&](int i, const P3& out) { return o.tint(double(i) / o.rings, out); }, .moves = [&](int i) { return P3{swayOf(t, rings[i].at[1]), 0.02, 0.5}; }});
}

void dabs(const Tree& t, Sink& to, const List<Lobe>& lumps, int many, const Dabs& o) {
  const bool flat = t.p.flat < 0.45;
  const uint32_t seed = hash(t.seed, "dabs");
  const P3 middle = t.axis(t.height * 0.6), heart{middle[0], lerp(t.clear, t.height, 0.25), middle[2]};
  double all = 0;
  for (const Lobe& l : lumps) all += l.wide * (l.wide + 2 * l.high);
  List<Site> spot;
  for (int i = 0; i < static_cast<int>(lumps.size()); i++) {
    const Lobe& l = lumps[i];
    const int n = static_cast<int>(max(6, round((many * 1.75 * (l.wide * (l.wide + 2 * l.high))) / all)));
    const double turn = roll2(seed, i, 1) * TAU;
    for (int k = 0; k < n; k++) {
      const double h = 1 - (2 * (k + 0.5)) / n, w = sqrt(1 - h * h), a = turn + k * GOLDEN;
      const P3 d{cos(a) * w, h, sin(a) * w}, at{l.at[0] + d[0] * l.wide * o.inset, l.at[1] + d[1] * l.high * o.inset, l.at[2] + d[2] * l.wide * o.inset}, out = unit({d[0] / l.wide, d[1] / l.high, d[2] / l.wide}), away = unit(less(at, heart));
      if (dot(out, away) < -0.3 || (h < -0.7 && roll2(seed, k, i) < 0.5)) continue;
      double deep = 0;
      for (const Lobe& other : lumps) if (&other != &l) deep = max(deep, 1 - beside(less(at, other.at), other.wide, other.high));
      if (deep > 0.3) continue;
      // (none faces the ground: from a man's height it would be a black line)
      const double up = clamp((at[1] - t.clear) / (t.height - t.clear));
      const P3 face = plus(times(out, 0.75), away, 0.35), way = unit(flat ? P3{out[0] * 1.5, out[1] * 0.25 - 0.1, out[2] * 1.5} : plus(plus(square({0, 1, 0}, out), out, 0.45), wild(seed, k, i * 7 + 3), 0.7));
      spot.push_back({.at = at, .way = way, .out = unit({face[0], max(face[1], -0.25), face[2]}), .light = clamp((0.55 + 0.27 * out[1] + 0.24 * up - 0.5 * deep) * (1 + 0.24 * o.paint), 0.3, 1.2), .long_ = 1, .sway = swayOf(t, at[1]), .phase = roll2(seed, i, 2)});
    }
  }
  if (spot.empty()) return;
  // (more places than cards: every so many of them, so that all sides get their share)
  const int count = static_cast<int>(spot.size()), use = min(many, count);
  const double each = min(sqrt((t.skin * o.fill) / use), t.crown * o.most);
  for (int k = 0; k < use; k++) spray(t, to, spot[k * count / use], k, each * lerp(0.8, 1.2, roll2(seed, k, 8)), {.loose = o.loose, .paint = o.paint, .deep = 0.72});
}
void puffs(const Tree& t, Sink& to, const List<Lobe>& lumps, int many, const Puffs& o) {
  const Numbers& p = t.p;
  const uint32_t seed = hash(t.seed, "puffs");
  const P3 mid = t.axis(t.height * 0.6), heart{mid[0], lerp(t.clear, t.height, 0.3), mid[2]};
  const double each = many / double(lumps.size());
  const bool flat = p.flat < 0.45;
  const auto size = [&](double v) { return (v * 0.94 + p.leaf * (p.tuft != 0 ? 0.1 : 0.5)) * 1.12; };
  for (int i = 0; i < static_cast<int>(lumps.size()); i++) {
    const Lobe& l = lumps[i];
    const double w = size(l.wide), h = size(flat ? max(l.high, l.wide * 0.3) : l.high), turn = flat ? 0 : roll2(seed, i, 1) * TAU, up = clamp((l.at[1] - t.clear) / (t.height - t.clear));
    const P3 away = less(l.at, heart), out = unit({away[0], flat ? 0.12 * long_(away) : away[1] + l.high * 0.25, away[2]}), go = o.way ? o.way(l) : out, one = square(flat ? P3{0, 1, 0} : P3{cos(turn), 0.3, sin(turn)}, go), other = cross(go, one);
    const int n = static_cast<int>(floor((i + 1) * each) - floor(i * each)), across = n - n / 3;
    const auto reach = [&](const P3& d) { return 1 / beside(d, w, h); };
    for (int k = 0, q = 0; k < n; k++) {
      const bool shut = k % 3 == 2;
      const double a = shut ? roll2(seed, i, 5) * TAU : (double(q++) / across) * TAU * 0.5;
      const P3 side0 = plus(times(one, cos(a)), other, sin(a)), way = shut ? cross(go, side0) : go, side = dot(cross(side0, way), out) < 0 ? times(side0, -1) : side0;
      const double high = reach(way), wide = reach(side);
      P3 foot = plus(l.at, way, -high);
      // (no lump reaches over the crown's own top or out of its width)
      double over = 0, off = 0, x = 0, z = 0;
      for (const V2& r : RIM()) {
        const P3 c = plus(plus(foot, side, (r[0] - 0.5) * wide * 2), way, r[1] * high * 2);
        const double far = either(sqrt(c[0] * c[0] + c[2] * c[2]), 1);
        over = max(over, c[1] - t.height);
        if (far - t.crown > off) off = far - t.crown, x = c[0] / far, z = c[2] / far;
      }
      foot[0] -= x * off, foot[1] -= over, foot[2] -= z * off;
      to.tint = lit(o.dim * (0.72 + 0.4 * up) * lerp(0.9, 1.1, roll2(seed, i * 8 + k, 2)), (roll2(seed, i * 8 + k, 3) - 0.5) * 0.14, o.paint);
      const int at = to.count();
      const double sway = swayOf(t, p.hang > 0.3 ? lerp(l.at[1], t.height, 0.35) : l.at[1]), phase = roll2(seed, i, 4);
      to.card(foot, way, side, high * 2, wide * 2, unit(plus(out, cross(side, way), 0.35)), 0, P3{sway, 0.02, phase}, P3{sway * 1.05, 0.05, phase});
      shaded(to, at, 0.78, 1.1, roll2(seed, i * 8 + k, 7) < 0.5);
    }
  }
}

}  // namespace env::flora::trees
