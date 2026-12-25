#include "works.h"
#include "../flora/index.h"
#include "../rocks/index.h"
#include "habits.h"
#include "types.h"

namespace env::scatter {
namespace {
constexpr int BUCKET = 32;
/** The farthest from a work that anything keeps: half of the widest crown there is, and a little. */
constexpr double REACH = 14;
/** Nothing that is strewn asks farther than this whether something was built there, metres. */
constexpr double HEED = 24;
constexpr int64_t keyOf(int i, int j) { return (static_cast<int64_t>(i) + 32768) * 65536 + j + 32768; }
int cellOf(double v, double by) { return toInt(floor(v / by)); }

struct Parts { List<Part> list; };
struct Index {
  std::unordered_map<int64_t, List<const Part*>> parts;
  /** What was put, by the plot it stands in and by name. */
  std::deque<Put> all;
  std::unordered_map<int64_t, List<const Put*>> puts;
  std::unordered_map<Str, const Put*> named;
};

const RockForm* rockForm(const Str& kind) { return find(rocks::ROCKS(), [&](const RockForm& r) { return r.id == kind; }); }
/** Which layer a species or a form of rock belongs to. */
const Layer& layerOf(const Str& kind) { const RockForm* r = rockForm(kind); return r ? r->layer : flora::speciesOf(kind).layer; }
List<Part> cut(const Laid& laid) {
  List<Part> out;
  if (const auto* w = laid.work.as<work::Put>()) {
    for (const Thing& thing : w->things) {
      const int variant = orElse(thing.variant, 0);
      const double s = orElse(thing.scale, 1);
      double wide;
      if (rockForm(thing.kind)) { const Rock& rock = rocks::rockOf(thing.kind, variant); wide = max(rock.size[0], rock.size[2]) / 2; }
      else { const Plant& plant = flora::plantOf(thing.kind, variant); wide = max(plant.trunk, plant.crown * 0.6); }
      const double room = s * wide;
      Part p;
      p.laid = &laid, p.thing = &thing, p.room = room, p.box = {thing.at[0] - room, thing.at[1] - room, thing.at[0] + room, thing.at[1] + room};
      out.push_back(std::move(p));
    }
    return out;
  }
  const auto* way = laid.work.as<work::Way>();
  const auto* channel = laid.work.as<work::Channel>();
  if (!way && !channel) {
    Part p;
    p.laid = &laid, p.box = laid.box;
    out.push_back(std::move(p));
    return out;
  }
  Ring all = laid.line ? *laid.line : way ? way->line : channel->line;
  const double half = way ? way->width / 2 + 0 : channel->width / 2 + channel->sides;
  if (way && orElse(way->loop, false) && !laid.line) { const V2 first = all[0]; all.push_back(first); }
  for (int i = 0; i + 1 < static_cast<int>(all.size()); i += 12) {
    Part p;
    p.laid = &laid, p.line = slice(all, i, i + 13), p.first = i, p.box = grown(boxOf(p.line), half);
    out.push_back(std::move(p));
  }
  return out;
}
const List<Part>& partsOf(const Laid& laid) { return laid.side.keep<Parts>([&] { return Parts{cut(laid)}; }).list; }
Index indexed(const LaidList& all) {
  Index x;
  for (const LaidPtr& laid : all) for (const Part& p : partsOf(*laid)) {
    if (!std::isfinite(p.box[0])) continue;
    const int i1 = cellOf(p.box[2] + REACH, BUCKET), j0 = cellOf(p.box[1] - REACH, BUCKET), j1 = cellOf(p.box[3] + REACH, BUCKET);
    for (int i = cellOf(p.box[0] - REACH, BUCKET); i <= i1; i++) for (int j = j0; j <= j1; j++) x.parts[keyOf(i, j)].push_back(&p);
    if (!p.thing) continue;
    x.all.push_back(Put{p.thing, layerOf(p.thing->kind)});
    const Put* put = &x.all.back();
    x.puts[keyOf(cellOf(p.thing->at[0], PLOT), cellOf(p.thing->at[1], PLOT))].push_back(put), x.named[p.thing->id] = put;
  }
  return x;
}
/** Of a land that has works. */
const Index& indexOf(const Land& land) {
  const Side& side = land.laid.side();
  if (const Index* x = side.find<Index>()) return *x;
  // (what is in the lists points into the deque, whose places move with it)
  return side.put<Index>(indexed(land.laid));
}

bool beyond(const Rect& b, double x, double z, double by) { return x < b[0] - by || x > b[2] + by || z < b[1] - by || z > b[3] + by; }

struct Reached { List<Rect> list; };
/** Where a work changes the ground: a long one stretch by stretch. */
const List<Rect>& reachOf(const Laid& laid) {
  return laid.side.keep<Reached>([&] {
    const auto* w = laid.work.as<work::Way>();
    Reached l;
    if (!w || !laid.line || !laid.reaches) l.list.push_back(laid.box);
    else for (int i = 0; i + 1 < static_cast<int>(laid.line->size()); i += 24) l.list.push_back(grown(boxOf(slice(*laid.line, i, i + 25)), w->width / 2 + 4 + maxOf(slice(*laid.reaches, i, i + 25))));
    return l;
  }).list;
}

int layerAt(const Layer& layer) { return layer == "trees" ? 0 : layer == "under" ? 1 : layer == "rocks" ? 2 : layer == "stones" ? 3 : layer == "small" ? 4 : 5; }
struct GoneBy { std::unordered_map<int64_t, List<V2>> by; };
}  // namespace

const List<const Part*>& partsAt(const Land& land, double x, double z) {
  static const List<const Part*> nothing;
  if (land.laid.empty()) return nothing;
  const Index& all = indexOf(land);
  const auto it = all.parts.find(keyOf(cellOf(x, BUCKET), cellOf(z, BUCKET)));
  return it == all.parts.end() ? nothing : it->second;
}
const List<const Put*>& putsIn(const Land& land, int px, int pz) {
  static const List<const Put*> nothing;
  if (land.laid.empty()) return nothing;
  const Index& all = indexOf(land);
  const auto it = all.puts.find(keyOf(px, pz));
  return it == all.puts.end() ? nothing : it->second;
}
const Put* putBy(const Land& land, std::string_view id) {
  if (land.laid.empty()) return nullptr;
  const Index& all = indexOf(land);
  const auto it = all.named.find(Str(id));
  return it == all.named.end() ? nullptr : it->second;
}

double offMPoly(const MPoly& m, double x, double z) {
  double best = INF;
  for (const Poly& p : m) {
    double d = offRing(p[0], x, z);
    for (std::size_t h = 1; h < p.size(); h++) d = max(d, -offRing(p[h], x, z));
    best = min(best, d);
  }
  return best;
}
bool barred(const Land& land, const Layer& layer, double x, double z, double foot, double crown) {
  const List<const Part*>& list = partsAt(land, x, z);
  if (list.empty()) return false;
  const bool trees = layer == "trees", low = layer == "grass" || layer == "small";
  const double clear = low ? 0.05 : max(foot + (trees ? 1 : 0.4), crown / 2), boards = layer == "under" ? max(clear, crown + 0.5) : clear;
  for (const Part* p : list) {
    const Laid& laid = *p->laid;
    if (const auto* w = laid.work.as<work::Clear>()) {
      if ((!w->layers || includes(*w->layers, layer)) && !beyond(p->box, x, z, 0.01) && offMPoly(w->outline, x, z) <= orElse(w->margin, 0)) return true;
      continue;
    }
    if (beyond(p->box, x, z, laid.gaps ? boards : clear)) continue;
    if (const auto* w = laid.work.as<work::Level>()) {
      // (turf goes on over ground that was made level; what is laid or built on it says for itself)
      if (!low && offRing(w->outline, x, z) - orElse(w->margin, 0) < clear) return true;
    } else if (const auto* w = laid.work.as<work::Way>()) {
      const Tuft* tuft = low ? TUFTS().find(w->surface) : nullptr;
      if (!(tuft && tuft->much == 1)) {
        const Along a = alongLine(p->line, x, z);
        const int i = p->first + a.at;
        // (what leans in over a road would come up through the boards of a bridge)
        if (a.far - w->width / 2 < (laid.gaps && some(*laid.gaps, [&](const std::array<int, 2>& g) { return i >= g[0] && i < g[1]; }) ? boards : clear)) return true;
      }
    } else if (const auto* w = laid.work.as<work::Channel>()) {
      // (its sides are cut as well: grass goes down them, trees do not stand on them)
      if (alongLine(p->line, x, z).far - w->width / 2 - (low ? 0 : w->sides * 0.7) < clear) return true;
    } else if (const auto* w = laid.work.as<work::Pit>()) {
      if (offRing(w->outline, x, z) < clear) return true;
    } else if (const auto* w = laid.work.as<work::Cover>()) {
      if (offRing(w->outline, x, z) < clear) return true;
    } else if (const auto* w = laid.work.as<work::Pool>()) {
      if (offRing(w->outline, x, z) < clear + (low ? 0 : 0.3)) return true;
    } else if (const auto* w = laid.work.as<work::Lay>()) {
      const Tuft* tuft = TUFTS().find(w->surface);
      const bool grows = (tuft ? tuft->much : 0) >= 0.3;
      const double off = low ? 0 : foot + 0.3;
      if ((!grows || (layer != "grass" && includes(SOWN(), w->surface))) && offMPoly(w->outline, x, z) < off) return true;
    } else if (laid.work.as<work::Put>()) {
      const Thing& t = *p->thing;
      const double dx = t.at[0] - x, dz = t.at[1] - z, r = low ? p->room * 0.6 : trees ? p->room + crown * 0.6 : p->room + foot;
      if (dx * dx + dz * dz < r * r && (!low || layerOf(t.kind) == "rocks")) return true;
    }
  }
  return false;
}

List<LaidPtr> builtBy(const Land& land, int px, int pz) {
  const Rect box{px * PLOT - HEED, pz * PLOT - HEED, (px + 1) * PLOT + HEED, (pz + 1) * PLOT + HEED};
  return filter(land.laid.list(), [&](const LaidPtr& l) { return some(reachOf(*l), [&](const Rect& b) { return meets(b, box); }); });
}
Opt<List<LaidPtr>> otherThan(const List<LaidPtr>& a, const List<LaidPtr>& b) {
  std::unordered_set<const Laid*> had, has;
  for (const LaidPtr& l : a) had.insert(l.get());
  for (const LaidPtr& l : b) has.insert(l.get());
  const List<LaidPtr> stay = filter(a, [&](const LaidPtr& l) { return has.count(l.get()) > 0; });
  List<LaidPtr> out;
  std::size_t i = 0;
  for (const LaidPtr& l : b) {
    if (!had.count(l.get())) out.push_back(l);
    else if (i >= stay.size() || l != stay[i++]) return std::nullopt;
  }
  for (const LaidPtr& l : a) if (!has.count(l.get())) out.push_back(l);
  return out;
}
bool nearAny(const List<LaidPtr>& works, double x, double z, double by) {
  return some(works, [&](const LaidPtr& l) { return some(reachOf(*l), [&](const Rect& b) { return !beyond(b, x, z, by); }); });
}

const List<V2>& goneIn(const Land& land, const Layer& layer, int px, int pz) {
  static const List<V2> nothing;
  const List<Gone>& gone = land.model->gone;
  if (gone.empty()) return nothing;
  const GoneBy& all = land.model->side.keep<GoneBy>([&] {
    GoneBy g;
    for (const Gone& one : gone) g.by[keyOf(cellOf(one.at[0], PLOT), cellOf(one.at[1], PLOT)) * 8 + layerAt(one.layer)].push_back(one.at);
    return g;
  });
  const auto it = all.by.find(keyOf(px, pz) * 8 + layerAt(layer));
  return it == all.by.end() ? nothing : it->second;
}

}  // namespace env::scatter
