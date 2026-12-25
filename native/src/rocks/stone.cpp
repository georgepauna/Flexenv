#include "stone.h"
#include "../maths.h"

namespace env::rocks {
namespace {
const Named<Nature>& NATURES() {
  static const Named<Nature> all{
    {"granite", {"blocks", {1.1, 1.05}, 0.06, 1, 0.035, 0.6, 0, 0.6, 0.6, 0, 0}},
    {"limestone", {"blocks", {1.3, 0.5}, 0.07, 1, 0.035, 0.3, 0.55, 0.4, 0.7, 0.5, 0.07}},
    {"sandstone", {"blocks", {2.3, 0.46}, 0.05, 0.8, 0.02, 0.5, 1, 0.5, 0.3, 0.1, 0.16}},
    {"slate", {"blocks", {1.6, 0.2}, 1.05, 1.1, 0.02, 0.08, 0, 0.1, 0.8, 0, 0.07}},
    {"basalt", {"columns", {0.4, 1.4}, 0, 1, 0.03, 0.18, 0, 0.15, 0.5, 0, 0}},
    {"chalk", {"blocks", {1.2, 0.6}, 0.03, 0.8, 0.02, 0.42, 0.4, 0.4, 0.8, 0.1, 0.05}},
    {"lava", {"blocks", {0.8, 0.7}, 0.1, 1.3, 0.04, 0.25, 0, 0.8, 1, 1, 0}},
    {"ice", {"blocks", {1.4, 1.5}, 0.12, 0.9, 0.02, 0.22, 0.1, 0.5, 0.45, 0, 0.04}},
    {"snow", {"none", {1, 1}, 0, 0, 0, 1, 0, 0, 0, 0, 0}},
    {"coral", {"none", {1, 1}, 0, 0, 0, 0.4, 0, 0.9, 0.5, 1, 0}},
  };
  return all;
}
const Named<Str>& LIKE() {
  static const Named<Str> all{{"redrock", "sandstone"}, {"scree", "granite"}, {"glacier", "ice"}, {"firn", "snow"}, {"salt", "chalk"}, {"reef", "coral"}, {"regolith", "granite"}, {"rust", "granite"}, {"ash", "lava"}, {"blacksand", "lava"}, {"chitin", "basalt"}, {"mycelium", "coral"}, {"dune", "sandstone"}, {"sand", "sandstone"}};
  return all;
}
}  // namespace

const Nature& natureOf(std::string_view stone) {
  if (const Nature* own = NATURES().find(stone)) return *own;
  if (const Str* like = LIKE().find(stone)) return NATURES().at(*like);
  return NATURES().at("granite");
}

Joints::Joints(const Nature& k, double unit, double turn, uint32_t seed, double bite, double round, double cell, double open)
    : unit(unit), bite(bite), round(round), cell(cell), beds(k.beds), across(max(k.apart[0] * unit, cell * 5)), upright(max(k.apart[1] * unit, cell * 5)), ox((seed & 1023u) * 0.37), oz(((seed >> 10) & 1023u) * 0.41), A(static_cast<int>(seed & 15u)), B(static_cast<int>((seed >> 5) & 15u)),
      up{-sin(k.dip) * cos(turn), cos(k.dip), -sin(k.dip) * sin(turn)}, blocks(k.breaks == "blocks"), columns(k.breaks == "columns") {
  const double gap = k.gap * unit * open;
  far = bite + max(gap, cell), deep = max(gap * 1.5, min(bite, max(bite * 0.5, cell)));
  // joints lie unevenly, each a little off its whole number; most of them are shut, and only a few gape
  const auto lines = [&](int set) {
    Lines l;
    for (int i = 0; i < LINES; i++) {
      l.at[i] = i - LINES / 2 + 0.24 * thrown(i, set + A, B + (i >> 4));
      const double w = 1.7 * thrown(i, B + 7, set + A + (i >> 4)) - 0.8 + 0.45 * open;
      l.gape[i] = gap * w > cell * 0.25 ? max(gap * w, cell * 0.75) : 0;
    }
    return l;
  };
  T = lines(4), V = lines(2);
  for (int i = 0; i < LINES; i++) soft[i] = max(0, thrown(i, B, A + 9 + (i >> 4)) + 0.15);
}
int Joints::cells(double p, double size, const Lines& l, int o) {
  int i = toInt(floor(p + LINES / 2 + 0.5));
  i = i < 1 ? 1 : i > LINES - 3 ? LINES - 3 : i;
  if (p < l.at[i]) i--;
  const double lo = (p - l.at[i]) * size, hi = (l.at[i + 1] - p) * size;
  const bool first = lo < hi;
  const double d = first ? lo : hi, open = l.gape[first ? i : i + 1];
  // (nobody stands so far off that there is no cell before the first)
  which[o] = i, away[o] = open - d, which[o + 1] = first ? max(i - 1, 0) : i + 1, away[o + 1] = d + open;
  return d > far ? 1 : 2;
}
double Joints::setBack(int salt, int i, int j) const {
  const double a = thrown(i + salt * 3, j * 5 + A, salt + B) * 0.5 + 0.5, t = (a > 0.68 ? 0.4 + (a - 0.68) * 1.8 : 0.08 * a) * (1 - 0.4 * beds) + beds * 0.7 * soft[j];
  const double back = t > 1 ? bite : t * bite;
  return back < cell * 0.35 ? 0 : back;
}
void Joints::lay(double x, double y, double z) {
  // (the warp keeps a joint from being ruled with a ruler)
  warp = 0.13 * lump(x / unit / 2.1 + ox, y / unit / 2.1, z / unit / 2.1 + oz);
  v = (x * up[0] + y * up[1] + z * up[2]) / upright + warp * min(1, (unit / upright) * 0.4);
}
Side Joints::sideOf(int salt, const P3& m) const {
  const double l = either(sqrt(m[0] * m[0] + m[2] * m[2]), 1);
  return {salt, {-m[2] / l, m[0] / l}, abs(m[0] * up[0] + m[1] * up[1] + m[2] * up[2]) < 0.8};
}
double Joints::broken(double s, const Side& side, double t, double share) {
  const double p = t / across + warp + side.salt * 7.31;
  const int m = cells(p, across, T, 2), h = side.beds && !columns ? nv : 1;
  double best = 1e9, core = 0;
  if (columns) {
    // six-sided, so what shows of each is a flat front between two slanted sides; each is broken off at heights of its own
    const double slant = min(across * 0.31, bite * 0.65) / 0.26;
    for (int i = 0; i < m; i++) {
      const int c = which[2 + i];
      const double a = T.at[c], b = T.at[c + 1], f = abs((p - a) / (b - a) - 0.5), q = v + thrown(c, A, side.salt) * 2;
      const int j = toInt(floor(q));
      const double e = s + share * ((f > 0.24 ? (f - 0.24) * slant : 0) + bite * 0.4 * max(0, thrown(c + side.salt, j, B) - 0.1)), g = i && away[3] > e ? away[3] : e;
      if (g < best) best = g;
    }
    return best;
  }
  for (int b = 0; b < h; b++) for (int i = 0; i < m; i++) {
    const double e = s + share * setBack(side.salt, which[2 + i], side.beds ? which[b] : 1), o = side.beds && away[b] > away[2 + i] ? away[b] : away[2 + i], g = round > 0 ? smax(e, o, round) : e > o ? e : o;
    if (g < best) best = g;
    if (b == 0 && i == 0) core = e + deep * share;
  }
  return best < core ? best : core;
}
double Joints::bed(double x, double y, double z) {
  if (!blocks) return 0;
  lay(x, y, z), cells(v, upright, V, 0);
  return thrown(which[0], B + 2, A) * 0.7 + 0.3 * lump(x * 0.3, v * 3, z * 0.3);
}

}  // namespace env::rocks
