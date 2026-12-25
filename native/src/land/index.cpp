#include "index.h"
#include "climate.h"
#include "raster.h"
#include "rivers.h"
#include "rock.h"

namespace env::land {
namespace {
/** Points a raster has past the edge of the place while it is worn, so that nothing done at a raster's edge is seen. */
constexpr int PAST = 8;

/** A land while it is worn, with the bones it was raised as. */
struct Worn : Ground { Floats raw; };

/** One raster made ready: its bones, and nothing settled of its water yet. */
Worn start(const List<Former>& formers, const Frame& f) {
  const std::size_t N = static_cast<std::size_t>(f.nx) * f.nz;
  Worn g;
  static_cast<Raised&>(g) = raise(formers, f);
  g.raw = g.h, g.sea = Bytes(N, 0), g.open = Bytes(N, 0), g.own = Floats(N, f.cell * f.cell);
  return g;
}
/** Settles where the sea stands, where water leaves and what comes in, with what the last raster found of it. */
void settle(const Model& model, Ground& g, Ground* from) {
  g.sea = seaOf(g.h, g, model.waters.sea);
  List<int> shut = keepSaid(model, g);
  if (from) {
    runDown(*from);
    Flow flow(from->nx, from->nz);
    Floats area;
    flow.route(from->h, {.open = from->open, .forced = from->force()}).gather(from->own, area);
    const double by = (2.6 * from->cell) / g.cell;
    // (what comes in by the side of a river that was said to come in there is that river, found on the other raster)
    const auto beside = [&](int k) { return some(shut, [&](int s) { return (*g.forced)[s] >= 0 && max(abs(s % g.nx - k % g.nx), abs(s / g.nx - k / g.nx)) < by; }); };
    for (const auto& [k, a] : comesIn(*from, flow, area, g, g.h, g.sea)) if (!g.forced || ((*g.forced)[k] < 0 && !beside(k))) g.own[k] += a, shut.push_back(k);
  }
  g.open = openOf(g, g.sea, shut, from ? from->cell * 1.5 : 0);
  // (a river that was said leaves where it was said to, whatever comes in beside it: shut in, its whole bed would be a lake)
  if (g.ways) for (const List<int>& way : *g.ways) {
    const int k = way.back(), i = k % g.nx, j = k / g.nx;
    if (i == 0 || j == 0 || i == g.nx - 1 || j == g.nz - 1) g.open[k] = 1;
  }
}
/** Each point the greater of the two. */
Floats more(Floats a, const Floats& b) {
  for (std::size_t k = 0; k < a.size(); k++) a[k] = max(a[k], b[k]);
  return a;
}
}  // namespace

LandPtr shape(std::shared_ptr<const Model> of, const ShapeOptions& o) {
  if (!of) throw Refused("this is no model: give it `plan(request).model`");
  const Model& model = *of;
  if (model.rules != RULES && !o.anyway) throw Refused("this model was made for rules " + std::to_string(model.rules) + " and these are rules " + std::to_string(RULES) + ": its land would not be where it was");
  const auto tell = [&](double share, const Str& what) { if (o.tell) o.tell(share, what); };
  const double cell = model.grid.cell, long_ = max(model.size[0], model.size[1]);
  const V2 size = model.size;
  const Age& age = model.age;
  const bool seas = model.waters.sea;
  const List<Former> formers = formersOf(model);
  const uint32_t seed = hash(model.seed, "wear");
  // (soft clay in beds is cut into gullies everywhere; hard rock and turf let the water run on for longer)
  const double clay = clayOf(model), gully = lerp(1, 0.3, clay), much = 3.6 * age.water * sqrt(age.water), spring = (28 + long_ / 60) * (28 + long_ / 60) * gully * gully;
  const Opt<Beds> beds = bedsOf(model);
  const auto worn = [&](Worn& g, int turns, double much, double fill, double rise, uint32_t seed) {
    wear(model, g, {.turns = turns, .much = much, .spring = spring, .fill = fill, .rise = rise, .long_ = long_, .seed = seed, .beds = beds ? &*beds : nullptr, .clay = clay}, g.raw);
  };
  const auto bare = [](const Frame& g) { return Bytes(static_cast<std::size_t>(g.nx) * g.nz, 0); };

  Opt<Worn> last, wide;
  Opt<Standing> wideIce;
  // (the ice of the past on the country round, which comes in over the place's edge)
  Opt<Run> old;
  bool scoured = age.ice <= 0;
  double c = cell;
  while (c * 2 <= long_ / 128 && isInteger(size[0] / (c * 2)) && isInteger(size[1] / (c * 2))) c *= 2;
  if (model.beyond != "void") {
    tell(0.02, "raising the country round");
    wide = start(formers, wideFrame(model));
    outskirts(model, *wide, wide->h), hold(model, *wide), settle(model, *wide, nullptr);
    tell(0.08, "wearing the country round");
    if (much > 0) worn(*wide, 14, much, 0.05, 0.95, seed);
    // (the ice comes when the valleys are there; the place's own valleys are scoured on a finer raster than this)
    last = wide;
    old = scour(model, *wide, {});
    last->keep = wide->keep, last->rock = wide->rock;
    wideIce = standing(model, wide->h, *wide, {}, nullptr);
  }
  for (;; c /= 2) {
    tell(c > cell ? 0.25 : 0.45, "raising at " + text(c) + " m");
    const int nx = static_cast<int>(round(size[0] / c)) + 1 + 2 * PAST, nz = static_cast<int>(round(size[1] / c)) + 1 + 2 * PAST;
    Worn g = start(formers, {nx, nz, c});
    if (last) {
      // what the wear has done so far, laid on finer bones; read a little askew, or its valleys would show the grid they were cut on
      const Worn& from = *last;
      const Floats wx = grain(hash(model.seed, "warp/x"), g, from.cell * 5, 0.5), wz = grain(hash(model.seed, "warp/z"), g, from.cell * 5, 0.5);
      const double mx = (from.nx - 1) / 2.0, mz = (from.nz - 1) / 2.0;
      for (int j = 0, k = 0; j < nz; j++) for (int i = 0; i < nx; i++, k++) {
        const double x = (i - (nx - 1) / 2.0) * c, z = (j - (nz - 1) / 2.0) * c, u = x / from.cell + mx + wx[k] * 1.3, v = z / from.cell + mz + wz[k] * 1.3, was = cubic(from.raw, from.nx, from.nz, u, v), now = cubic(from.h, from.nx, from.nz, u, v), d = (now - was) / (2 * from.cell);
        // (where much was worn away, the small unevenness of the bones went with it)
        g.h[k] = now + (g.h[k] - was) / (1 + d * d);
        if (!scoured || age.ice <= 0) continue;
        g.keep[k] = max(g.keep[k], clamp(linear(from.keep, from.nx, from.nz, u, v))), g.rock[k] = max(g.rock[k], clamp(linear(from.rock, from.nx, from.nz, u, v)));
      }
    }
    hold(model, g), settle(model, g, last ? &*last : nullptr);
    tell(c > cell ? 0.3 : 0.5, "wearing at " + text(c) + " m");
    if (much > 0) worn(g, last ? (c > cell ? 8 : 5) : 14, last ? much * 0.25 : much, last ? 0.15 : 0.05, last ? 0.6 : 0.95, hash(seed, text(c)));
    if (!scoured && (c <= long_ / 256 || c <= cell)) {
      const Floats was = g.h;
      scour(model, g, old ? comesIn(*wide, old->flow, old->fed, g, g.h, bare(g)) : Comes()), scoured = true;
      refill(g, was);
      g.sea = seaOf(g.h, g, seas);
      for (std::size_t k = 0; k < g.sea.size(); k++) if (g.sea[k]) g.open[k] = 1;
      worn(g, 4, 0.12, 0.1, 0, hash(seed, "after the ice"));
    }
    if (much > 0) lift(g, g.raw, long_, 1), apron(g, long_, clamp(age.loose * 1.5) * (1 - clay));
    last = std::move(g);
    if (c <= cell) break;
  }
  Worn& g = *last;
  const int mx = g.nx, nx = g.nx - 2 * PAST, nz = g.nz - 2 * PAST, N = nx * nz;
  const auto cut = [&](const Floats& f) {
    Floats p(N);
    for (int j = 0; j < nz; j++) std::copy_n(f.begin() + (j + PAST) * mx + PAST, nx, p.begin() + j * nx);
    return p;
  };
  tell(0.72, "cutting the rock");
  // (what was drawn up may stand too steep for any rock, but where beds hold it)
  if (much > 0 && !beds) lean(g.h, g, [most = steepness(60) * cell](int) { return most; });
  // (loose country has no faces to cut)
  carve(model, g, [&](int k) { return clamp((much > 0 ? 1.6 * (0.95 - age.loose) : 0) + g.rock[k]); });
  tell(0.75, "finding the water");
  Ground place;
  static_cast<Raised&>(place) = raise(formers, {nx, nz, cell}, "rock", cut(g.h));
  place.keep = more(std::move(place.keep), cut(g.keep)), place.rock = more(std::move(place.rock), cut(g.rock)), place.own = Floats(N, cell * cell);
  const bool windy = some(formers, [](const Former& f) { return f.late == "sand"; });
  Floats sand;
  if (windy) {
    // (sand laid over ground slips where the two together stand too steep)
    const Floats under = place.h;
    place.h = raise(formers, place, "sand", std::move(place.h)).h, sand = place.h;
    lean(sand, place, [most = steepness(33) * cell](int) { return most; });
    for (int k = 0; k < N; k++) if (place.h[k] > under[k]) place.h[k] = max(under[k], sand[k]);
    for (int k = 0; k < N; k++) sand[k] = max(0, place.h[k] - under[k]);
  }
  if (beds) {
    const Bytes open = openOf(place, bare(place), {}, 0);
    Floats area;
    Flow(nx, nz).route(place.h, {.open = open}).gather(place.own, area);
    cutBeds(place, *beds, area, spring);
  }
  hold(model, place);

  // the ice that stands on the place, reckoned on a raster of some 256 points a side and laid on the ground of its own
  Floats ice(N, 0.0);
  if (firnLine(model.climate) <= 9000) {
    const int by = static_cast<int>(max(1, round(long_ / 256 / cell))), past = PAST / by;
    const Frame frame{(nx - 1) / by + 1 + 2 * past, (nz - 1) / by + 1 + 2 * past, cell * by};
    Floats bed(static_cast<std::size_t>(frame.nx) * frame.nz);
    for (int j = 0, k = 0; j < frame.nz; j++) for (int i = 0; i < frame.nx; i++, k++) bed[k] = g.h[(PAST + (j - past) * by) * mx + PAST + (i - past) * by];
    const Comes come = wideIce ? comesIn(*wide, wideIce->run.flow, wideIce->run.fed, frame, bed, bare(frame)) : Comes();
    if (const auto now = standing(model, bed, frame, come, wideIce ? &*wideIce : nullptr)) ice = laidOn(*now, place.h, place);
  }
  // (water runs over the ice, and what is cut or filled is ground)
  for (int k = 0; k < N; k++) place.h[k] += ice[k];
  settle(model, place, &g);
  Lying lying = pools(model, place, ice);
  List<River> found = rivers(model, place, lying, ice);
  shut(place, lying, found);
  List<uint16_t> body = bodies(place, lying.lakes, lying.lakeOf);
  tell(0.88, "telling country from country");
  Opt<Floats> farIce;
  if (wide) {
    // (valleys one point wide are too sharp for what is seen from afar)
    // what is laid last goes on past the edge too, as far as so coarse a raster can hold it
    Floats& h = wide->h;
    h = raise(formers, *wide, "rock", std::move(h)).h;
    if (windy) h = raise(formers, *wide, "sand", std::move(h)).h;
    const Floats bed = blur(h, wide->nx, wide->nz, 1);
    if (wideIce) {
      farIce = wideIce->top;
      for (std::size_t k = 0; k < h.size(); k++) (*farIce)[k] = max(0, (*farIce)[k] - h[k]);
    }
    for (std::size_t k = 0; k < h.size(); k++) if (h[k] > 0 || !seas) h[k] = lerp(h[k], bed[k], 0.7) + (farIce ? (*farIce)[k].v : 0);
    meet(model, *wide, place);
  }
  double low = INF, high = -INF;
  for (int k = 0; k < N; k++) high = max(high, place.h[k]), place.h[k] -= ice[k], low = min(low, place.h[k]);
  Fields f = fields(model, place, ice, lying, found, wide ? &*wide : nullptr);
  // (what the wind laid is loose to its foot)
  if (windy) for (int k = 0; k < N; k++) f.soil[k] = max(f.soil[k], sand[k]);
  for (F32& a : lying.area) a /= 1e6;
  if (farIce) f.beyond->ice = std::move(*farIce);
  Land land{
    .model = std::move(of), .nx = nx, .nz = nz, .cell = cell, .step = model.grid.step, .height = std::move(place.h), .ice = std::move(ice), .body = std::move(body), .drain = std::move(lying.area), .soil = std::move(f.soil), .damp = std::move(f.damp), .open = std::move(f.open),
    .kind = std::move(f.kind), .rivers = std::move(found), .lakes = std::move(lying.lakes), .low = low, .high = high, .beyond = std::move(f.beyond), .laid = LaidList(List<std::shared_ptr<const Laid>>()),
  };
  tell(0.97, "laying works");
  LaidList laid = lay(land, model.works);
  tell(1, "done");
  // (a land of its own, with nothing beside it yet: what was kept while the works were laid knows of none)
  Land done = land;
  done.laid = std::move(laid);
  return std::make_shared<const Land>(std::move(done));
}

LandPtr apart(const Land& land) {
  // (a copy of what has a `Side` begins with nothing in it)
  Land l = land;
  const auto own = [](auto&... lists) { ((lists = lists.apart()), ...); };
  l.model = std::make_shared<const Model>(*land.model);
  own(l.height, l.ice, l.body, l.drain, l.soil, l.damp, l.open, l.kind, l.rivers, l.lakes, l.laid);
  if (l.beyond) own(l.beyond->height, l.beyond->body, l.beyond->kind);
  if (l.beyond && l.beyond->ice) own(*l.beyond->ice);
  if (!land.laid.empty()) l.laid = map(land.laid, [](const auto& w) { return std::make_shared<const Laid>(*w); });
  return std::make_shared<const Land>(std::move(l));
}

}  // namespace env::land
