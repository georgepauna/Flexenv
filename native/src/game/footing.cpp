#include "footing.h"
#include "../land/cover.h"
#include "../land/sample.h"
#include "../rocks/index.h"
#include "../scatter/lie.h"
#include "../sky/lying.h"
#include "../surface/ids.h"
#include "bodies.h"

namespace env::game {

namespace {
struct Found { double y = 0; BodyPtr body; bool ice = false; Opt<Floor> own; };
Found look(const Land& land, double x, double z, double from, const Now* now, const Floors& own) {
  Found found;
  if (own) if ((found.own = own(x, z, from))) return found.y = found.own->y, found;
  double y = land::groundAt(land, x, z);
  const double most = from + STEP;
  const Bodies list = bodiesAt(land, x, z);
  const BodyPtr* best = nullptr;
  for (const BodyPtr& b : *list) {
    if (!b->bears || !over(*b, x, z)) continue;
    const double t = topOf(*b, x, z);
    if (t > y && t <= most) y = t, best = &b;
  }
  if (now) {
    const Opt<Water> w = land::waterAt(land, x, z, now);
    if (w && w->ice >= BEARS && w->level > y && w->level <= most) y = w->level, found.ice = true, best = nullptr;
  }
  if (best) found.body = *best;
  found.y = y;
  return found;
}
/** How much of its grip each kind of ground loses in the wet. */
const Named<double>& SLIPS() {
  static const Named<double> all{{"grass", 0.25}, {"leaves", 0.25}, {"dirt", 0.3}, {"mud", 0.15}, {"sand", 0}, {"gravel", 0.1}, {"rock", 0.35}, {"snow", 0.1}, {"ice", 0.4}, {"water", 0}, {"wood", 0.45}, {"ash", 0.3}, {"crop", 0.2}, {"paving", 0.25}};
  return all;
}
const Ground& WOOD() { static const Ground g{.sound = "wood", .grip = 0.9, .pace = 0.9, .sinks = 0}; return g; }
/** What a thing that bears is of. */
Str surfaceOf(const Land& land, const Body& b) {
  if (b.kind == "coralhead") return "reef";
  const RockForm* form = find(rocks::ROCKS(), [&](const RockForm& f) { return f.id == b.kind; });
  if (!form) return b.kind == "termites" ? "redearth" : "deadwood";
  if (form->of) return *form->of;
  return b.stone ? *b.stone : scatter::countryAt(scatter::lieOf(land), b.x, b.z, 0.5).kind.stone;
}
}  // namespace

double floorAt(const Land& land, double x, double z, double from, const Now* now, const Floors& own) { return look(land, x, z, from, now, own).y; }
Footing footing(const Land& land, double x, double z, double from, const Now* now, const Floors& own) {
  const Found found = look(land, x, z, from, now, own);
  const double y = found.y;
  const Body* body = found.body.get();
  const bool ice = found.ice, bare = !body && !ice && !found.own;
  const Opt<Water> water = ice ? Opt<Water>() : land::waterAt(land, x, z, now);
  const double deep = water ? water->level - y : 0;
  Footing f{.y = y, .on = found.own ? found.own->on : body ? body->solid.of : ice ? "frozen" : land::iceAt(land, x, z) > 0.3 ? "glacier" : "ground", .surface = "ice", .sound = "ice"};
  double most = 0;
  const auto take = [&](const Str& id, double share) {
    const Opt<Ground>& of = surface::surfaceInfo(id).ground;
    const Ground& g = of ? *of : WOOD();
    f.sinks += g.sinks * share, f.grip += g.grip * share, f.pace += g.pace * share;
    if (share > most) most = share, f.surface = id, f.sound = g.sound;
  };
  if (bare) {
    const land::Cover c = land::coverAt(land, x, z, {.wide = 0.4, .y = y});
    for (int q = 0; q < c.size(); q++) take(surface::SURFACE_IDS()[c.ids[q]], c.shares[q]);
  } else take(found.own ? found.own->surface.value_or("deadwood") : body ? surfaceOf(land, *body) : "ice", 1);
  if (now) {
    const double wet = deep > 0 ? 1 : ice ? 0 : max(sky::wetAt(land, x, z, *now), sky::puddleAt(land, x, z, *now)), snow = deep > 0 ? 0 : body || found.own ? sky::snowLies(land, x, z, y, 1, now->lying) : sky::snowAt(land, x, z, *now);
    f.grip *= 1 - SLIPS().at(f.sound) * wet;
    if (bare && (f.sound == "dirt" || f.sound == "crop")) f.sinks += 0.03 * wet, f.pace *= 1 - 0.1 * wet;
    if (snow > 0.005) {
      const double t = smooth(0, 0.08, snow);
      const Ground& s = *surface::surfaceInfo("snow").ground;
      if (snow > 0.04) f.surface = "snow", f.sound = "snow";
      // (a foot packs the snow under it and goes no deeper than the shin)
      f.grip = lerp(f.grip, min(f.grip, s.grip), t), f.sinks = lerp(f.sinks, min(0.4, snow * 0.8), t), f.pace *= 1 - 0.6 * smooth(0.03, 0.6, snow);
    }
  }
  if (deep > 0.02) f.water = deep, f.sound = "water", f.pace *= 1 - 0.75 * smooth(0.1, 1.2, deep), f.grip *= 0.85;
  return f;
}
V2 keepOut(const Land& land, const P3& at, double radius, double height) {
  double x = at[0], z = at[2];
  const double y = at[1];
  for (int pass = 0; pass < 4; pass++) {
    bool moved = false;
    for (const BodyPtr& p : *bodiesAt(land, x, z)) {
      const Body& b = *p;
      if (b.foot >= y + height || topOf(b, x, z) <= y + STEP || x < b.box[0] - radius || x > b.box[2] + radius || z < b.box[1] - radius || z > b.box[3] + radius) continue;
      const Off off = offBody(b, x, z);
      if (off.far >= radius - 1e-6) continue;
      const double by = radius - off.far;
      x += off.x * by, z += off.z * by, moved = true;
    }
    if (!moved) break;
  }
  return {x, z};
}

}  // namespace env::game
