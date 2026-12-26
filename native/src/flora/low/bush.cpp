#include "bush.h"
#include "../../maths.h"
#include "../../noise.h"
#include "kit.h"
#include "species.h"

// First the bush itself, whatever the look: where its twigs end, on a crown of the species' own outline, and the
// stems that reach them, each new twig joining where the way to the root is short and the bend is slight. Every look and
// level then dresses that same bush: cards of leaves at its twigs, or a few round masses that hold the same twigs.
namespace env::flora::low {
namespace {

/** The numbers of a bush (`Species.p`), and what they are where its species does not say. */
struct Numbers {
  // its outline: where it is widest, 0 foot to 1 top, how wide it is at its foot, how square its shoulders; how lumpy, how deep into it leaves grow, and how much of its height is spikes of flowers
  double mid = 0, foot = 0, top = 0, lobe = 0, shell = 0, head = 0;
  // stems: how many tips they feed, how many there are and how far apart at the foot, a bole in place of many; how they mind a bend and a long way to the root, how they arch, how crooked they are
  double tips = 0, stems = 0, base = 0, bole = 0, stiff = 0, short_ = 0, arch = 0, crook = 0;
  // canes: how many, how the middle one and the outermost rise, how far and how late they bend over, how long the least is, where their leaves begin
  double canes = 0, rise = 0, lean = 0, bend = 0, late = 1, least = 0, from = 0;
  // one flame, or several
  double flame = 0, spires = 0;
  // cards of leaves: how long, how many, how far they stand off their twig, how wide, how they hang; how much of a lump they fill far off
  double twig = 0, cards = 0, open = 0, aspect = 0, hang = 0, airy = 1.05;
  // how many stems show, and how few at the least; in round masses: how many, how flat, or how many blades of a sheaf
  double show = 0, few = 0, lumps = 0, squash = 0.88, sheaf = 0;
};
FIELDS(Numbers, mid, foot, top, lobe, shell, head, tips, stems, base, bole, stiff, short_, arch, crook, canes, rise, lean, bend, late, least, from, flame, spires, twig, cards, open, aspect, hang, airy, show, few, lumps, squash, sheaf)
Numbers numbersOf(const Species& s) {
  Numbers p;
  eachField([&](std::string_view name, double& v) { v = s.p.get(name, v); }, p);
  return p;
}

struct Tip {
  P3 at{};
  /** The way its twig grows, and the way out of the crown there. */
  P3 way{}, out{};
  /** 0 at the outside of the crown, 1 at its heart. */
  double deep = 0;
};
struct Limb { List<P3> line; List<double> r; };
struct Clump {
  P3 at{}, size{};
  /** Not round but a flame, `at` its foot and this its tip; how far its middle is off the straight way between them, and one way across it. */
  Opt<P3> to, bow, side;
};
struct Bush {
  Numbers p;
  Plant plant;
  /** How long the twigs of leaves are that end at the tips, metres. */
  double twig = 0;
  /** The thickest first. */
  List<Limb> limbs;
  List<Tip> tips;
  /** Its masses, where it has a shape that finding them would lose: flames, a clipped hedge. */
  List<Clump> own;
};

/** The outline of a crown: how wide it is at a height, both 0 to 1. */
double outline(const Numbers& p, double h) {
  if (h < p.mid) return lerp(p.foot, 1, sin((h / p.mid) * (TAU / 4)));
  return pow(max(0, 1 - pow((h - p.mid) / (1 - p.mid), p.top)), p.top > 1 ? lerp(1, 0.5, min(1, p.top - 1)) : 1);
}
/** Tips spread evenly over a crown that is turned from its outline, some of them within it. */
List<Tip> crowned(const Numbers& p, uint32_t seed, const Plant& plant, double twig) {
  const auto lumps = noise3(hash(seed, "lumps"));
  const double R = plant.crown - twig * 0.45 - plant.height * p.head * 0.45, lo = plant.clear, H = plant.height * (1 - p.head) - lo - twig * 0.5, n = p.tips;
  constexpr int rows = 40;
  const auto at = [&](int j) { return V2{outline(p, double(j) / rows) * R, lo + (double(j) / rows) * H}; };
  List<double> sum{0};
  for (int j = 0; j < rows; j++) {
    const V2 a = at(j), b = at(j + 1);
    sum.push_back(sum[j] + ((a[0] + b[0]) / 2 + R * 0.04) * sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1])));
  }
  List<Tip> tips;
  for (int i = 0, j = 0; i < n; i++) {
    const double want = ((i + 0.5) / n) * sum[rows];
    while (j < rows - 1 && sum[j + 1] < want) j++;
    const V2 a = at(j), b = at(j + 1);
    const double u = (want - sum[j]) / (sum[j + 1] - sum[j]), turn = i * GOLD + (roll2(seed, i, 1) - 0.5) * 0.5, h = lerp(a[1], b[1], u), r = lerp(a[0], b[0], u), l = either(sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1])), 1);
    const P3 w = way(turn), out = unit(add(w, UP, ((a[0] - b[0]) / l) / max(0.05, (b[1] - a[1]) / l)));
    const double deep = p.shell * pow(roll2(seed, i, 2), 1.4), bump = 1 + p.lobe * lumps(w[0] * 1.6 + 3.1, (h / plant.height) * 2.2, w[2] * 1.6) - p.lobe * 0.35;
    const P3 on = add({0, lo + (h - lo) * lerp(1, bump, 0.35), 0}, w, r * bump), heart{0, lo + H * 0.35 * (h / plant.height + 0.4), 0};
    tips.push_back({.at = between(on, heart, deep), .way = out, .out = out, .deep = deep});
  }
  return tips;
}
/** Stems from the ground to the tips. */
List<Limb> stemmed(const Numbers& p, uint32_t seed, const Plant& plant, List<Tip>& tips) {
  const auto crook = noise3(hash(seed, "crook"));
  const double step = plant.height * 0.13, H = plant.height;
  List<P3> at, dir;
  List<int> from, wt;
  List<double> gone;
  const auto node = [&](const P3& a, int parent) {
    const double far = parent < 0 ? 0 : gone[parent] + apart(a, at[parent]);
    const P3 on = parent < 0 ? UP : unit(add(a, at[parent], -1));
    at.push_back(a), from.push_back(parent), gone.push_back(far), dir.push_back(on), wt.push_back(0);
    return static_cast<int>(at.size()) - 1;
  };
  for (int i = 0; i < p.stems; i++) {
    const P3 w = way((i / p.stems) * TAU + roll2(seed, i, 11) * 1.2);
    const double r = plant.crown * p.base * (p.stems > 1 ? 0.5 + 0.5 * roll2(seed, i, 12) : 0);
    const P3 foot = add({0, -0.02, 0}, w, r);
    int last = node(foot, -1);
    for (int q = 1; q <= (p.bole != 0 ? 3 : 1); q++) last = node(add(add(add(foot, UP, H * (p.bole != 0 ? (p.bole * q) / 3 : 0.05)), w, p.stems > 1 ? H * 0.02 * q : 0), way(roll2(seed, i, 13) * TAU + q * 2), p.bole != 0 ? H * p.crook * 0.5 : 0), last);
  }
  List<int> order;
  for (int i = 0; i < static_cast<int>(tips.size()); i++) order.push_back(i);
  const List<double> away = map(tips, [](const Tip& t) { return long_(t.at); });
  sort(order, [&](int a, int b) { return either(away[a] - away[b], a - b); });
  for (const int i : order) {
    const P3 t = tips[i].at;
    int best = 0;
    double least = INF;
    for (int q = 0; q < static_cast<int>(at.size()); q++) {
      const P3 d = add(t, at[q], -1);
      const double l = long_(d), cost = l * (1 + p.stiff * (1 - dot(d, dir[q]) / either(l, 1))) + gone[q] * p.short_;
      if (cost < least) least = cost, best = q;
    }
    const P3 a = at[best];
    const double l = apart(a, t);
    const int n = static_cast<int>(max(1, round(l / step)));
    const P3 pull = add(a, dir[best], l * 0.45), lift = add(pull, UP, l * p.arch);
    int last = best;
    for (int q = 1; q <= n; q++) {
      const double u = double(q) / n, k = q < n ? H * p.crook : 0;
      const P3 c = between(between(a, lift, u), between(lift, t, u), u);
      last = node(k != 0 ? P3{c[0] + k * crook(c[0] * 7 / H, c[1] * 7 / H, c[2] * 7 / H), c[1] + k * 0.6 * crook(c[1] * 7 / H + 9, c[2] * 7 / H, c[0] * 7 / H), c[2] + k * crook(c[2] * 7 / H, c[0] * 7 / H + 5, c[1] * 7 / H)} : c, last);
    }
    tips[i].way = unit(add(dir[last], tips[i].out, 0.5));
    for (int q = last; q >= 0; q = from[q]) wt[q]++;
  }
  // a stem is as thick as all it feeds, and each line of it runs on along its thickest branch
  const double most = maxOf(wt);
  const auto r = [&](int q) { return plant.trunk * pow(wt[q] / most, 0.46); };
  const int all = static_cast<int>(at.size());
  List<int> next(at.size(), -1);
  List<Limb> limbs;
  for (int q = 0; q < all; q++) if (from[q] >= 0 && (next[from[q]] < 0 || wt[q] > wt[next[from[q]]])) next[from[q]] = q;
  for (int q = 0; q < all; q++) if ((from[q] < 0 || next[from[q]] != q) && wt[q]) {
    Limb limb;
    if (from[q] >= 0) limb.line.push_back(at[from[q]]), limb.r.push_back(r(q));
    for (int k = q; k >= 0; k = next[k]) limb.line.push_back(at[k]), limb.r.push_back(r(k));
    limbs.push_back(std::move(limb));
  }
  sort(limbs, [](const Limb& a, const Limb& b) { return b.r[0] - a.r[0]; });
  return limbs;
}
/** Canes: whips that all spring from the foot and bend over, with leaves all along them. */
void whipped(Bush& b, uint32_t seed) {
  const Numbers& p = b.p;
  const Plant& plant = b.plant;
  const double n = p.canes, H = plant.height;
  const int each = static_cast<int>(max(2, round(p.tips / n)));
  List<List<P3>> lines;
  for (int i = 0; i < n; i++) {
    const double u = (i + 0.5) / n, turn = i * GOLD + (roll2(seed, i, 21) - 0.5) * 0.6;
    lines.push_back(arc({.at = add({0, -0.02, 0}, way(turn), plant.crown * p.base * sqrt(u)), .turn = turn + (roll2(seed, i, 22) - 0.5) * 0.8, .rise = lerp(p.rise, p.lean, u),
      .bend = lerp(p.bend * 0.6, p.bend, u) * (0.8 + 0.4 * roll2(seed, i, 23)), .late = p.late, .long_ = lerp(1, p.least, u) * (0.88 + 0.24 * roll2(seed, i, 24)), .veer = (roll2(seed, i, 25) - 0.5) * 0.7}, 8).line);
  }
  // (drawn out to the height and the width the plant is said to have)
  double high = 0, wide = 0;
  for (const auto& l : lines) for (const P3& q : l) high = max(high, q[1]), wide = max(wide, sqrt(q[0] * q[0] + q[2] * q[2]));
  const double ky = (H - b.twig * 0.55) / high, kx = (plant.crown - b.twig * 0.4) / wide;
  for (int i = 0; i < static_cast<int>(lines.size()); i++) {
    Limb limb;
    for (const P3& q : lines[i]) {
      limb.r.push_back(plant.trunk * (0.75 + 0.5 * roll2(seed, i, 26)) * lerp(1, 0.3, double(limb.line.size()) / 8));
      limb.line.push_back({q[0] * kx, max(q[1] * ky, q[1] < 0 ? -0.02 : 0.02), q[2] * kx});
    }
    const List<P3>& line = limb.line;
    for (int j = 0; j < each; j++) {
      const double t = lerp(p.from, 1, double(j + 1) / each) * 8;
      const int q = static_cast<int>(min(7, floor(t - 1e-6)));
      const P3 a = between(line[q], line[q + 1], t - q), d = unit(add(line[q + 1], line[q], -1)), out = unit(add(add(a, {0, H * 0.35, 0}, -1), UP, H * 0.1));
      b.tips.push_back({.at = a, .way = d, .out = out, .deep = clamp(1 - sqrt((a[0] * a[0] + a[2] * a[2]) / (plant.crown * plant.crown) + (a[1] * a[1]) / (H * H)))});
    }
    b.limbs.push_back(std::move(limb));
  }
}
/** How one grows that is several stems from a foot, each clothed in green to the ground: how tall beside its kind, how wide beside what is said, how many stems, how stout each is beside the whole, how far they lie out before they rise, and how far all of it leans one way. */
struct Habit { double tall, wide; int stems; double stout, lies, leans; };
constexpr Habit HABITS[] = {
  {.tall = 0.7, .wide = 1.15, .stems = 5, .stout = 0.42, .lies = 0.35, .leans = 0.35},
  {.tall = 0.12, .wide = 2, .stems = 7, .stout = 0.36, .lies = 1, .leans = 0.1},
  {.tall = 1, .wide = 0.8, .stems = 3, .stout = 0.5, .lies = 0.15, .leans = 0.45},
  {.tall = 0.4, .wide = 1.6, .stems = 6, .stout = 0.36, .lies = 0.7, .leans = 0.6},
  {.tall = 0.3, .wide = 1.45, .stems = 6, .stout = 0.4, .lies = 0.6, .leans = 0.1},
};
const Habit& habitOf(int variant) { return HABITS[static_cast<std::size_t>(variant) % std::size(HABITS)]; }
/** Where the middle of a flame is, foot to tip. */
P3 spine(const Clump& c, double t) { return add(between(c.at, *c.to, t), c.bow ? *c.bow : NONE, 4 * t * (1 - t)); }
/** Two ways across a flame at a height of it, and the way along it. */
std::array<P3, 3> acrossOf(const Clump& c, double t) {
  const P3 d = unit(add(spine(c, min(1, t + 0.05)), spine(c, max(0, t - 0.05)), -1)), s = c.side ? *c.side : P3{1, 0, 0}, x = unit(add(s, d, -dot(s, d)));
  return {x, cross(x, d), d};
}
/** How wide a flame is, foot to tip. */
double flame(double t) { return t < 0.32 ? lerp(0.72, 1, sin((t / 0.32) * (TAU / 4))) : pow(max(0, 1 - pow((t - 0.32) / 0.68, 1.5)), 0.75); }
/** Several ragged flames from one foot, no two alike: some stand, some lie out over the ground and turn up at their ends. */
void spired(Bush& b, uint32_t seed, const Habit& o) {
  const Numbers& p = b.p;
  const Plant& plant = b.plant;
  const double R = plant.crown, twig = b.twig, blown = roll2(seed, 0, 60) * TAU;
  const auto rag = noise3(hash(seed, "rag"));
  for (int i = 0; i < o.stems; i++) {
    const auto roll = [&](int q) { return roll2(seed, i, q); };
    const double turn = blown + 1.2 + i * GOLD + (roll(61) - 0.5) * 0.8, lies = clamp(o.lies + (roll(62) - 0.5) * 0.5 - (i ? 0 : 0.25)), high = plant.height * (i ? lerp(lerp(0.62, 0.95, roll(63)), lerp(0.42, 0.7, roll(63)), lies) : 1),
      r = R * o.stout * lerp(0.75, 1.1, roll(64)) * (i ? 0.9 : 1), far = R * lerp(0.3, 0.9, i ? lies : lies * 0.5) * lerp(0.8, 1.1, roll(65));
    const P3 w = way(turn);
    b.own.push_back({.at = add(NONE, w, R * 0.1), .size = {r, high, r}, .to = add(add({0, high, 0}, w, far), way(blown), R * o.leans * lerp(0.6, 1.2, roll(66))), .bow = add(add(NONE, w, far * 0.3 * lies), UP, -high * 0.24 * lies), .side = way(turn + TAU / 4)});
  }
  // (drawn out to the width it is said to have)
  double reach = -INF;
  for (const Clump& c : b.own) for (const double t : {0.2, 0.4, 0.6, 0.8, 1.0}) { const P3 q = spine(c, t); reach = max(reach, sqrt(q[0] * q[0] + q[2] * q[2]) + flame(t) * c.size[0]); }
  const double kx = R / reach;
  const auto wide = [&](const P3& v) { return P3{v[0] * kx, v[1], v[2] * kx}; };
  for (Clump& c : b.own) c.at = wide(c.at), c.to = wide(*c.to), c.bow = wide(*c.bow), c.size = wide(c.size);
  const List<double> share = map(b.own, [](const Clump& c) { return long_(add(*c.to, c.at, -1)) * c.size[0]; });
  double total = 0;
  for (const double v : share) total += v;
  for (int i = 0; i < static_cast<int>(b.own.size()); i++) {
    const Clump& c = b.own[i];
    const int many = static_cast<int>(round((p.tips * share[i]) / total));
    b.limbs.push_back({.line = map(List<double>{0, 0.3, 0.6, 0.88}, [&](double t) { return add(spine(c, t), UP, t != 0 ? 0 : -0.02); }), .r = map(List<double>{1, 0.7, 0.4, 0.12}, [&](double v) { return v * plant.trunk * (i ? 0.65 : 1); })});
    for (int q = 0; q < many; q++) {
      const double t = lerp(0.03, 1, pow((q + 0.5) / many, 1.1)), a = q * GOLD + i;
      const auto across = acrossOf(c, t);
      const P3 &d = across[2], w = add(add(NONE, across[0], cos(a)), across[1], sin(a));
      const double deep = p.shell * roll2(seed, q, 67 + i), torn = 1 + 0.55 * rag(cos(a) * 1.3 + i * 5.1, t * 4.3, sin(a) * 1.3) + (roll2(seed, q, 75 + i) > 0.86 ? 0.3 : 0);
      const P3 at = add(add(spine(c, t), d, -twig * 0.35 * t), w, max(0.02, (flame(t) * c.size[0] - twig * 0.3) * (1 - deep) * torn));
      b.tips.push_back({.at = {at[0], max(at[1], twig * 0.2), at[2]}, .way = unit(add(add(dyed(d, 0.9), w, lerp(0.75, 0.2, t)), UP, 0.35)), .out = unit(add(w, UP, 0.25 + 0.6 * t * t)), .deep = deep});
    }
  }
}
const Bush& bushOf(const Species& s, int variant) {
  static Once<std::pair<Str, int>, Bush> bushes;
  return bushes.of({s.id, variant}, [&] {
    const uint32_t seed = hash(variant, s.id);
    Rng r = stream(seed, "size");
    Bush b{.p = numbersOf(s)};
    const Habit* habit = b.p.spires != 0 ? &habitOf(variant) : nullptr;
    const double low = s.height[0], tall = s.height[1], high = r.range(low, tall), height = habit ? lerp(lerp(low, tall, habit->tall), high, 0.3) : high;
    b.plant = {.species = s.id, .variant = variant, .height = height, .trunk = (height * s.girth) / 2, .crown = (height * s.spread * (habit ? habit->wide : 1) * r.range(0.9, 1.1)) / 2, .clear = height * s.clear, .solids = {}};
    b.twig = b.p.twig * lerp(1, height / ((low + tall) / 2), 0.5);
    if (habit) spired(b, seed, *habit);
    else if (b.p.canes != 0) whipped(b, seed);
    else {
      b.tips = crowned(b.p, seed, b.plant, b.twig), b.limbs = stemmed(b.p, seed, b.plant, b.tips);
      if (b.p.flame != 0) b.own.push_back({.at = {0, 0, 0}, .size = {b.plant.crown, height, b.plant.crown}, .to = P3{0, height, 0}});
    }
    return b;
  });
}

/** So many of a list, spread through it. */
template <class T> List<T> some(const List<T>& list, int n) {
  const int all = static_cast<int>(list.size());
  if (n >= all) return list;
  List<T> out;
  for (int i = 0; i < n; i++) out.push_back(list[static_cast<std::size_t>(floor(((i + 0.5) / n) * all))]);
  return out;
}
/** Where so many tips are that stand well apart, those far out first. */
List<P3> spaced(const List<Tip>& tips, int n) {
  const int all = static_cast<int>(tips.size());
  const List<double> far = map(tips, [](const Tip& t) { return 0.6 + 0.4 * (1 - t.deep); });
  List<double> near(tips.size(), INF);
  List<P3> out;
  int k = 0;
  for (int i = 0; i < all; i++) if (tips[i].at[1] > tips[k].at[1]) k = i;
  while (static_cast<int>(out.size()) < min(n, all)) {
    out.push_back(tips[k].at);
    for (int i = 0; i < all; i++) near[i] = min(near[i], apart(tips[i].at, tips[k].at) * far[i]);
    k = 0;
    for (int i = 0; i < all; i++) if (near[i] > near[k]) k = i;
  }
  return out;
}
struct Set { P3 mid{}; List<const Tip*> own; };
/** Tips gathered about so many places, each to the one it is nearest to, and the places moved to the middle of what is theirs. */
List<Set> gathered(const List<Tip>& tips, const List<P3>& mids) {
  List<Set> sets = map(mids, [](const P3& mid) { return Set{mid, {}}; });
  for (int turn = 0; turn < 5; turn++) {
    List<List<const Tip*>> own(sets.size());
    for (const Tip& t : tips) {
      std::size_t k = 0;
      double near = INF;
      for (std::size_t q = 0; q < sets.size(); q++) {
        const double d = apart(t.at, sets[q].mid);
        if (d < near) near = d, k = q;
      }
      own[k].push_back(&t);
    }
    // (nobody has moved: nor will they)
    bool same = turn > 0;
    for (std::size_t q = 0; same && q < sets.size(); q++) same = own[q] == sets[q].own;
    if (same) break;
    for (std::size_t q = 0; q < sets.size(); q++) {
      if (!own[q].empty()) {
        P3 mid{0, 0, 0};
        for (const Tip* t : own[q]) mid = add(mid, t->at, 1 / double(own[q].size()));
        sets[q].mid = mid;
      }
      sets[q].own = std::move(own[q]);
    }
  }
  return sets;
}
/** The round masses that hold the tips of a bush, so many of them, drawn to the very height and width it has. */
List<Clump> clumps(const Bush& b, int n) {
  if (!b.own.empty()) return some(b.own, max(1, n));
  const double flat = b.p.squash, crown = b.plant.crown, clear = b.plant.clear;
  // (spikes of flowers stand above the leaves)
  const double height = b.plant.height * (1 - b.p.head * 0.9);
  List<Clump> out = map(gathered(b.tips, spaced(b.tips, n)), [&](const Set& set) {
    double sum = 0;
    for (const Tip* t : set.own) { const P3 d = add(t->at, set.mid, -1); sum += dot(d, d); }
    const double r = sqrt(sum / double(max(std::size_t{1}, set.own.size()))) * 1.06 + b.twig * 0.4;
    return Clump{.at = set.mid, .size = {r, r * flat, r}};
  });
  // one more in the middle, so that they are one bush and not a bunch of balloons
  if (n > 3 && b.p.cards > 300) {
    P3 heart{0, 0, 0};
    for (const Tip& t : b.tips) heart = add(heart, t.at, 1 / double(b.tips.size()));
    const double r = crown * 0.66;
    out.back() = {.at = heart, .size = {r, min(r, (height - clear) * 0.42), r}};
  }
  // (their places are drawn out until they fill the height and the width it has, their roundness is left)
  double ky = INF, kx = INF;
  for (Clump& c : out) {
    const double q = min(1, (crown * 0.92) / c.size[0]), h = min(1, (height * 0.62) / c.size[1]);
    c.size = {c.size[0] * q, c.size[1] * min(q, h), c.size[2] * q};
    const double w = sqrt(c.at[0] * c.at[0] + c.at[2] * c.at[2]);
    ky = min(ky, (height - c.size[1]) / c.at[1]);
    if (w > crown * 0.1) kx = min(kx, (crown - c.size[0]) / w);
  }
  for (Clump& c : out) {
    const double y = c.at[1] * ky, x = kx < 9 ? kx : 1, h = c.size[1];
    c.at = {c.at[0] * x, clear > height * 0.06 ? max(y, h * 0.72) : lerp(y, min(y, h * 0.6), clamp(2 - y / h)), c.at[2] * x};
  }
  sort(out, [](const Clump& a, const Clump& c) { return c.size[0] * c.size[1] - a.size[0] * a.size[1]; });
  return out;
}

double shade(const Bush& b, double y, double deep) { return lerp(0.34, 1.08, smooth(-0.15, 0.95, y / b.plant.height)) * lerp(1, 0.55, deep); }
double swayAt(const Bush& b, double y) { return 0.09 * b.plant.height * pow(clamp(y / b.plant.height), 1.5); }

/** What is under the spikes of a bush of flowers far off: its crown as one shape of a few faces. */
void cushion(const Kit& k, const Bush& b, Sink& out) {
  const double crown = b.plant.crown, H = b.plant.height * (1 - b.p.head * 0.5) + 0.03, at[3] = {0, 1 - pow(0.5, 1.25), 1};
  const auto puff = noise3(hash(k.seed, "lumps"));
  List<List<P3>> rows;
  for (int j = 0; j < 3; j++) {
    const double h = at[j];
    rows.push_back(hoop({0, H * (0.15 + h * 0.7) - 0.03, 0}, 4, [&](int, double a) { return j == 2 ? 0 : crown * 0.7 * max(outline(b.p, h * 0.94 + 0.02), 0.12) * (1 + 0.22 * puff(cos(a) * 1.6 + 3.1, h * 2.2, sin(a) * 1.6)); }));
  }
  skin(out, rows, {.round = true, .tint = [&](int j) { return grey(lerp(0.55, 1.05, at[j])); }, .moves = [&](int j) { return P3{swayAt(b, H * at[j]), 0, 0.5}; }});
}
/** Those stems of a bush, as many as show. */
void drawStems(const Kit& k, const Bush& b, const List<Limb>& limbs, Sink& bark, int many) {
  const double fat = k.by(1, 2.1);
  for (int q = 0; q < min(many, static_cast<int>(limbs.size())); q++) {
    const Limb& l = limbs[q];
    const double thin = l.r[0] * fat, least = b.plant.height * k.at(0.0015, 0.003, 0.006);
    const int sides = k.at(thin > 0.05 ? 6 : thin > 0.018 ? 4 : 3, 3, 3), last = static_cast<int>(l.line.size()) - 1;
    List<int> within, at{0};
    for (int i = 1; i < last; i++) within.push_back(i);
    append(at, some(within, k.at(3, 1, 0))), at.push_back(last);
    const List<P3> line = map(at, [&](int i) { return l.line[i]; });
    List<double> r = map(at, [&](int i) { return max(l.r[i] * fat, least); });
    r.back() *= 0.5;
    bark.tube(line, r, sides, [&](int i) { return P3{swayAt(b, line[i][1]), 0, roll2(k.seed, q, 31)}; }, [&](int i) { return grey(lerp(0.55, 1, smooth(0, 0.7, line[i][1] / b.plant.height))); });
  }
}
/** The lumps of a bush far off: what grows about seven places in it, each as large as nearly all of that; where it has a shape of its own, so many beads to each of its flames. */
List<Clump> farLumps(const Bush& b) {
  List<Clump> lumps;
  if (!b.own.empty()) {
    const int n = b.own.size() > 4 ? 1 : b.own.size() > 1 ? 2 : 4;
    for (const Clump& c : b.own) for (int q = 0; q < n; q++) {
      const double t = (q + 0.45) / n, r = flame(t) * c.size[0], half = (long_(add(*c.to, c.at, -1)) / n) * 0.62;
      const P3 d = acrossOf(c, t)[2];
      const double flat = max(r, half * sqrt(d[0] * d[0] + d[2] * d[2]));
      lumps.push_back({.at = spine(c, t), .size = {flat, max(r * 0.8, half * d[1]), flat}, .to = d});
    }
    return lumps;
  }
  for (const Set& set : gathered(b.tips, spaced(b.tips, 7))) if (!set.own.empty()) {
    double level = 0, up = 0;
    for (const Tip* t : set.own) { const P3 d = add(t->at, set.mid, -1); level += (d[0] * d[0] + d[2] * d[2]) / 2, up += d[1] * d[1]; }
    const auto out = [&](double sum) { return sqrt(sum / double(set.own.size())) * 2.3 + b.twig * 0.6; };
    const double r = out(level);
    lumps.push_back({.at = set.mid, .size = {r, max(out(up), r * 0.5), r}});
  }
  // (spikes of flowers stand above the leaves, all of them together)
  const double head = b.p.head, height = b.plant.height, crown = b.plant.crown;
  if (head != 0) lumps[0] = {.at = {0, height * (1 - head * 0.85), 0}, .size = {crown * 0.9, height * head * 0.9, crown * 0.9}, .to = UP};
  return lumps;
}
/** A bush far off: each lump of it a few cards as large as it is, that cross in its middle along the way it stands out of the bush, so many of them in flower. Its outline is that of the bush near by, from wherever one looks. */
void drawFar(const Kit& k, const Bush& b, Sink& leaves, Sink* flowers, int many, int bloom) {
  const List<Clump> lumps = farLumps(b);
  const P3 heart{0, b.plant.height * 0.25, 0};
  const auto blooming = [&](int n) { return floor((double(n) * bloom) / many); };
  int n = 0;
  for (int i = 0; i < static_cast<int>(lumps.size()); i++) {
    const Clump& c = lumps[i];
    const P3 out = unit(add(add(c.at, heart, -1), UP, c.size[1] * 0.3)), go = c.to ? *c.to : unit(add(out, UP, 0.5)), x = about(square(go), go, roll2(k.seed, i, 41) * TAU), y = cross(go, x);
    const int mine = static_cast<int>(floor((double(i + 1) * many) / double(lumps.size()))) - n, across = mine > 2 ? mine - 1 : mine;
    const auto reach = [&](const P3& d) { return b.p.airy / long_({d[0] / c.size[0], d[1] / c.size[1], d[2] / c.size[2]}); };
    for (int q = 0; q < mine; q++, n++) {
      const double a = (double(q) / across) * PI;
      const P3 side0 = add(add(NONE, x, cos(a)), y, sin(a)), up = q < across ? go : cross(go, side0), side = dot(cross(side0, up), out) < 0 ? dyed(side0, -1) : side0;
      const double high = reach(up), wide = reach(side), v = shade(b, c.at[1] + c.size[1] * 0.4, 0) * (0.74 + 0.2 * roll2(k.seed, n, 45)), s0 = swayAt(b, c.at[1]);
      const bool blooms = flowers && (b.p.head != 0 ? !i : blooming(n + 1) > blooming(n));
      spray(blooms ? *flowers : leaves, add(c.at, up, -high), up, side, high * 2, wide * 2, unit(add(out, cross(side, up), 0.35)), grey(v * 0.72), grey(v * 1.05), {s0 * 0.7, 0, 0.5}, {s0, 0.02, roll2(k.seed, i, 46)});
    }
  }
}
struct Twigs { double open = 0, aspect = 0, size = 1, hang = 0; };
/** Twigs with leaves at those tips, as cards. */
void drawTwigs(const Kit& k, const Bush& b, const List<Tip>& tips, Sink& leaves, int many, const Twigs& o) {
  const double each = many / double(tips.size()), full = sqrt(either(b.p.cards, many) / many), len = b.twig * lerp(1, full, 0.8) * o.size, over = len - b.twig;
  double owed = 0;
  for (int i = 0; i < static_cast<int>(tips.size()); i++) {
    const Tip& t = tips[i];
    owed += each;
    for (int j = 0; owed >= 1; j++, owed--) {
      const auto roll = [&](int q) { return roll2(k.seed, i * 16 + j, q); };
      const double turn = j * GOLD + roll(41) * TAU, lay = j ? o.open * (0.65 + 0.7 * roll(42)) : 0.15;
      const P3 x = square(t.way), y = cross(t.way, x), side0 = add(add(NONE, x, cos(turn)), y, sin(turn));
      P3 d = unit(add(add(add(NONE, t.way, cos(lay)), side0, sin(lay)), {0, -1, 0}, o.hang));
      if (dot(d, t.out) < 0) d = unit(add(d, t.out, -dot(d, t.out) * 1.4));
      const P3 foot = add(add(t.at, t.way, -b.twig * (j ? 0.15 + 0.55 * roll(43) : 0.3)), d, -over * 0.7), end = add(foot, d, len), c = cross(d, t.out), flat = dot(c, c) > 0.02 ? unit(c) : side0, face = about(flat, d, (roll(44) - 0.5) * 1.7), front = cross(face, d);
      const double v = shade(b, (foot[1] + end[1]) / 2, t.deep) * (0.88 + 0.24 * roll(45)), s0 = swayAt(b, max(0, foot[1])), ground = max(0, 0.02 - end[1]);
      spray(leaves, add(foot, UP, ground), d, face, len, len * o.aspect, unit(add(add(t.out, UP, 0.15), front, dot(front, t.out) < 0 ? -0.25 : 0.25)), grey(v * 0.62), grey(v), {s0, 0.004, roll(46)}, {s0 + 0.02, min(0.05, len * 0.08), roll(46)});
    }
  }
}
/** A mass far off: a tub of a few faces with a lid to it, a dozen triangles. */
void tub(const Kit& k, Sink& out, const Bush& b, const Clump& c, double v, int i) {
  const double x = c.at[0], y = c.at[1], z = c.at[2], h = c.size[1], a = i * 0.9;
  constexpr double up[] = {-0.8, 0.3, 1}, wide[] = {0.82, 1, 0}, lit[] = {0.84, 0.98, 1.05};
  const bool cut = k.look.leaves == "shards";
   // (of shards no two are alike, or a heath is a yard full of boxes)
  const auto off = [&](int j, int e) { return cut ? 0.84 + 0.28 * roll2(k.seed, i * 16 + j * 4 + e % 4, 49) : 1.0; };
  List<List<P3>> rows;
  for (int j = 0; j < 3; j++) rows.push_back(map(hoop({x, max(-0.03, y + h * up[j]), z}, 4, [&](int e, double) { return c.size[0] * wide[j] * 1.15 * off(j, e); }), [&](const P3& p) { const P3 d = add(p, c.at, -1); return P3{x + d[0] * cos(a) - d[2] * sin(a), p[1], z + d[0] * sin(a) + d[2] * cos(a)}; }));
  skin(out, rows, {.round = true, .tint = [&](int j) { return grey(v * lerp(0.74, 1.14, smooth(-0.1, 0.9, (y + h * up[j]) / b.plant.height)) * lit[j]); }, .moves = [&](int j) { return P3{swayAt(b, max(0, y + h * (j - 1))), 0.01, roll2(k.seed, i, 48)}; }});
}
using Clumps = List<const Clump*>;
/** The same bush as round masses: what of one lies within another of `all` is left out. */
void drawMasses(const Kit& k, const Bush& b, Sink& leaves, const Clumps& list, Call<int(int)> cuts, double rough, const Clumps& all) {
  const auto lumps = noise3(hash(k.seed, "mass"));
  const bool sharp = k.look.facet, cut = k.look.leaves == "shards";
  const double height = b.plant.height;
  for (int i = 0; i < static_cast<int>(list.size()); i++) {
    const Clump& c = *list[i];
    const double v = 0.96 + 0.08 * roll2(k.seed, i, 47), f = 1.9 + 0.2 * i;
    const std::size_t from = leaves.idx.size();
    if (c.to) {
      const int rows = k.at(sharp ? 6 : 9, 4, 2), sides = k.at(sharp ? 7 : 12, 6, 4);
      const double torn = rough * (c.bow ? 4 : 1.5);
      List<List<P3>> on;
      for (int j = 0; j <= rows; j++) {
        const double t = double(j) / rows;
        const P3 mid = spine(c, t);
        const auto across = acrossOf(c, t);
        List<P3> row;
        for (int q = 0; q < sides; q++) {
          const double a = (double(q) / sides) * TAU, r = j == rows ? 0 : flame(t) * c.size[0] * k.at(1, 1.05, 1.15) * (c.bow && k.lod < 2 && j ? (j % 2 ? 1.1 : 0.86) : 1) * (1 + torn * lumps(cos(a) * 1.7 + i * 3.3, t * 3.5, sin(a) * 1.7) + (sharp ? 0.09 * ((q + j) % 2) : 0));
          const P3 p = add(add(mid, across[0], cos(a) * r), across[1], sin(a) * r);
          row.push_back({p[0], max(p[1], -0.02), p[2]});
        }
        on.push_back(std::move(row));
      }
      skin(leaves, on, {.round = true, .uv = [&](int j, int q) { return V2{(double(q) / sides) * TAU * c.size[0], (double(j) / rows) * c.size[1]}; },
        .tint = [&](int j) { return grey(v * lerp(0.62, 1.12, double(j) / rows)); }, .moves = [&](int j) { return P3{swayAt(b, (double(j) / rows) * c.size[1]), 0.01, roll2(k.seed, i, 48)}; }});
      continue;
    }
    if (k.lod == 2) { tub(k, leaves, b, c, v, i); continue; }
    mass(leaves, c.at, {c.size[0], 0, 0}, {0, c.size[1], 0}, {0, 0, c.size[2]}, cut ? (k.lod || all.size() > 3 ? 1 : 2) : cuts(i), {
      // (crumpled, where all the light on it goes by how it lies)
      .lump = [&](const P3& w) { return 1 + rough * lumps(w[0] * f + i * 3.3, w[1] * f, w[2] * f) + (cut ? 0.12 * lumps(w[0] * 5.3 + i * 7.1, w[1] * 5.3, w[2] * 5.3) : 0); },
      .tint = [&](const P3& p, const P3& n) { return grey(v * lerp(sharp ? 0.6 : 0.62, 1.12, smooth(-0.1, 0.9, p[1] / height)) * lerp(0.74, 1.05, smooth(-0.9, 0.5, n[1]))); },
      .moves = [&](const P3& p) { return P3{swayAt(b, max(0, p[1])), 0.01, roll2(k.seed, i, 48)}; },
    });
    const List<int> kept(leaves.idx.begin() + static_cast<std::ptrdiff_t>(from), leaves.idx.end());
    leaves.idx.resize(from);
    const auto within = [&](int q) {
      const double x = leaves.pos[q * 3], y = leaves.pos[q * 3 + 1], z = leaves.pos[q * 3 + 2];
      return y < -0.05 || env::some(all, [&](const Clump* d) { return d != &c && !d->to && ((x - d->at[0]) * (x - d->at[0])) / (d->size[0] * d->size[0]) + ((y - d->at[1]) * (y - d->at[1])) / (d->size[1] * d->size[1]) + ((z - d->at[2]) * (z - d->at[2])) / (d->size[2] * d->size[2]) < 0.8; });
    };
    for (std::size_t q = 0; q < kept.size(); q += 3) if (!(within(kept[q]) && within(kept[q + 1]) && within(kept[q + 2]))) leaves.tri(kept[q], kept[q + 1], kept[q + 2]);
  }
}
struct Place { P3 at{}, out{}; };
/** Where a way out of a mass comes through its skin, seen from outside: places for flowers and berries. */
List<Place> upon(const List<Clump>& list, uint32_t seed, int n, double low) {
  List<Place> found;
  for (int i = 0; static_cast<int>(found.size()) < n && i < n * 6; i++) {
    const Clump& c = list[static_cast<std::size_t>(i) % list.size()];
    const P3 w = way(i * GOLD + roll2(seed, i, 51), 0);
    if (c.to) {
      const double t = lerp(0.12, 0.9, roll2(seed, i, 52));
      found.push_back({add(spine(c, t), w, flame(t) * c.size[0] * 0.97), unit(add(w, UP, 0.35))});
      continue;
    }
    const double u = lerp(low, 1, roll2(seed, i, 52));
    const P3 o{w[0] * sqrt(1 - u * u), u, w[2] * sqrt(1 - u * u)}, at{c.at[0] + o[0] * c.size[0] * 0.95, c.at[1] + o[1] * c.size[1] * 0.95, c.at[2] + o[2] * c.size[2] * 0.95};
    if (at[1] > 0.03 && every(list, [&](const Clump& d) { return &d == &c || ((at[0] - d.at[0]) * (at[0] - d.at[0]) + (at[2] - d.at[2]) * (at[2] - d.at[2])) / (d.size[0] * d.size[0]) + ((at[1] - d.at[1]) * (at[1] - d.at[1])) / (d.size[1] * d.size[1]) > 0.85; })) found.push_back({at, o});
  }
  return found;
}

/** A splinter of three corners that stands up out of what it grows from, dark at its foot. */
void splinter(const Kit& k, const Bush& b, Sink& out, const P3& foot, const P3& up, double l, double wide, int i, double v) {
  const P3 side = about(square(up), up, roll2(k.seed, i, 71) * TAU), face = unit(add(cross(side, up), UP, 0.5));
  const double s0 = swayAt(b, max(0, foot[1]));
  const int n = out.count();
  for (const double q : {-0.5, 0.5}) out.vertex(add(foot, side, wide * q), face, {q + 0.5, 0}, grey(v * 0.55), P3{s0, 0, 0.5});
  out.vertex(add(foot, up, l), face, {0.5, 1}, grey(v * 1.1), P3{s0 + 0.02, 0.02, roll2(k.seed, i, 72)}), out.tri(n, n + 1, n + 2);
}
/** A low peak that rises from the skin of a mass, lit as that is and as broad from every side: what stood off it by itself would be a spike to whoever sees it from its edge. */
void peak(const Kit& k, const Bush& b, Sink& to, const P3& at, const P3& out, double l, int i) {
  const P3 x = square(out), y = cross(out, x), foot = add(at, out, -0.3 * l), move{swayAt(b, max(0, at[1])), 0.01, roll2(k.seed, i, 72)};
  const double a0 = roll2(k.seed, i, 71) * TAU, v = lerp(0.6, 1.12, smooth(-0.1, 0.9, at[1] / b.plant.height)) * lerp(0.74, 1.05, smooth(-0.9, 0.5, out[1]));
  const int n = static_cast<int>(to.count());
  for (int e = 0; e < 3; e++) { const double a = a0 + (e * TAU) / 3; to.vertex(add(add(foot, x, 0.85 * l * cos(a)), y, 0.85 * l * sin(a)), out, {e * 0.5, 0}, grey(v), move); }
  to.vertex(add(at, unit(add(out, UP, 0.25)), 0.26 * l), out, {0.5, 1}, grey(v * 1.08), move);
  for (int e = 0; e < 3; e++) to.tri(n + e, n + (e + 1) % 3, n + 3);
}
/** What is no higher than a knee, of shards: no lump, but an open tuft of splinters that point up, and at its edge outward. `bloom`: how many in ten are of its flowers. */
void tuft(const Kit& k, const Bush& b, Sink& leaves, Sink* flowers, double bloom) {
  const int n = static_cast<int>(k.at(120, 44, 15));
  const double H = b.plant.height, R = b.plant.crown;
  for (int i = 0; i < n; i++) {
    const double u = sqrt((i + 0.5) / n);
    const P3 o = way(i * GOLD);
    const auto roll = [&](int q) { return roll2(k.seed, i, q); };
    const double l = H * lerp(1.15, 0.7, u * u) * (0.7 + 0.5 * roll(73));
    splinter(k, b, flowers && roll(74) * 10 < bloom ? *flowers : leaves, {o[0] * u * R * 0.85, -0.02, o[2] * u * R * 0.85}, unit(add(add(UP, o, u * 0.75), way(roll(75) * TAU), 0.32)), l, min(l * k.at(0.5, 0.5, 0.9), R * k.at(0.2, 0.33, 0.9)) * (0.75 + 0.5 * roll(76)), i, 1.25 + 0.3 * roll(77));
  }
}

/** Whether a bush is known from afar by its flowers' own shapes: a heath that is all bloom, spikes that stand above the leaves. */
bool whole(const Dress::Flower& f, const Numbers& p) { return orElse(f.share, 0) > 0.5 || p.head != 0; }

/** The flowers of a bush whose leaves are cards, or its berries. */
void drawFlowers(Kit& k, const Bush& b, const Dress::Flower& f) {
  // (one tint cannot be right for a part that is white in May and red in September: from a little way off, such flowers only colour the leaves)
  const bool solid = f.berry || f.umbel, all = whole(f, b.p);
  Sink& part = k.part("flowers", {{.color = f.color, .varies = {}, .turns = f.turns, .kind = solid ? "matte" : "leaf", .surface = {}, .picture = solid ? Opt<Str>() : orElse(f.picture, "blossom"), .both = true}, orElse(f.share, 0.1)});
  const int n = static_cast<int>(round(k.at(f.many * k.by(1, f.umbel ? 1 : 0.6), all ? max(18, orElse(f.share, 0) * 110) : f.turns ? 0 : f.many * 0.24, 0)));
  const double size = min(f.size * k.by(1, 1.4) * k.at(1, all ? 1.7 : 1.2, 0), b.plant.height * 0.6);
  const List<Tip> on = some(filter(b.tips, [&](const Tip& t) { return t.deep < 0.45 && t.out[1] > orElse(f.low, -0.3); }), n);
  for (int i = 0; i < n; i++) {
    // (more flowers than twigs: a second and a third sit lower along the same ones)
    const Tip& t = on[static_cast<std::size_t>(i) % on.size()];
    const int round = i / static_cast<int>(on.size());
    const P3 at = add(add(t.at, t.way, b.twig * ((f.berry ? 0.15 : 0.35) - 0.45 * round)), way(i * GOLD), b.twig * 0.4 * min(1, round)), out = unit(add(t.out, UP, 0.3));
    const double v = shade(b, at[1], 0) * (0.95 + 0.2 * roll2(k.seed, i, 54)), s0 = swayAt(b, at[1]);
    if (f.umbel) for (int q = 0; q < 4; q++) {
      // four small plates to a head, near enough level
      const P3 face = unit(add(add(UP, t.out, 0.75), way(i * 2.3), 0.2)), x = square(face), y = cross(face, x);
      const double a = q * 2.09 + i;
      const P3 c = add(add(at, UP, size * 0.5), add(add(NONE, x, cos(a)), y, sin(a)), q ? size * 0.3 : 0);
      part.moves = {s0, 0.02, roll2(k.seed, i, 55)}, part.tint = grey(v * 1.05), button(part, add(c, face, q ? 0 : size * 0.05), face, size * (q ? 0.26 : 0.3), 5, 0.22, grey(v * 0.8));
    } else if (f.berry && !k.lod) for (int q = 0; q < 3; q++) part.moves = {s0, 0.02, roll2(k.seed, i, 55)}, part.tint = grey(v), button(part, add(at, add(way(q * 2.1 + i), t.out, 0.8), size * 1.4), out, size, 4, 0.9, grey(v * 0.55));
    else {
      const P3 w = unit(add(t.way, out, 0.8)), c = cross(w, out), side = dot(c, c) > 0.02 ? unit(c) : square(w);
      spray(part, add(at, w, -size * 0.4), w, about(side, w, (roll2(k.seed, i, 56) - 0.5) * 1.6), size, size * orElse(f.aspect, 0.8), out, grey(v * 0.8), grey(v * 1.1), {s0, 0, 0.5}, {s0 + 0.02, 0.02, roll2(k.seed, i, 55)});
    }
  }
}
Mesh shrubMesh(const Species& s, int variant, const PlantOptions& of) {
  const Look& look = of.look;
  const int lod = of.lod;
  const Bush& b = bushOf(s, variant);
  Kit k(s, variant, look, lod);
  const Numbers& p = b.p;
  const Dress& d = DRESS().at(s.id);
  const Dress::Flower* const f = d.flower ? &*d.flower : nullptr;
  Sink& bark = k.part("bark", {{.color = d.bark, .varies = {}, .turns = {}, .kind = "matte", .surface = s.bark}, {}});
  const int stems = static_cast<int>(round(k.by(p.show, min(p.show, p.few))));
  const double H = b.plant.height, crown = b.plant.crown;
  const auto done = [&] { return k.mesh(b.plant, k.at(0.98, 0.98, 0.965)); };
  if (k.drawn) {
    Sink* const twigs = d.bare && lod < 2 ? &k.part("twigs", {{.color = d.bark, .varies = {}, .turns = {}, .kind = "matte", .surface = {}, .picture = "bare", .both = true}, {}}) : nullptr;
    Sink& leaves = k.leaves();
    const int cards = static_cast<int>(round(k.at(p.cards * k.by(1, 0.45), min(125, p.cards * 0.34), 0)));
    drawStems(k, b, b.limbs, bark, static_cast<int>(k.at(stems, min(stems, 4), min(p.few, s.clear > 0.1 ? 2 : 1))));
    if (lod == 2) {
      const double share = f ? orElse(f->share, 0) : 0;
      const int many = static_cast<int>(floor((40 - k.spent()) / 2.0));
      Sink* const flowers = f ? &k.part("flowers", {{.color = f->color, .varies = {}, .turns = f->turns, .kind = "leaf", .surface = {}, .picture = orElse(f->picture, "blossom")}, share}) : nullptr;
      drawFar(k, b, leaves, flowers, many, f && whole(*f, p) ? static_cast<int>(round(many * share)) : 0);
      return done();
    }
    if (twigs) { const int n = k.at(40, 16, 0); drawTwigs(k, b, some(b.tips, n), *twigs, n, {.open = 0.5, .aspect = 0.8, .size = 1.7 * sqrt(k.at(40, 26, 0) / p.cards)}); }
    if (f) drawFlowers(k, b, *f);
    // (the leaves take what is left of what a bush may cost)
    drawTwigs(k, b, b.tips, leaves, min(cards, static_cast<int>(floor((k.at(1490, 348, 0) - k.spent()) / 2.0))), {.open = p.open, .aspect = p.aspect, .hang = p.hang});
    return done();
  }
  Sink& leaves = k.leaves("leaf");
  const bool bloom = f && orElse(f->share, 0) > 0.5, head = p.head != 0;
  Sink* flowers = nullptr;
  // (a triangle of white blossom is as large as many flowers with the leaves between them, or it is a hole that the sky shows through)
  const bool white = look.leaves == "shards" && f && !bloom && !head && std::stoi(Str(f->color.substr(5)), nullptr, 16) > 200;
  if (f) {
    const auto among = [&](const Str& c, size_t q) -> Str { return white ? blend(s.leaves[q] ? Str(*s.leaves[q]) : c, c, 0.2) : c; };
    Opt<Year> turns = f->turns;
    if (turns) for (size_t q = 0; q < 4; q++) if ((*turns)[q]) { if (q == 3 && !s.leaves[3]) (*turns)[q].reset(); else (*turns)[q] = among(Str(*(*turns)[q]), q); }
    flowers = &k.part("flowers", {{.color = among(Str(f->color), 1), .varies = {}, .turns = turns, .kind = "matte"}, orElse(f->share, 0.1) * (bloom || head ? 1 : 0.4)});
  }
  Sink& petals = flowers ? *flowers : leaves;
  if (lod == 2 && (p.sheaf != 0 || head)) {
    // (what bristles near by bristles far off)
    List<List<P3>> l;
    if (p.sheaf != 0) for (const Limb& q : some(b.limbs, 11)) l.push_back({q.line.front(), q.line.back()});
    else for (int i = 0; i < 8; i++) {
      const double u = sqrt((i + 0.5) / 8);
      const P3 o = way(i * GOLD);
      l.push_back({{o[0] * u * crown * 0.5, H * 0.3, o[2] * u * crown * 0.5}, {o[0] * u * crown, H * lerp(1, 0.7, u), o[2] * u * crown}});
    }
    for (int i = 0; i < static_cast<int>(l.size()); i++) (p.sheaf != 0 && i % 4 != 1 ? leaves : petals).tube(l[i], {H * 0.055, 0}, 3, [&](int j) { return P3{j * swayAt(b, H), 0, roll2(k.seed, i, 26)}; }, [&](int j) { return grey(j ? 1.1 : 0.7); });
    if (head) cushion(k, b, leaves);
    return done();
  }
  if (p.sheaf != 0) {
    // a sheaf of whips has no masses: each cane is a thick green blade, and its flowers sit along it
    const List<Limb> show = some(b.limbs, static_cast<int>(k.at(p.sheaf, 9, 0)));
    const List<double> radii = map(k.at(List<double>{0.6, 0.9, 1, 0.75, 0}, List<double>{0.6, 1, 0}, List<double>()), [&](double v) { return v * H * k.at(0.026, 0.05, 0); });
    for (int i = 0; i < static_cast<int>(show.size()); i++) leaves.tube(some(show[i].line, k.at(5, 3, 0)), radii, k.at(4, 4, 3), [&](int q) { return P3{swayAt(b, H * 0.25 * q), 0, roll2(k.seed, i, 26)}; }, [&](int q) { return grey(lerp(0.6, 1.1, q / 4.0) * (0.9 + 0.2 * roll2(k.seed, i, 27))); });
    if (f) for (int i = 0; i < k.at(58, 16, 0); i++) {
      const List<P3>& l = show[static_cast<std::size_t>(i) % show.size()].line;
      const double t = lerp(3, 7.7, roll2(k.seed, i, 28));
      const int q = static_cast<int>(min(7, floor(t)));
      const P3 at = between(l[q], l[q + 1], t - q), o = way(i * GOLD, 0.2);
      petals.moves = {swayAt(b, at[1]), 0, 0.5}, button(petals, add(at, o, H * 0.024), o, f->size * k.at(0.36, 0.5, 0), 5, 0.7, grey(0.85));
    }
    return done();
  }
  if (look.leaves == "shards" && s.height[1] <= 1 && !head) {
    // (what sheds its leaves has its wood in it, or nothing were left in winter)
    if (d.bare) drawStems(k, b, b.limbs, bark, static_cast<int>(k.at(min(p.show, 10), min(p.show, 5), 0)));
    return tuft(k, b, leaves, flowers, bloom ? 4.5 : 0), done();
  }
  List<Clump> great = clumps(b, static_cast<int>(k.at(p.lumps, min(p.lumps, b.own.empty() ? 3 : 5), s.clear > 0.1 ? 2 : 3)));
  // (from some way off the lower ones of shards go down before its stems, or it is a hat on a stick)
  if (look.leaves == "shards" && lod && s.clear > 0.1) for (Clump& c : great) if (const double low = c.at[1] - c.size[1]; !c.to && low > 0 && low < 0.5 * H) { const double by = low * k.at(0, 0.3, 0.42); c.at[1] -= by, c.size[1] += by; }
  // (small puffs on the shoulders of the great ones: a crown of a few balls alone is a bunch of balloons)
  List<Clump> list = great;
  if (!lod && b.own.empty() && !look.facet) {
    int i = 0;
    for (const Place& on : upon(great, hash(k.seed, "puffs"), 8, 0.05)) {
      const double r = great[static_cast<std::size_t>(i) % great.size()].size[0] * lerp(0.36, 0.52, roll2(k.seed, i, 64));
      list.push_back({.at = add(on.at, on.out, -r * 0.45), .size = {r, r * 0.85, r}}), i++;
    }
  }
  // (first those that come out of the ground and keep within its leaves above their lowest: none sticks out of a smooth crown, nor loops out of it and in again. One whose leaves reach the ground does without the rest)
  const double foot = minOf(map(great, [](const Clump& c) { return c.at[1] - c.size[1]; }));
  const auto within = [&](const P3& at) { return env::some(great, [&](const Clump& c) { const P3 v = add(at, c.at, -1), q{v[0] / c.size[0], v[1] / c.size[1], v[2] / c.size[2]}; return !c.to && dot(q, q) < 0.9; }); };
  List<std::pair<int, const Limb*>> over;
  for (const Limb& l : b.limbs) {
    int out = 0;
    for (const P3& at : l.line) if (at[1] > foot + 0.2 * great[0].size[1] && !within(at)) out++;
    over.push_back({out + (within(l.line.back()) ? 0 : static_cast<int>(l.line.size())) + (l.line[0][1] > H * 0.08 ? 100 : 0), &l});
  }
  sort(over, [](const auto& x, const auto& y) { return x.first - y.first; });
  List<Limb> limbs;
  for (const auto& [out, l] : over) if (d.bare || s.clear > 0.1 || !out) limbs.push_back(*l);
  drawStems(k, b, limbs, bark, static_cast<int>(k.at(d.bare ? min(p.show, 10) : min(stems, 7), d.bare ? min(p.show, 5) : min(p.few, 2), s.clear > 0.1 ? 1 : 0)));
  // (the great ones round, so far as there are triangles for it once each of the rest has the fewest it can)
  const auto fine = [&](int i) { return lod || (look.facet && i) || k.spent() + 300 + 70 * (static_cast<int>(list.size()) - i) + (f ? 220 : 0) > 1480 ? 1 : 2; };
  const double rough = look.facet ? 0.3 : 0.09;
  Clumps all, green, bright;
  for (std::size_t i = 0; i < list.size(); i++) all.push_back(&list[i]), (i % 3 == 1 ? green : bright).push_back(&list[i]);
  // (a heath in flower is more flower than leaf: whole masses of it are)
  if (bloom) drawMasses(k, b, petals, bright, fine, rough, all), drawMasses(k, b, leaves, green, fine, rough, all);
  else drawMasses(k, b, leaves, all, fine, rough, all);
  // (and in places the skin of what is higher rises, or it would be a boulder)
  if (look.leaves == "shards" && !head) {
    int i = 0;
    for (const Place& on : upon(list, hash(k.seed, "splinters"), static_cast<int>(k.at(14, 6, min(3, floor((40 - k.spent()) / 3.0)))), 0)) peak(k, b, leaves, on.at, on.out, H * lerp(0.12, 0.2, roll2(k.seed, i, 78)), i), i++;
  }
  // (what is white in May and black in September is not drawn where one tint has to do for all the year)
  if (f && !bloom && (!lod || !f->turns || head)) {
    // (on a crumpled skin a round button is a ball that somebody threw there: twice as many small splinters)
    const bool cut = look.leaves == "shards" && !head && !f->umbel;
    const int many = static_cast<int>(round(k.at(min(head ? 20 : 34, f->many * 0.42), head ? 6 : 8, 0))) * (cut ? 2 : 1);
    const double size = f->size * (f->berry ? 2.4 : 0.42) * (lod && !head ? 1.7 : 1) * (cut ? 0.66 : 1);
    int i = 0;
    for (const Place& on : upon(list, hash(k.seed, "flowers"), many, orElse(f->low, -0.1))) {
      const P3 &at = on.at, &out = on.out;
      const double z = size * (0.75 + 0.5 * roll2(k.seed, i, 58));
      petals.moves = {swayAt(b, at[1]), 0, roll2(k.seed, i, 57)}, petals.tint = grey(1.05);
      if (head) {
        const P3 up = unit(add(out, UP, 0.9));
        const double l = H * p.head * lerp(0.75, 1.15, roll2(k.seed, i, 59));
        leaves.moves = petals.moves, leaves.tube({add(at, up, -l * 0.1), add(at, up, l * 0.38)}, {0.012, 0.012}, 3);
        petals.tube({add(at, up, l * 0.35), add(at, up, l * 0.55), add(at, up, l)}, {0.01, l * 0.13, 0}, lod ? 3 : 5, nullptr, [](int q) { return grey(1 + 0.1 * q); });
      } else if (f->umbel) button(petals, at, unit(add(UP, out, 0.6)), z * 2, lod ? 5 : 8, 0.28, grey(0.84));
      else button(petals, at, out, z, cut ? 3 : lod ? 4 : 6, f->berry ? 0.9 : white ? 0.35 : 0.55, grey(0.84));
      i++;
    }
  }
  return done();
}

// ---- a hedge ---------------------------------------------------------------------------------------------
/** A length of hedge along x that its like joins at both ends: `unit` metres of it, whatever its height. */
Plant hedgeOf(const Species& s, int variant) {
  const double height = stream(hash(variant, s.id), "size").range(s.height[0], s.height[1]), unit = s.p.at("unit");
  return {.species = s.id, .variant = variant, .height = height, .trunk = height * s.girth * 0.5, .crown = unit / 2, .clear = 0, .solids = {BoxSolid{.at = {0, 0, 0}, .size = {unit, height * 0.95, s.p.at("deep")}, .yaw = 0}}};
}
Mesh hedgeMesh(const Species& s, int variant, const PlantOptions& of) {
  const Look& look = of.look;
  const int lod = of.lod;
  const Plant p = hedgeOf(s, variant);
  Kit k(s, variant, look, lod);
  Sink& leaves = k.leaves(k.drawn ? Opt<Str>() : "leaf");
  Sink& bark = k.part("bark", {{.color = DRESS().at(s.id).bark, .varies = {}, .turns = {}, .kind = "matte", .surface = s.bark}, {}});
  const double L = s.p.at("unit") / 2, D = s.p.at("deep") / 2, H = p.height, twig = s.p.at("twig");
  const auto wave = noise3(hash(k.seed, "clip"));
  // its outline across: a little wider at the foot than at the top, the corners rounded by the shears; the same at both ends of every length, so that any two meet
  const auto tall = [&](double x) { return H * (0.93 + 0.07 * (1 - (x / L) * (x / L)) * (0.5 + 0.9 * wave(x * 2, 1, 1))); };
  const auto across = [](double a) { const double c = cos(a), u = sin(a), q = 3.2, m = pow(pow(abs(c), q) + pow(abs(u), q), -1 / q); return V2{c * m, u * m}; };
  const auto at = [&](double x, double a, double puff) {
    const V2 on = across(a);
    const double z = on[0], y = on[1], end = 1 - (x / L) * (x / L), bump = 1 + puff * end * wave(x * 2.1, a * 1.4, 4);
    return P3{x, max(-0.05, (-0.04 + 1.04 * smooth(-0.55, 1, y)) * tall(x) * lerp(1, bump, 0.5)), z * D * lerp(1, 0.86, smooth(0, 1, y)) * bump};
  };
  // clipped so close that no light comes through: a shape for the far levels and the simple looks, and a dark heart behind the leaves of the others
  const auto block = [&](Sink& out, double in, double dark) {
    const bool full = in == 1;
    const int cols = full ? k.at(look.facet ? 7 : 10, 4, 1) : k.at(3, 1, 1), rows = full ? k.at(12, 6, 6) : k.at(6, 6, 4);
    const double a0 = -0.6, a1 = PI + 0.6, puff = k.at(look.facet ? 0.5 : 0.36, 0.2, 0);
    List<List<P3>> on;
    for (int i = 0; i <= cols; i++) {
      List<P3> row;
      for (int j = 0; j <= rows; j++) {
        const P3 q = at(lerp(-L, L, double(i) / cols) + (look.facet && i && i < cols ? 0.08 * (roll2(k.seed, i, j) - 0.5) : 0), lerp(a1, a0, double(j) / rows), puff);
        row.push_back({q[0], q[1] * lerp(in, 1, 0.5), q[2] * in});
      }
      on.push_back(std::move(row));
    }
    const auto tint = [&](const P3& q) { return grey(dark * lerp(0.5, 1.1, smooth(0, H, q[1]))); };
    const int from = out.count();
    skin(out, on, {.uv = [&](int i, int j) { return V2{on[i][j][0], on[i][j][1] + on[i][j][2]}; }, .tint = [&](int i, int j) { return tint(on[i][j]); }, .moves = [] { return P3{0.01, 0.01, 0.3}; }});
    // (lit as if it went on past its ends, as it does where another joins it)
    for (const int i : {0, cols}) for (int j = 0; j <= rows; j++) {
      const int q = (from + i * (rows + 1) + j) * 3;
      const P3 n = unit({0, out.nor[q + 1], out.nor[q + 2]});
      out.nor[q] = 0, out.nor[q + 1] = n[1], out.nor[q + 2] = n[2];
    }
    // its ends are closed for the last length of the line
    for (const int i : {0, cols}) {
      const int f = out.count();
      const P3 n{i ? 1.0 : -1.0, 0, 0};
      out.vertex({on[i][0][0], H * 0.45, 0}, n, {0, 0}, grey(0.7));
      for (const P3& q : on[i]) out.vertex(q, n, {q[2], q[1]}, tint(q));
      for (int j = 0; j < rows; j++) if (i) out.tri(f, f + 1 + j, f + 2 + j); else out.tri(f, f + 2 + j, f + 1 + j);
    }
  };
  if (!k.drawn) return block(leaves, 1, 1), k.mesh(Extent{.height = H});
  block(k.part("core", {{.color = *s.leaves[1], .varies = {}, .turns = s.leaves, .kind = "matte"}, 0.0}), k.at(0.74, 0.74, 0.8), k.at(0.36, 0.36, 0.5));
  const int total = static_cast<int>(k.at(round(k.by(560, 330)), 140, 12));
  const double size = k.at(twig * k.by(1, 1.25), twig * 1.7, H * 0.78);
  const bool far = lod == 2;
  for (int i = 0; i < total; i++) {
    // (so few that they are dealt out one by one: to either side and along the top)
    const double x = lerp(-L, L, far ? (i / 3 + 0.5) / 4 : (i + 0.5) / total), g = mod(i * 0.618034 + 0.2 * roll2(k.seed, i, 1), 1),
      a = far ? std::array{0.42, PI - 0.42, PI / 2}[i % 3] : g < 0.36 ? lerp(-0.6, 0.72, g / 0.36) : g < 0.72 ? lerp(PI + 0.6, PI - 0.72, (g - 0.36) / 0.36) : lerp(0.72, PI - 0.72, (g - 0.72) / 0.28), deep = lod ? 0 : 0.5 * roll2(k.seed, i, 2) * roll2(k.seed, i, 3);
    const P3 on = at(x, a, 0.12), out = unit({(roll2(k.seed, i, 4) - 0.5) * 0.5, on[1] / H - 0.45 + 0.4 * max(0, sin(a)), (on[2] / D) * 0.8}), side{1, 0, 0}, d = unit(add(far ? add(UP, out, 0.2) : add(out, UP, 0.55), side, (roll2(k.seed, i, 5) - 0.5) * 1.1)),
      foot = add(add(on, out, size * (far ? 0.03 : -0.12 - deep)), d, -size * (!far ? 0.45 : i % 3 == 2 ? 0.8 : 0.55)), c = cross(d, out);
    const double v = lerp(0.6, 1.08, smooth(0, H, on[1])) * lerp(1, 0.55, deep * 2) * (0.88 + 0.24 * roll2(k.seed, i, 6)), ground = max(0, 0.01 - foot[1] - min(0, d[1]) * size);
    spray(leaves, {clamp(foot[0], -L, L), foot[1] + ground, foot[2]}, d, about(dot(c, c) > 0.02 ? unit(c) : side, d, (roll2(k.seed, i, 7) - 0.5) * 1.3), size, size * 0.95, unit(add(out, UP, 0.15)), grey(v * 0.65), grey(v), {0.005, 0.004, roll2(k.seed, i, 8)}, {0.02, 0.02, roll2(k.seed, i, 8)});
  }
  for (int i = 0; i < k.at(6, 0, 0); i++) {
    const double x = lerp(-L, L, (i + 0.5) / 6), z = (roll2(k.seed, i, 10) - 0.5) * 0.3, r = 0.022 + 0.02 * roll2(k.seed, i, 11);
    bark.tube({{x, -0.02, z}, {x + 0.08 * (roll2(k.seed, i, 12) - 0.5), H * 0.35, z * 0.6}, {x + 0.2 * (roll2(k.seed, i, 13) - 0.5), H * 0.75, 0}}, {r, r * 0.8, r * 0.4}, 4, nullptr, [](int q) { return grey(0.5 + 0.15 * q); });
  }
  return k.mesh(Extent{.height = H});
}
}  // namespace

const Grower& shrub() {
  static const Grower grower{.plant = [](const Species& s, int variant) { return bushOf(s, variant).plant; }, .mesh = shrubMesh};
  return grower;
}
const Grower& hedge() {
  static const Grower grower{.plant = hedgeOf, .mesh = hedgeMesh};
  return grower;
}

}  // namespace env::flora::low
