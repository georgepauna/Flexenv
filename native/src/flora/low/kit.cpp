#include "kit.h"
#include "../../maths.h"
#include "../seen.h"

namespace env::flora::low {

P3 way(double turn, double rise) { return {cos(turn) * cos(rise), sin(rise), -sin(turn) * cos(rise)}; }
P3 about(const P3& v, const P3& axis, double angle) {
  const double c = cos(angle), s = sin(angle), d = dot(axis, v) * (1 - c);
  const P3 k = cross(axis, v);
  return {v[0] * c + k[0] * s + axis[0] * d, v[1] * c + k[1] * s + axis[1] * d, v[2] * c + k[2] * s + axis[2] * d};
}

// ---- colour ----------------------------------------------------------------------------------------------
P3 light(std::string_view colour) {
  const auto part = [&](std::size_t k) { const double v = parseHex(colour.substr(k, 2)) / 255.0; return v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4); };
  return {part(1), part(3), part(5)};
}
P3 ratio(std::string_view c, std::string_view on) {
  const P3 a = light(c), b = light(on);
  return {a[0] / max(b[0], 0.004), a[1] / max(b[1], 0.004), a[2] / max(b[2], 0.004)};
}
namespace {
Str hexOf(const P3& c) {
  Str out = "#";
  for (const double v : c) out += hex(toUint(round(clamp(v <= 0.0031308 ? v * 12.92 : 1.055 * pow(v, 1 / 2.4) - 0.055) * 255)), 2);
  return out;
}
}
Str blend(std::string_view a, std::string_view b, double t) { return hexOf(between(light(a), light(b), t)); }
namespace {

// ---- parts -----------------------------------------------------------------------------------------------
using Year = std::array<Opt<Str>, 4>;
/** A colour for every season. */
using Four = std::array<Str, 4>;
/** Below this nothing is drawn: what goes deeper is cut off or flattened there. */
constexpr double UNDER = -0.06;

bool isWood(const Part& p) { return p.name == "bark" || p.name == "twigs"; }
P3 three(const List<double>& of, int i) { return {of[i * 3], of[i * 3 + 1], of[i * 3 + 2]}; }
void trim(std::deque<Part>& parts, const Extent& to) {
  double top = 0, wide = 0, low = INF;
  for (Part& part : parts) {
    Sink& s = part.sink;
    const auto shows = [&](int i) { return s.pos[i * 3 + 1] > UNDER; };
    std::size_t n = 0;
    for (std::size_t t = 0; t < s.idx.size(); t += 3) {
      const int a = s.idx[t], b = s.idx[t + 1], c = s.idx[t + 2];
      if (shows(a) || shows(b) || shows(c)) s.idx[n] = a, s.idx[n + 1] = b, s.idx[n + 2] = c, n += 3;
    }
    s.idx.resize(n);
    const auto see = [&](double x, double y, double z) { top = max(top, y), low = min(low, y), wide = max(wide, sqrt(x * x + z * z)); };
    const double k = orElse(to.boughs, 0);
    if (k != 0) seen(s, [&](double x, double y, double z) { see(x * k, y * k, z * k); });
    else for (const int q : s.idx) see(s.pos[q * 3], s.pos[q * 3 + 1], s.pos[q * 3 + 2]);
  }
  // (a far level has no stalks: its leaves come down to the ground)
  low = clamp(low, 0, top * 0.3);
  const double ky = clamp(to.height / (top - low), 0.6, 1.8), kx = orElse(to.crown, 0) != 0 ? clamp(*to.crown / wide, 0.6, 1.6) : 1, still = min(0.3, to.height * 0.3);
  for (Part& part : parts) {
    Sink& s = part.sink;
    for (std::size_t i = 0; i < s.pos.size(); i += 3) {
      const double y = max(UNDER, s.pos[i + 1] > 0 ? (s.pos[i + 1] - low) * ky : s.pos[i + 1]);
      const P3 n = unit({s.nor[i] / kx, s.nor[i + 1] / ky, s.nor[i + 2] / kx});
      s.pos[i] *= kx, s.pos[i + 1] = y, s.pos[i + 2] *= kx, s.nor[i] = n[0], s.nor[i + 1] = n[1], s.nor[i + 2] = n[2];
      // (what touches the ground does not slide over it)
      s.sway[i] *= smooth(0, still, y), s.sway[i + 1] *= smooth(0, still * 0.3, y);
    }
  }
  // what is seen from both sides has its front where its light is
  for (Part& part : parts) if (orElse(part.paint.both, false)) {
    Sink& s = part.sink;
    for (std::size_t t = 0; t < s.idx.size(); t += 3) {
      const int a = s.idx[t], b = s.idx[t + 1], c = s.idx[t + 2];
      const P3 at = three(s.pos, a), f = cross(add(three(s.pos, b), at, -1), add(three(s.pos, c), at, -1));
      if (dot(f, add(add(three(s.nor, a), three(s.nor, b)), three(s.nor, c))) < 0) s.idx[t + 1] = c, s.idx[t + 2] = b;
    }
  }
}
/** One tint for all seasons that leaves nothing lighter in red or in green than it is by itself in any of them, and no bluer beside its green. */
P3 darkest(const Four& own, const Four& on) {
  double r = INF, g = INF, b = INF;
  for (int i = 0; i < 4; i++) { const P3 k = ratio(own[i], on[i]); r = min(r, k[0]), g = min(g, k[1]); }
  for (int i = 0; i < 4; i++) { const P3 is = light(own[i]), p = light(on[i]); b = min(b, ((g * p[1]) / max(is[1], 0.004)) * (is[2] / max(p[2], 0.004))); }
  return {r, g, b};
}
/** Every part on the leaves' paint, but for the wood where that stands `apart`. A season the leaves are dropped in takes the colour of the twigs: a bare bush far off is a brown haze and not nothing (with a quarter of the leaves' own colour in it, it was a bush in leaf). */
Part& grown(std::deque<Part>& parts, bool apart) {
  const auto named = [&](std::string_view name) { return std::find_if(parts.begin(), parts.end(), [&](const Part& p) { return p.name == name; }); };
  auto lead = named("leaves");
  if (lead == parts.end()) lead = std::find_if(parts.begin(), parts.end(), [](const Part& p) { return !p.sink.idx.empty(); });
  const auto bark = named("bark");
  Part& main = *lead;
  Sink& out = main.sink;
  const Str stem = bark != parts.end() ? bark->paint.color : "#6b5a48";
  const auto turning = [](const Paint& p) { return p.turns ? *p.turns : Year{p.color, p.color, p.color, p.color}; };
  Four leaf;
  { const Year y = turning(main.paint); for (int i = 0; i < 4; i++) leaf[i] = y[i] ? *y[i] : blend(stem, main.paint.color, 0.05); }
  // (flowers that are not out are leaves)
  const auto yearOf = [&](const PartPaint& p) {
    const Year y = turning(p);
    Four of;
    for (int i = 0; i < 4; i++) of[i] = y[i] ? *y[i] : orElse(p.share, 0) != 0 ? leaf[i] : blend(stem, p.color, 0.05);
    return of;
  };
  // the paint is the whole bush's, flowers and all; where its flowers are drawn, each part is tinted back to its own colour, as near as one tint can be in every season
  Four all = leaf;
  bool flowering = false;
  for (const Part& p : parts) if (orElse(p.paint.share, 0) != 0) {
    const Four y = yearOf(p.paint);
    for (int i = 0; i < 4; i++) all[i] = blend(all[i], y[i], *p.paint.share);
    flowering = flowering || !p.sink.idx.empty();
  }
  const auto back = [&](const Four& y) {
    P3 k{0, 0, 0};
    for (int i = 0; i < 4; i++) k = add(k, ratio(y[i], all[i]), i == 1 ? 0.7 : 0.1);
    return k;
  };
  const P3 own = flowering ? back(leaf) : P3{1, 1, 1};
  for (std::size_t i = 0; i < out.col.size(); i++) out.col[i] *= own[i % 3];
  for (const Part& p : parts) {
    if (&p == &main || p.sink.idx.empty() || (apart && isWood(p))) continue;
    // (what lies at the plain spot of the leaves' picture does not turn with them: its tint is right in summer, and so all the year. Wood lies there also where the
    // leaves have no picture; flowers do not, which come and go. A dead frond has a picture itself and turns: it is too dark now and then, where a mean of the seasons made it violet in most of them. The dark heart of a hedge turns with its leaves, and lies beside that spot)
    const Sink& s = p.sink;
    const int first = out.count();
    const bool plain = !p.paint.picture && (main.paint.picture || (main.paint.kind == "leaf" && !p.paint.share && !p.paint.turns)), heart = p.paint.share && *p.paint.share == 0;
    const Four year = yearOf(p.paint);
    const P3 k = heart ? own : plain ? ratio(year[1], all[1]) : !p.paint.share ? darkest(year, all) : back(year);
    const V2 spot = heart && p.paint.turns ? surface::HEART : STALK;
    for (int i = 0; i < s.count(); i++) out.vertex(three(s.pos, i), three(s.nor, i), plain ? spot : V2{s.uv[i * 2], s.uv[i * 2 + 1]}, P3{s.col[i * 3] * k[0], s.col[i * 3 + 1] * k[1], s.col[i * 3 + 2] * k[2]}, three(s.sway, i));
    for (const int i : s.idx) out.idx.push_back(first + i);
  }
  const Opt<Year> was = main.paint.turns;
  main.paint.color = all[1], main.paint.turns.reset();
  if (some(all, [&](const Str& c) { return c != all[1]; })) {
    Year y;
    for (int i = 0; i < 4; i++) if (!apart || (was && (*was)[i])) y[i] = all[i];
    main.paint.turns = y;
  }
  if (some(parts, [](const Part& p) { return orElse(p.paint.both, false) && !p.sink.idx.empty(); })) main.paint.both = true;
  return main;
}
/** A part whose tints go far above 1 (pale stems on the paint of dark leaves) gets the brighter paint and the darker tints that come to the same: a tint that has to go into a byte, or into a file that allows none above 1, still can. */
void within(Part& part) {
  Sink& sink = part.sink;
  PartPaint& paint = part.paint;
  P3 most{1, 1, 1}, light_{0.001, 0.001, 0.001}, by;
  const auto see = [&](const Str& c) { const P3 l = light(c); for (int k = 0; k < 3; k++) light_[k] = max(light_[k], l[k]); };
  see(paint.color);
  if (paint.varies) see(*paint.varies);
  if (paint.turns) for (const Opt<Str>& c : *paint.turns) if (c) see(*c);
  for (std::size_t i = 0; i < sink.col.size(); i++) most[i % 3] = max(most[i % 3], sink.col[i]);
  for (int k = 0; k < 3; k++) by[k] = max(1, min(most[k], 1 / light_[k]));
  if (maxOf(by) < 1.3) return;
  for (std::size_t i = 0; i < sink.col.size(); i++) sink.col[i] /= by[i % 3];
  const auto raise = [&](Str& c) { const P3 l = light(c); c = hexOf({l[0] * by[0], l[1] * by[1], l[2] * by[2]}); };
  raise(paint.color);
  if (paint.varies) raise(*paint.varies);
  if (paint.turns) for (Opt<Str>& c : *paint.turns) if (c) raise(*c);
}
/** Flat facets of one colour each, no two quite the same. */
Buffers cut(const Buffers& b, uint32_t seed) {
  Buffers f = mesh::faceted(b);
  for (std::size_t t = 0; t < f.color.size(); t += 9) {
    const double v = 0.94 + 0.12 * roll2(seed, t, 7);
    for (std::size_t c = t; c < t + 3; c++) f.color[c] = f.color[c + 3] = f.color[c + 6] = ((f.color[c] + f.color[c + 3] + f.color[c + 6]) / 3) * v;
  }
  return f;
}
}  // namespace

int Kit::spent() const {
  std::size_t n = 0;
  for (const Part& p : parts) n += p.sink.idx.size() / 3;
  return static_cast<int>(n);
}
Sink& Kit::part(const Str& name, PartPaint paint) {
  parts.push_back({name, {}, std::move(paint)});
  return parts.back().sink;
}
Sink& Kit::leaves(const Opt<Str>& surface) {
  const auto& [a, b, c, d] = s.leaves;
  PartPaint paint{{.color = *b, .varies = blend(*b, *a, 0.6), .turns = {}, .kind = "leaf", .surface = surface, .picture = {}, .both = true}, {}};
  if (!(a == b && b == c && c == d)) paint.turns = s.leaves;
  if (drawn) paint.picture = s.leaf;
  return part("leaves", std::move(paint));
}
Mesh Kit::mesh(const Extent& to) {
  trim(parts, to);
  // (a bush that drops its leaves keeps its wood apart one level on, or a hedge in January is bare as far as sixteen metres and green behind)
  const bool falls = lod == 1 && some(parts, [](const Part& p) { return p.name == "leaves" && p.paint.turns && some(*p.paint.turns, [](const Opt<Str>& c) { return !c; }); });
  List<Part*> show;
  bool wood = false;
  for (Part& p : parts) {
    if (falls && isWood(p)) wood = true;
    if (!p.sink.idx.empty() && (!lod || (falls && isWood(p)))) show.push_back(&p);
  }
  if (lod) show.push_back(&grown(parts, wood));
  Mesh m;
  Group group{.name = s.id, .layer = "plant", .parts = {}, .palette = {}};
  std::size_t n = 0;
  for (Part* p : show) {
    within(*p);
    group.parts[p->name] = look.facet && !p->paint.picture ? cut(p->sink.buffers(), seed) : p->sink.buffers(), m.paints[p->name] = p->paint;
    n += p->sink.idx.size() / 3;
  }
  m.groups.push_back(std::move(group)), m.triangles = static_cast<int>(n), m.lod = lod;
  return m;
}

// ---- shapes ----------------------------------------------------------------------------------------------
namespace {
/** The normal of a sum of faces; a point that no face has a corner at looks up. */
P3 faced(const P3& v) { return dot(v, v) > 1e-18 ? unit(v) : UP; }
void onto(P3& n, const P3& f) { n[0] += f[0], n[1] += f[1], n[2] += f[2]; }
}  // namespace
void skin(Sink& out, const List<List<P3>>& rows, const Skin& o) {
  const int w = static_cast<int>(rows[0].size()), many = static_cast<int>(rows.size()), first = out.count();
  List<P3> n(static_cast<std::size_t>(many * w), P3{0, 0, 0});
  const auto at = [&](int i) -> const P3& { return rows[i / w][i % w]; };
  List<std::array<int, 3>> tris;
  const auto put = [&](int p, int q, int r) {
    const P3 &a = at(p), &b = at(q), &c = at(r), f = cross(add(b, a, -1), add(c, a, -1));
    if (dot(f, f) < 1e-16) return;
    tris.push_back({p, q, r}), onto(n[p], f), onto(n[q], f), onto(n[r], f);
  };
  for (int j = 0; j + 1 < many; j++) for (int i = 0; i + 1 < w; i++) put(j * w + i, j * w + i + 1, (j + 1) * w + i), put(j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i);
  if (o.round) for (int j = 0; j < many; j++) n[j * w] = n[j * w + w - 1] = add(n[j * w], n[j * w + w - 1]);
  // (a row that has drawn together to a point has one normal)
  for (int j = 0; j < many; j++) if (w > 2 && apart(rows[j][0], rows[j][1]) + apart(rows[j][1], rows[j][2]) < 1e-6) {
    P3 all = n[j * w];
    for (int i = 1; i < w; i++) all = add(all, n[j * w + i]);
    for (int i = 0; i < w; i++) n[j * w + i] = all;
  }
  double v = 0, widest = 0;
  List<double> along;
  for (int j = 0; j < many; j++) {
    double round = 0;
    for (int i = 1; i < w; i++) round += apart(rows[j][i], rows[j][i - 1]);
    widest = max(widest, round), v += j ? apart(rows[j][w / 2], rows[j - 1][w / 2]) : 0, along.push_back(v);
  }
  for (int j = 0; j < many; j++) for (int i = 0; i < w; i++) out.vertex(rows[j][i], faced(n[j * w + i]), o.uv ? o.uv(j, i) : V2{(double(i) / (w - 1)) * widest, along[j]}, o.tint ? Opt<P3>(o.tint(j, i)) : std::nullopt, o.moves ? Opt<P3>(o.moves(j, i)) : std::nullopt);
  for (const auto& t : tris) out.tri(first + t[0], first + t[1], first + t[2]);
}
List<P3> hoop(const P3& at, int n, Call<double(int, double)> r, const P3& x, const P3& y) {
  List<P3> out;
  for (int i = 0; i <= n; i++) {
    const double a = (double(i % n) / n) * TAU, l = r(i % n, a);
    out.push_back(add(add(at, x, cos(a) * l), y, sin(a) * l));
  }
  return out;
}
void mass(Sink& out, const P3& at, const P3& x, const P3& y, const P3& z, int cuts, const Mass& o) {
  const mesh::Ball& b = ball(cuts);
  const int first = out.count();
  List<P3> n(b.ways.size(), P3{0, 0, 0});
  const List<P3> p = map(b.ways, [&](const P3& w) {
    const double l = o.lump ? o.lump(w) : 1;
    return P3{at[0] + (x[0] * w[0] + y[0] * w[1] + z[0] * w[2]) * l, at[1] + (x[1] * w[0] + y[1] * w[1] + z[1] * w[2]) * l, at[2] + (x[2] * w[0] + y[2] * w[1] + z[2] * w[2]) * l};
  });
  for (const auto& t : b.faces) {
    const P3 f = cross(add(p[t[1]], p[t[0]], -1), add(p[t[2]], p[t[0]], -1));
    for (const int q : t) onto(n[q], f);
  }
  for (std::size_t i = 0; i < p.size(); i++) {
    const P3 &v = p[i], m = unit(n[i]);
    out.vertex(v, m, {v[0] + v[2], v[1]}, o.tint ? Opt<P3>(o.tint(v, m)) : std::nullopt, o.moves ? Opt<P3>(o.moves(v)) : std::nullopt);
  }
  for (const auto& t : b.faces) out.tri(first + t[0], first + t[1], first + t[2]);
}
void button(Sink& out, const P3& at, const P3& face, double r, int sides, double high, const Opt<P3>& rim) {
  const P3 x = square(face), y = cross(face, x);
  const int top = out.vertex(add(at, face, r * high), face), first = out.count();
  for (int i = 0; i < sides; i++) {
    const double a = (double(i) / sides) * TAU;
    const P3 w = add(add(NONE, x, cos(a)), y, sin(a));
    out.vertex(add(at, w, r), unit(add(w, face, 0.6)), {0, 0}, rim);
  }
  for (int i = 0; i < sides; i++) out.tri(top, first + i, first + ((i + 1) % sides));
}

Arc arc(const Bent& b, int n) {
  // (walked in short steps whatever `n` is, so that a leaf of three points ends where the same leaf of ten does)
  const int each = static_cast<int>(ceil(24.0 / n)), fine = each * n;
  Arc a;
  P3 p = b.at;
  for (int i = 0; i <= fine; i++) {
    const double t = double(i) / fine, e = b.rise - b.bend * pow(t, b.late), turn = b.turn + b.veer * t * t;
    const P3 d = way(turn, e);
    if (i) p = add(p, d, b.long_ / fine);
    if (i % each) continue;
    const P3 s = cross(way(turn), UP);
    a.line.push_back(p), a.side.push_back(s), a.up.push_back(cross(s, d)), a.gone.push_back(t * b.long_);
  }
  return a;
}
void leafAlong(Sink& out, const Arc& a, const Along& o) {
  const List<double> offs = o.strips == 2 ? List<double>{-1, -0.55, 0, 0.55, 1} : o.strips ? List<double>{-1, 0, 1} : List<double>{-1, 1};
  const int n = static_cast<int>(a.line.size()) - 1;
  List<List<P3>> rows;
  for (int i = 0; i <= n; i++) {
    const P3& p = a.line[i];
    const double t = double(i) / n, w = o.wide(t) / 2, f = o.fold ? o.fold(t) : 0, h = o.hang ? o.hang(t) : 0;
    const P3 d = unit(cross(a.up[i], a.side[i])), down = add({0, -1, 0}, d, d[1]);
    rows.push_back(map(offs, [&](double k) {
      if (k == 0) return p;
      const double m = abs(k);
      const P3 s = add(add(NONE, a.side[i], cos(f) * (k < 0 ? -1 : 1)), a.up[i], sin(f)), q = unit(add(s, down, h * m * 1.6));
      return add(p, q, w * m);
    }));
  }
  const double lo = o.from, hi = o.to;
  const auto uv = [&](int j, int i) { return V2{(offs[i] + 1) / 2, lo + ((hi - lo) * j) / n}; };
  const auto tint = [&](int j, int i) { return o.tint(double(j) / n, abs(offs[i])); };
  const auto moves = [&](int j, int) { return o.moves(double(j) / n); };
  Skin of{.uv = uv};
  if (o.tint) of.tint = tint;
  if (o.moves) of.moves = moves;
  skin(out, rows, of);
}
namespace {
/** Normals of what was put since `first`, from the triangles since `idx`: for shapes whose points were put before it was known how they lie. */
void settle(Sink& out, int first, std::size_t idx) {
  List<P3> n(static_cast<std::size_t>(out.count() - first), P3{0, 0, 0});
  for (std::size_t t = idx; t < out.idx.size(); t += 3) {
    const int q[3] = {out.idx[t], out.idx[t + 1], out.idx[t + 2]};
    const P3 a = three(out.pos, q[0]), f = cross(add(three(out.pos, q[1]), a, -1), add(three(out.pos, q[2]), a, -1));
    for (const int i : q) n[i - first] = add(n[i - first], f);
  }
  for (std::size_t i = 0; i < n.size(); i++) {
    const P3 v = faced(n[i]);
    for (std::size_t k = 0; k < 3; k++) out.nor[(static_cast<std::size_t>(first) + i) * 3 + k] = v[k];
  }
}
}  // namespace
void combAlong(Sink& out, const Arc& a, int teeth, const Along& o, double cut) {
  const int n = static_cast<int>(a.line.size()) - 1, first = out.count();
  const std::size_t idx = out.idx.size();
  const auto at = [&](double t, double off, double on) {
    const double x = clamp(t) * n;
    const int i = min(n - 1, static_cast<int>(floor(x)));
    const double u = x - i;
    const P3 p = between(a.line[i], a.line[i + 1], u), s = between(a.side[i], a.side[i + 1], u), up = unit(between(a.up[i], a.up[i + 1], u)), d = unit(cross(up, s));
    if (off == 0) return add(p, d, on);
    const double f = o.fold ? o.fold(t) : 0, h = o.hang ? o.hang(t) : 0, m = abs(off);
    const P3 q = unit(add(add(add(NONE, s, cos(f) * (off < 0 ? -1 : 1)), up, sin(f)), add({0, -1, 0}, d, d[1]), h * 1.3));
    return add(add(p, q, m), d, on);
  };
  for (const int k : {-1, 1}) {
    // (the web beside the rib, then a point to each tooth, leaning towards the tip)
    const auto put = [&](double t, double off, double on) { return out.vertex(at(t, off * k, on), UP, {off, t}, o.tint ? Opt<P3>(o.tint(t, abs(off) / max(o.wide(t) / 2, 1e-6))) : std::nullopt, o.moves ? Opt<P3>(o.moves(t)) : std::nullopt); };
    const auto tri = [&](int i, int j, int l) { if (k > 0) out.tri(i, j, l); else out.tri(i, l, j); };
    for (int q = 0; q < teeth; q++) {
      const double t0 = double(q) / teeth, t1 = double(q + 1) / teeth, tm = (t0 + t1) / 2, w0 = o.wide(t0) / 2, w1 = o.wide(t1) / 2, inner = 1 - cut, step = a.gone[n] / teeth;
      const int r0 = put(t0, 0, 0), r1 = put(t1, 0, 0), m0 = put(t0, w0 * inner, 0), m1 = put(t1, w1 * inner, 0), tip = put(tm, o.wide(tm) / 2, step * (0.3 + cut));
      if (w0 > 1e-6) tri(r0, m0, r1);
      if (w1 > 1e-6) tri(m0, m1, r1);
      tri(m0, tip, m1);
    }
  }
  settle(out, first, idx);
}
void reach(Sink& out, const P3& mid, double to, int from) {
  double wide = 0;
  List<double>& p = out.pos;
  for (std::size_t i = static_cast<std::size_t>(from) * 3; i < p.size(); i += 3) wide = max(wide, sqrt((p[i] - mid[0]) * (p[i] - mid[0]) + (p[i + 2] - mid[2]) * (p[i + 2] - mid[2])));
  for (std::size_t i = static_cast<std::size_t>(from) * 3; i < p.size(); i += 3) p[i] = mid[0] + ((p[i] - mid[0]) * to) / wide, p[i + 2] = mid[2] + ((p[i + 2] - mid[2]) * to) / wide;
}
List<OfWhorl> whorl(uint32_t seed, int n, const Whorl& w) {
  List<OfWhorl> out;
  for (int i = 0; i < n; i++) {
    const double age = n > 1 ? double(i) / (n - 1) : 0;
    const auto r = [&](int k) { return hash2(seed, i, k) / 4294967296.0; };
    const auto on = [&](const V2& p, double loose) { return lerp(p[0], p[1], age) + (r(3) - 0.5) * loose * (p[1] - p[0]); };
    out.push_back({.age = age, .bent = {.turn = i * GOLD + (r(1) - 0.5) * 0.5, .rise = on(w.rise, 0.12), .bend = on(w.bend, 0.2), .late = w.late, .long_ = lerp(w.long_[0], w.long_[1], age) * (0.94 + 0.12 * r(2)), .veer = (r(4) - 0.5) * 0.5}, .roll = r(9)});
  }
  return out;
}
void sliver(Sink& out, const P3& foot, const P3& end, double r, const V2& light, const P3& moved) {
  const P3 up = add(end, foot, -1), side = unit(cross(up, dot(up, up) - up[1] * up[1] > 0.04 * up[1] * up[1] ? UP : P3{0.7, 0, 0.7})), face = unit(cross(side, up)), still{0, 0, moved[2]};
  const int first = out.count();
  out.vertex(add(foot, side, -r), face, {0, 0}, grey(light[0]), still), out.vertex(add(foot, side, r), face, {1, 0}, grey(light[0]), still), out.vertex(end, face, {0.5, 1}, grey(light[1]), moved);
  out.tri(first, first + 1, first + 2);
}
void spray(Sink& out, const P3& at, const P3& up, const P3& side, double high, double wide, const P3& normal, const P3& foot, const P3& tip, const P3& still, const P3& moved, double bend) {
  const P3 face = cross(side, up), s = dot(face, normal) < 0 ? P3{-side[0], -side[1], -side[2]} : side, f = cross(s, up);
  const int rows = bend != 0 ? 2 : 1, first = out.count();
  for (int j = 0; j <= rows; j++) for (int i = 0; i < 2; i++) {
    const double t = double(j) / rows;
    out.vertex(add(add(add(at, s, (i - 0.5) * wide), up, t * high), f, bend * t * t), normal, {double(i), t}, between(foot, tip, t), between(still, moved, t));
  }
  for (int j = 0; j < rows; j++) out.tri(first + j * 2, first + j * 2 + 1, first + j * 2 + 2), out.tri(first + j * 2 + 1, first + j * 2 + 3, first + j * 2 + 2);
}

}  // namespace env::flora::low
