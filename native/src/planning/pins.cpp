#include "pins.h"
#include "../land/index.h"
#include "../land/raster.h"
#include "../maths.h"

namespace env::planning {
namespace {
using constraint::Clearing, constraint::Forbid;
using Summit = constraint::Peak;
using Pool = constraint::Lake;
using Stream = constraint::River;

bool softly(const Constraint& c) { return c.visit([](const auto& p) { return p.soft.value_or(false); }); }
Str metres(double v) { return text(env::round(v)) + " m"; }
Str spot(const V2& p) { return "[" + text(env::round(p[0])) + ", " + text(env::round(p[1])) + "]"; }
V2 middle(const Ring& r) {
  const Rect b = boxOf(r);
  return {(b[0] + b[2]) / 2, (b[1] + b[3]) / 2};
}
Str saying(const Constraint& c) {
  if (const auto* ban = c.as<Forbid>()) return "no " + (ban->forbid == "steep" ? "steep ground" : ban->forbid) + " round " + spot(middle(ban->within));
  if (const auto* river = c.as<Stream>()) return "the river from " + spot(river->line.front()) + " to " + spot(river->line.back());
  if (const auto* peak = c.as<Summit>()) return "the peak at " + spot(peak->at);
  if (const auto* lake = c.as<Pool>()) return "the lake at " + spot(lake->at);
  return "the clearing at " + spot(c.as<Clearing>()->at);
}
Ring round(const V2& at, double radius) {
  const int n = 20;
  Ring out;
  for (int i = 0; i < n; i++) {
    const double a = (double(i) / n) * TAU;
    out.push_back({env::round((at[0] + radius * cos(a)) * 100) / 100, env::round((at[1] + radius * sin(a)) * 100) / 100});
  }
  return out;
}
/** How wide the foot of a summit is, where nobody says. */
double footOf(const Summit& p, const V2& size) { return p.radius ? *p.radius : clamp(p.height.value_or(60) * 2.3, 40, min(size[0], size[1]) * 0.45); }
/** Where a pin lies that is no line, and how far a place must be from it to be clear of it. */
struct Stands { V2 at{}; double reach = 0; bool open = false; };
Opt<Stands> standsAt(const Constraint& c) {
  if (const auto* p = c.as<Summit>()) return Stands{p->at, 8, false};
  if (const auto* l = c.as<Pool>()) return Stands{l->at, l->radius, false};
  if (const auto* o = c.as<Clearing>()) return Stands{o->at, o->radius, true};
  return {};
}

/** A land of the model on a raster of about a hundred and thirty points a side. By itself it takes a third of the time that it takes with the country round it, which sends it water. */
LandPtr trial(Model m, bool alone = false) {
  const double long_ = max(m.size[0], m.size[1]);
  double cell = m.grid.cell;
  while (cell * 2 <= long_ / 128) cell *= 2;
  m.grid.cell = cell, m.works.clear(), m.use.reset();
  if (alone) m.beyond = "void";
  return land::shape(std::make_shared<const Model>(std::move(m)));
}
List<int> pointsIn(const Land& l, const Ring& ring) {
  const double w = l.model->size[0], d = l.model->size[1];
  const Rect b = boxOf(ring);
  List<int> out;
  for (int j = static_cast<int>(max(0, ceil((b[1] + d / 2) / l.cell))); j <= min(l.nz - 1, (b[3] + d / 2) / l.cell); j++)
    for (int i = static_cast<int>(max(0, ceil((b[0] + w / 2) / l.cell))); i <= min(l.nx - 1, (b[2] + w / 2) / l.cell); i++) if (inside(ring, i * l.cell - w / 2, j * l.cell - d / 2)) out.push_back(j * l.nx + i);
  return out;
}
double heightIn(const Land& l, const V2& p) { return land::linear(l.height.list(), l.nx, l.nz, (p[0] + l.model->size[0] / 2) / l.cell, (p[1] + l.model->size[1] / 2) / l.cell); }
double slopeIn(const Land& l, int k) {
  const int i = k % l.nx, j = k / l.nx, a = i > 0 ? k - 1 : k, b = i < l.nx - 1 ? k + 1 : k, c = j > 0 ? k - l.nx : k, d = j < l.nz - 1 ? k + l.nx : k;
  return len((l.height[b] - l.height[a]) / ((b - a) * l.cell), (l.height[d] - l.height[c]) / ((double(d - c) / l.nx) * l.cell));
}
bool wetIn(const Land& l, int k) { return l.body[k] != NONE && l.height[k] < (l.body[k] == SEA ? 0 : l.lakes[l.body[k] - LAKE].level); }
/** Whether the raster's point next to a place is under water. */
bool wetAt(const Land& l, const V2& p) {
  const List<int> all = pointsIn(l, round(p, l.cell * 1.5));
  return wetIn(l, all.empty() ? 0 : all[0]);
}
/** Whether a river comes into an outline; not further in than its bank does not count. */
bool riverIn(const Land& l, const Ring& ring) {
  return some(l.rivers, [&](const River& r) {
    for (std::size_t i = 0; i < r.line.size(); i++) if (offRing(ring, r.line[i][0], r.line[i][1]) < r.width[i] / 2) return true;
    return false;
  });
}
Str idOf(const char* what, std::size_t i) { return "pinned/" + Str(what) + "/" + std::to_string(i + 1); }

/** One go at it: the model with the pins in it, and the last land that was made of it. */
struct Trying {
  const Model& bare;
  const List<Constraint>& pins;
  Model base;
  LandPtr land;
  List<std::pair<std::size_t, form::Peak>> peaks;

  Model made() const {
    Model m = base;
    for (const auto& p : peaks) { form::Peak f = p.second; f.height = env::round(f.height * 10) / 10, m.forms.push_back(f); }
    return m;
  }
  struct Top { double y = -INF, far = 0; };
  /** The highest ground near where a summit was asked for. */
  Top topOf(const Summit& c) const {
    const Land& l = *land;
    Top t;
    for (const int k : pointsIn(l, round(c.at, max(l.cell * 2.2, footOf(c, bare.size) * 0.4)))) if (l.height[k] > t.y) t.y = l.height[k], t.far = len((k % l.nx) * l.cell - bare.size[0] / 2 - c.at[0], (k / l.nx) * l.cell - bare.size[1] / 2 - c.at[1]);
    return t;
  }
  // (rain takes some of a summit: it is raised by as much as is missing until it stands as high as it was asked to)
  static bool near(const Summit& c, double y) { return !c.height || abs(y - *c.height) <= max(4, *c.height * 0.05); }
  void raise(int times, bool alone) {
    for (int t = 0; t < times; t++) {
      land = trial(made(), alone);
      bool good = true;
      for (auto& p : peaks) {
        const Summit& c = *pins[p.first].as<Summit>();
        const double y = topOf(c).y;
        if (near(c, y)) continue;
        good = false, p.second.height = max(4, p.second.height + (*c.height - y) * 1.1);
      }
      if (good) return;
    }
  }
  List<Opt<Str>> tell() const {
    List<Opt<Str>> out;
    for (std::size_t i = 0; i < pins.size(); i++) {
      const Str why = whyNot(pins[i], i);
      out.push_back(why.empty() ? Opt<Str>() : Opt<Str>(saying(pins[i]) + ": " + why));
    }
    return out;
  }
  /** Why it does not hold, or nothing. */
  Str whyNot(const Constraint& pin, std::size_t i) const {
    const Land& l = *land;
    if (const auto* c = pin.as<Forbid>()) {
      if (c->forbid == "trees") return "";
      const List<int> all = pointsIn(l, c->within);
      const double n = static_cast<double>(all.size());
      if (c->forbid == "water") {
        const List<int> wet = filter(all, [&](int k) { return wetIn(l, k); });
        if (!wet.empty()) return Str(l.body[wet[0]] == SEA ? "the sea" : "a lake") + " covers " + text(max(1, env::round((static_cast<double>(wet.size()) / n) * 100))) + " % of it";
        return riverIn(l, c->within) ? "a stream runs through it" : "";
      }
      const double slope = c->slope.value_or(25), most = tan((slope * PI) / 180), steep = static_cast<double>(filter(all, [&](int k) { return slopeIn(l, k) > most; }).size());
      return steep > n * 0.02 ? text(env::round((steep / n) * 100)) + " % of it is steeper than " + text(slope) + " degrees" : "";
    }
    if (const auto* c = pin.as<Summit>()) {
      const Top t = topOf(*c);
      if (!near(*c, t.y)) return "it comes to " + metres(t.y) + " and not to " + metres(*c->height);
      return t.far > max(l.cell * 2, footOf(*c, bare.size) * 0.36) ? "the ground beside it stands higher" : "";
    }
    if (const auto* c = pin.as<Pool>()) {
      const Str id = idOf("lake", i);
      const Lake* lake = find(l.lakes, [&](const Lake& q) { return q.id == id; });
      if (lake && lake->area > 0.4 * PI * c->radius * c->radius) return "";
      return wetAt(l, c->at) ? "other water lies there" : "the ground there holds no water";
    }
    if (const auto* c = pin.as<Stream>()) {
      const Str id = idOf("river", i);
      List<const River*> own;
      for (const River& r : l.rivers) if (r.id == id || startsWith(r.id, id + "/")) own.push_back(&r);
      if (own.empty()) return "no water runs there";
      const double wide = max(l.cell * 3, c->width.value_or(6) * 2);
      const V2* on = find(c->line, [&](const V2& p) { return abs(p[0]) < bare.size[0] / 2 && abs(p[1]) < bare.size[1] / 2 && !some(own, [&](const River* r) { return alongLine(r->line, p[0], p[1]).far < wide; }) && !wetAt(l, p); });
      return on ? "it cannot run by " + spot(*on) : "";
    }
    const auto& c = *pin.as<Clearing>();
    const List<int> all = pointsIn(l, round(c.at, max(c.radius, l.cell * 1.5)));
    if (some(all, [&](int k) { return wetIn(l, k); }) || riverIn(l, round(c.at, c.radius + 2))) return "water lies there";
    const List<double> hs = map(all, [&](int k) -> double { return l.height[k]; });
    const double rise = maxOf(hs) - minOf(hs);
    return rise > max(6, c.radius * 1.1) ? "the ground there rises " + metres(rise) + " from one side to the other" : "";
  }
};
}  // namespace

List<Str> clashes(const List<Constraint>& pins, const V2& size) {
  List<Str> out;
  const auto within = [&](const V2& p) { return abs(p[0]) <= size[0] / 2 && abs(p[1]) <= size[1] / 2; };
  for (const Constraint& c : pins) {
    const Opt<Stands> stands = standsAt(c);
    if (stands && !within(stands->at)) out.push_back(saying(c) + " is outside the place, which is " + text(size[0]) + " x " + text(size[1]) + " m about its middle");
    if (const auto* river = c.as<Stream>(); river && !some(river->line, within)) out.push_back(saying(c) + " is all outside the place");
    if (const auto* ban = c.as<Forbid>(); ban && !some(ban->within, within) && !inside(ban->within, 0, 0)) out.push_back(saying(c) + ": the outline is outside the place");
    if (stands && !c.is<Summit>() && stands->reach > min(size[0], size[1]) / 2) out.push_back(saying(c) + " is " + metres(stands->reach * 2) + " across, more than the place");
  }
  for (std::size_t i = 0; i < pins.size(); i++) for (std::size_t j = i + 1; j < pins.size(); j++) {
    const Constraint &a = pins[i], &b = pins[j];
    const auto *banA = a.as<Forbid>(), *banB = b.as<Forbid>();
    if (softly(a) || softly(b) || (banA && banB)) continue;
    if (!banA && !banB) {
      const Stream *ra = a.as<Stream>(), *rb = b.as<Stream>();
      if (ra && rb) continue;
      const Constraint &p = ra ? b : a, &q = ra ? a : b;
      const Stream* river = q.as<Stream>();
      // (a river may go through a lake)
      if (p.is<Pool>() && river) continue;
      const Stands s = *standsAt(p);
      if (river ? alongLine(river->line, s.at[0], s.at[1]).far < river->width.value_or(6) / 2 + (s.open ? s.reach : 5) : len(s.at[0] - standsAt(q)->at[0], s.at[1] - standsAt(q)->at[1]) < s.reach + standsAt(q)->reach) out.push_back(saying(a) + " and " + saying(b) + " lie on one another");
      continue;
    }
    const Forbid& ban = banA ? *banA : *banB;
    const Constraint& pin = banA ? b : a;
    if (ban.forbid == "water") {
      bool wet = false;
      if (const auto* lake = pin.as<Pool>()) wet = offRing(ban.within, lake->at[0], lake->at[1]) < lake->radius * 0.8;
      if (const auto* river = pin.as<Stream>()) for (std::size_t n = 1; n < river->line.size() && !wet; n++) {
        const V2 &from = river->line[n - 1], &to = river->line[n];
        for (const double t : {0.0, 0.25, 0.5, 0.75, 1.0}) wet = wet || inside(ban.within, from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t);
      }
      if (wet) out.push_back(saying(pin) + " lies where water is forbidden");
    }
    if (const auto* peak = pin.as<Summit>(); peak && ban.forbid == "steep" && peak->height.value_or(0) > footOf(*peak, size) * 0.5 && some(round(peak->at, footOf(*peak, size) * 0.3), [&](const V2& p) { return inside(ban.within, p[0], p[1]); })) out.push_back(saying(pin) + " stands where steep ground is forbidden");
  }
  return out;
}

Tried tryPins(const Model& bare, const List<Constraint>& pins, const HowTried& o) {
  Trying t{bare, pins, bare, nullptr, {}};
  List<Work> works;
  Waters& w = t.base.waters;
  bool dry = false;
  for (std::size_t i = 0; i < pins.size(); i++) {
    if (const auto* c = pins[i].as<Forbid>()) {
      dry = dry || c->forbid == "water";
      if (c->forbid == "trees") works.push_back({.id = idOf("no trees", i), .is = work::Clear{.outline = {Poly{c->within}}, .layers = List<Layer>{"trees"}, .margin = 2}});
    } else if (const auto* c = pins[i].as<Pool>()) w.held.push_back({.id = idOf("lake", i), .at = c->at, .radius = c->radius});
    else if (const auto* c = pins[i].as<Stream>()) w.said.push_back({.id = idOf("river", i), .line = c->line, .width = c->width.value_or(6), .depth = clamp(0.35 * sqrt(c->width.value_or(6)), 0.3, 8)});
    else if (const auto* c = pins[i].as<Clearing>()) {
      works.push_back({.id = idOf("clearing", i), .is = work::Level{.outline = round(c->at, c->radius), .skirt = Slope{26}}});
      works.push_back({.id = idOf("clearing/open", i), .is = work::Clear{.outline = {Poly{round(c->at, c->radius)}}, .layers = List<Layer>{"trees", "under", "rocks"}, .margin = 3}});
    }
  }
  if (o.thirsty && dry) w.rivers = 0, w.lakes = 0, w.said = filter(w.said, [](const Waters::Said& r) { return startsWith(r.id, "pinned/"); });
  append(works, bare.works), t.base.works = works;
  t.land = trial(t.base, true);
  for (std::size_t i = 0; i < pins.size(); i++) if (const auto* c = pins[i].as<Summit>()) {
    const double radius = footOf(*c, bare.size), up = max(12, c->height ? *c->height - heightIn(*t.land, c->at) : max(40, radius * 0.4));
    t.peaks.push_back({i, {.at = c->at, .radius = radius, .height = up, .shape = up > radius * 0.42 ? "horn" : up > radius * 0.25 ? "cone" : "dome", .rough = 0.5}});
  }
  if (!t.peaks.empty()) t.raise(4, true);
  // (what does not hold by itself will not with more water: the long way only for one that may do)
  const List<Opt<Str>> first = t.tell();
  for (std::size_t i = 0; i < pins.size(); i++) if (first[i] && !softly(pins[i])) return {t.made(), first};
  if (!t.peaks.empty()) t.raise(2, false);
  else t.land = trial(t.base);
  return {t.made(), t.tell()};
}

}  // namespace env::planning
