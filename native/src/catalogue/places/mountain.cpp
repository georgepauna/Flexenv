// High country, and what ice, water and fire make of it. Slopes are what one sees there, so each has a floor, a saddle or
// a shoulder that is level, and a way to it.
#include "mountain.h"
#include "../../land/ice.h"
#include "kit.h"

namespace env::catalogue {
namespace {
List<double> times(List<double> all, double by) {
  for (double& k : all) k = k * by;
  return all;
}
}  // namespace

const List<PlaceDef>& MOUNTAIN() {
  static const List<PlaceDef> all{{
    .id = "highlands", .label = "Highlands", .says = "Broad old mountains, bare on top, and a long glen between them with a loch in it", .size = {.usual = 4096, .least = 1024, .most = 8192},
    .params = {
      {"high", {.says = "From the glen to the tops, metres", .unit = "m", .range = V2{320, 700}, .grows = 0.5}},
      {"loch", {.says = "How long the loch is, beside the whole glen, 0 (none) to 1", .range = V2{0.25, 0.6}, .pin = V2{0, 1}}},
      {"side", {.says = "Whether a second glen comes in from the side", .chance = 0.6}},
    },
    .usual = Weathers{.warmth = V2{5, 8}, .swing = V2{6, 9}, .rain = V2{0.62, 0.85}, .latitude = V2{55, 59}},
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("highlands");
      const Lay l = layOf(c, true);
      const double S = c.least, high = c.num("high");
      const List<V2> way = curve(l.line(winding(r, {{r.range(-0.14, 0.14) * S, -l.out}, {r.range(-0.14, 0.14) * S, l.out}, 3, S * 0.09})));
      const double floor = S * 0.05, sides = clamp(high * 2.4, S * 0.12, S * 0.3);
      List<Form> forms{form::Base{.height = 190, .tilt = l.at({0, 0.011})}, rolls(high * 0.16, S * 0.24, {.crest = 0.2, .rough = 0.5})};
      for (const double hand : {1.0, -1.0}) {
        const double u = hand * S * r.range(0.25, 0.37);
        const List<V2> line = winding(r, {{u, -l.out}, {u * r.range(0.8, 1.3), l.out}, 3, S * 0.07});
        forms.push_back(form::Range{.line = l.line(line), .heights = map(line, [&](const V2&) { return high * r.range(0.62, 1.05); }), .width = S * r.range(0.27, 0.34), .sharp = 0.32, .rough = 0.6});
      }
      if (c.yes("side")) {
        const V2 at = along(way, r.range(0.42, 0.58));
        const double hand = r.chance(0.5) ? 1 : -1;
        forms.push_back(form::Valley{.line = shortOf(curve({l.at({hand * l.out, r.range(-0.4, 0.1) * S}), l.at({hand * S * 0.28, r.range(-0.15, 0.1) * S}), at}, 8), way, floor / 2 + sides * 0.5), .floor = floor * 0.6, .depth = 85, .sides = sides * 0.75, .round = 0.4});
      }
      forms.push_back(form::Valley{.line = way, .floor = floor, .depth = 95, .sides = sides, .round = 0.4});
      // the ice dug deepest in the middle of the glen
      const double long_ = c.num("loch"), from = r.range(0.3, 0.5) - long_ * 0.25;
      const auto part = [&](double t) { return along(way, 0.14 + 0.72 * (from + long_ * t)); };
      if (long_ > 0.02) {
        List<V2> line;
        for (int i = 0; i < 7; i++) line.push_back(part(double(i) / 6));
        forms.push_back(form::Valley{.line = line, .floor = floor * 0.7, .depth = clamp(S * 0.0075, 9, 36), .sides = floor * 0.5, .round = 0.5});
        // (streams are kept from filling it, or from cutting its lip)
        const double each = (floor * 0.5) / (long_ * 0.72 * S);
        for (double t = -each; t < 1 + each * 2; t += each) forms.push_back(form::Hollow{.at = part(t), .radius = floor * r.range(0.45, 0.75), .depth = t > 0.1 && t < 0.9 ? r.range(0.3, 3) : 0.1, .flat = 0.3});
      }
      return {.forms = forms, .age = age(0.4, {.repose = 36, .loose = 0.7, .ice = 0.2}), .waters = water({.rivers = 0.5, .lakes = 0.4, .clear = 3, .tint = "#1f2a26"}), .stones = Shares{{"granite", 3}, {"slate", 2}}};
    },
  }, {
    .id = "range", .label = "Mountain range", .says = "A chain of peaks with a pass over it, foothills before it and level ground at its foot", .size = {.usual = 4096, .least = 1024, .most = 16384},
    .params = {
      {"high", {.says = "From the foot to the peaks, metres", .unit = "m", .range = V2{800, 1300}, .grows = 0.7}},
      {"pass", {.says = "How high the pass is, beside the peaks, 0 to 1", .range = V2{0.3, 0.5}, .pin = V2{0.1, 0.9}}},
      {"lie", {.says = "How it stands: `wall` one chain from side to side, `massif` one great mountain and its arms, `pair` two chains with a long valley between", .of = List<Str>{"wall", "massif", "pair"}}},
    },
    .usual = Weathers{.warmth = V2{6, 9}, .swing = V2{7, 10}, .rain = V2{0.6, 0.8}, .latitude = V2{43, 52}},
    .bones = [](const PlaceContext& c) -> Bones {
      // high enough that snow outlives the summer on its tops, but where the country is warm to its heights
      Rng r = c.rng("range");
      const Lay l = layOf(c, true);
      const double S = c.least, high = c.num("high");
      const Str lie = c.word("lie");
      const double low = c.num("pass"), foot = clamp(land::firnLine(c.climate) - high * 0.58, 300, 2300);
      List<Form> forms{form::Base{.height = foot}, rolls(high * 0.07, S * 0.26, {.crest = 0.25, .rough = 0.5})};
      const double at = r.range(-0.2, 0.2) * S, tall = high;
      const auto chain = [&](double u, double top, double saddle, double w) {
        const List<double> vs{-l.out * 1.02, saddle - S * r.range(0.3, 0.42), saddle - S * 0.14, saddle, saddle + S * 0.14, saddle + S * r.range(0.3, 0.42), l.out * 1.02};
        const List<V2> line = map(vs, [&](double v) { return V2{u + r.range(-0.05, 0.05) * S, v}; });
        const List<double> heights{0.7, saddle > 0 ? 1 : r.range(0.75, 0.95), r.range(0.7, 0.9), low * 1.05, r.range(0.7, 0.9), saddle > 0 ? r.range(0.75, 0.95) : 1, 0.75};
        forms.push_back(form::Range{.line = l.line(line), .heights = times(heights, top), .width = w, .sharp = 0.72, .rough = 0.6});
        // the way over: a valley up to the saddle from each side
        const V2 p = l.at({u, saddle});
        for (const double hand : {1.0, -1.0}) forms.push_back(form::Valley{.line = curve({p, l.at({u + hand * w * 0.55, saddle + r.range(-0.07, 0.07) * S}), l.at({u + hand * w * 1.15, saddle + r.range(-0.12, 0.12) * S})}), .floor = S * 0.022, .depth = top * 0.06, .sides = S * 0.09, .round = 0.5});
      };
      if (lie == "wall") {
        const double hand = r.chance(0.5) ? 1 : -1, u = hand * r.range(0.1, 0.18) * S;
        chain(u, tall, at, S * 0.42);
      } else if (lie == "pair") {
        const double u = -S * r.range(0.34, 0.42);
        chain(u, tall, at, S * 0.34);
        const double u2 = S * r.range(0.34, 0.42), tall2 = tall * r.range(0.65, 0.9), at2 = r.range(-0.2, 0.2) * S;
        chain(u2, tall2, at2, S * 0.32);
      } else {
        const double mu = r.range(-0.1, 0.1) * S, mv = r.range(-0.1, 0.1) * S, turn = r() * TAU;
        const int many = r.int_(3, 4);
        forms.push_back(form::Peak{.at = l.at({mu, mv}), .radius = S * 0.3, .height = tall * 0.9, .shape = "horn", .rough = 0.7});
        for (int i = 0; i < many; i++) {
          const double a = turn + ((i + r.range(-0.18, 0.18)) / many) * TAU;
          const auto d = [&](double k) { return l.at({mu + cos(a + k * 0.2) * S * k, mv + sin(a + k * 0.2) * S * k}); };
          forms.push_back(form::Range{.line = {d(0.05), d(0.18), d(0.3), d(0.42)}, .heights = times({0.78, low * 1.1, r.range(0.5, 0.75), 0.3}, tall), .width = S * 0.2, .sharp = 0.7, .rough = 0.6});
        }
      }
      return {.forms = forms, .age = age(0.55, {.repose = 37, .loose = 0.55, .ice = c.climate.warmth < 14 ? 0.35 : 0}), .waters = water({.rivers = 0.4, .lakes = 0.5, .clear = 7, .tint = "#2a5f66"}), .stones = Shares{{"granite", 3}, {"limestone", 2}, {"slate", 1}}};
    },
  }, {
    .id = "plateau", .label = "Plateau", .says = "High level country with a steep edge, and a few ways up through the valleys cut in it", .size = {.usual = 4096, .least = 1024, .most = 8192},
    .params = {
      {"high", {.says = "How high it stands over the low ground, metres", .unit = "m", .range = V2{140, 360}, .grows = 0.5}},
      {"ways", {.says = "How many valleys are cut into its edge", .range = V2{2, 4}, .pin = V2{0, 10}, .whole = true}},
      {"lie", {.says = "Where its edge runs: `front` across the place, `corner` round two sides, `table` all the way round", .of = List<Str>{"front", "corner", "table"}}},
    },
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("plateau");
      const Lay l = layOf(c);
      const double S = c.least, high = c.num("high");
      const Str lie = c.word("lie");
      const double edge = clamp(high * r.range(0.6, 0.95), S * 0.02, S * 0.1), F = l.out * 9;
      List<Form> forms{form::Base{.height = 210, .tilt = l.at({0, -0.006})}, rolls(high * 0.07, S * 0.2, {.crest = 0.1, .rough = 0.5})};
      const double v = r.range(-0.22, -0.04) * S, u = r.range(-0.26, -0.1) * S;
      List<V2> ring;
      if (lie == "front") {
        ring = winding(r, {{-l.out * 1.4, v + r.range(-0.1, 0.1) * S}, {l.out * 1.4, v + r.range(-0.1, 0.1) * S}, 5, S * 0.06});
        append(ring, List<V2>{{l.out * 1.4, F}, {-l.out * 1.4, F}});
      } else if (lie == "corner") {
        ring = winding(r, {{u, l.out * 1.4}, {u + 0.05 * S, v + 0.08 * S}, 3, S * 0.045});
        append(ring, winding(r, {{u + 0.12 * S, v}, {l.out * 1.4, v + r.range(-0.08, 0.08) * S}, 3, S * 0.045})), append(ring, List<V2>{{F, v}, {F, F}, {u, F}});
      } else ring = blob(r, {.at = {r.range(-0.06, 0.06) * S, r.range(-0.06, 0.06) * S}, .radius = S * r.range(0.3, 0.35), .wild = 0.24, .long_ = r.range(1, 1.5)});
      forms.push_back(form::Shelf{.outline = l.line(ring), .height = high, .edge = edge, .steps = r.int_(1, 3), .rough = 0.7});
      // the ways up: each from the low ground some way into the high, and shallower as it goes
      const List<V2> rim = lie == "table" ? ring : slice(ring, 1, -3);
      const double many = c.num("ways");
      for (int i = 0; i < many; i++) {
        const int k = static_cast<int>(min(static_cast<double>(rim.size()) - 1, std::floor(((i + r.range(0.25, 0.75)) / many) * static_cast<double>(rim.size()))));
        const double a = rim[k][0], b = rim[k][1];
        const V2 inward = lie == "table" ? V2{-a, -b} : lie == "corner" && k < 4 ? V2{1, 0.2} : V2{r.range(-0.3, 0.3), 1};
        const double d = len(inward[0], inward[1]);
        const auto p = [&](double t, double off = 0) { return V2{a + (inward[0] / d) * t * S + (inward[1] / d) * off * S, b + (inward[1] / d) * t * S - (inward[0] / d) * off * S}; };
        const double foot = (edge * 0.5) / S;
        for (const V2& way : List<V2>{{0.11, 0.44}, {0.21, 0.28}}) {
          const double t = way[0], deep = way[1];
          forms.push_back(form::Valley{.line = curve(l.line({p(foot + t, r.range(-0.04, 0.04)), p(foot + t * 0.5, r.range(-0.02, 0.02)), p(foot)}), 4), .floor = S * 0.016, .depth = high * deep, .sides = S * 0.055, .round = 0.3});
        }
      }
      return {.forms = forms, .age = age(0.38, {.repose = 37, .loose = 0.45}), .waters = water({.rivers = 0.45, .lakes = 0.15}), .stones = Shares{{"sandstone", 2}, {"limestone", 2}, {"basalt", 2}, {"granite", 1}}};
    },
  }, {
    .id = "fjord", .label = "Fjord", .says = "An arm of the sea between steep walls, falls from the valleys that hang over it, and flat green land at its head", .size = {.usual = 4096, .least = 1024, .most = 8192},
    .params = {
      {"walls", {.says = "How high the walls stand over the water, metres", .unit = "m", .range = V2{420, 820}, .grows = 0.6}},
      {"wide", {.says = "How wide the water is, metres", .unit = "m", .range = V2{420, 760}, .grows = 0.8}},
      {"arm", {.says = "Whether a second arm leaves it", .chance = 0.5}},
    },
    .climate = Weathers{.rain = V2{0.35, 1}}, .usual = Weathers{.warmth = V2{2, 6}, .swing = V2{8, 12}, .rain = V2{0.6, 0.8}, .latitude = V2{58, 68}},
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("fjord");
      const Lay l = layOf(c, true);
      const double S = c.least, high = c.num("walls"), wide = c.num("wide"), head = r.range(0.14, 0.26) * S, hand = r.chance(0.5) ? 1 : -1, sides = clamp(high * 0.8, S * 0.05, S * 0.2), base = high * 0.8, bed = clamp(wide * 0.12, 25, 110);
      // (a wall comes up out of the water some way from the foot of it: the bed is that much narrower than the water)
      const double floor = max(wide - sides * 0.84, wide * 0.2);
      const List<V2> line = winding(r, {{r.range(-0.1, 0.1) * S, -l.out}, {r.range(-0.1, 0.1) * S, head}, 2, S * 0.09});
      const V2 end = line.back();
      const List<V2> up{{end[0] + r.range(-0.08, 0.08) * S, head + S * 0.16}, {end[0] + r.range(-0.2, 0.2) * S, l.out}};
      List<V2> whole = line;
      append(whole, up);
      const List<V2> all = curve(l.line(whole));
      const double clear = floor / 2 + sides;
      List<Form> forms{form::Base{.height = base, .tilt = l.at({0, -0.014})}};
      // the tops are thrown up on both sides and not over the water: how deep it lies must not be left to them
      forms.push_back(rolls(high * 0.3, S * 0.36, {.crest = 0.45, .rough = 0.55, .within = around(c, {strip(farther(all), clear * 0.7)}), .fade = sides}));
      for (const double side : {1.0, -1.0})
        forms.push_back(form::Range{.line = l.line(winding(r, {{side * S * r.range(0.4, 0.48), -l.out}, {side * S * r.range(0.4, 0.48), l.out}, 3, S * 0.04})), .heights = {high * 0.3, high * 0.55, high * r.range(0.4, 0.7), high * 0.6, high * 0.4}, .width = max(S * 0.12, S * 0.42 - clear), .sharp = 0.6, .rough = 0.7});
      // valleys that a lesser ice cut: they end high in the wall, where the deep one took away what they led to
      for (int i = 0; i < 3; i++) {
        const V2 at = along(all, 0.34 + i * 0.14 + r.range(-0.03, 0.03)), far = l.at({(i % 2 ? hand : -hand) * S * 0.46, r.range(-0.12, 0.12) * S});
        // (they stop short of the middle of the deep one, or its floor would be graded down to theirs)
        double k = 0.1;
        while (k < 0.8 && offLine(all, {at[0] + far[0] * k, at[1] + far[1] * k}) < max(clear * 0.78, S * 0.1)) k += 0.02;
        forms.push_back(form::Valley{.line = {{at[0] + far[0], at[1] + far[1]}, {at[0] + far[0] * k, at[1] + far[1] * k}}, .floor = S * 0.026, .depth = base * r.range(0.4, 0.55), .sides = S * 0.08, .round = 0.7});
      }
      // one trough from end to end, and in the upper part of it what the river brought: level land, and a bank under water before it
      const List<V2> front = l.line({{-l.out * 9, head}, {end[0] - wide, head + S * 0.02}, {end[0], head - S * 0.03}, {end[0] + wide, head + S * 0.02}, {l.out * 9, head}, {l.out * 9, l.out * 9}, {-l.out * 9, l.out * 9}});
      const double flow = clamp(S * 0.002, 4, 9);
      List<V2> upper{{end[0], head + S * 0.03}};
      append(upper, up);
      forms.push_back(form::Valley{.line = all, .floor = floor, .depth = base + bed, .sides = sides, .round = 0.92});
      forms.push_back(form::Valley{.line = curve(l.line(upper)), .floor = max(floor * 1.5, S * 0.16), .depth = 1, .sides = sides * 0.8, .round = 0.9});
      if (c.yes("arm"))
        forms.push_back(form::Valley{.line = curve({l.at({hand * l.out * 0.9, r.range(-0.2, 0.02) * S}), l.at({hand * S * 0.24, r.range(-0.14, 0.04) * S}), along(all, r.range(0.36, 0.44))}), .floor = floor * 0.5, .depth = base + bed * 0.5, .sides = sides * 0.85, .round = 0.9});
      // (low walls bring less down than would lift it out of the sea)
      forms.push_back(form::Shelf{.outline = front, .height = bed - head * 0.014 + 1 + 3 * clamp((2560 - S) / 1536), .edge = bed * 2.6, .rough = 0.15});
      // (laid at the sea's own level: what comes down the walls lifts it some metres. Ice and streams would dig it out again)
      for (const double v : {0.06, 0.16}) forms.push_back(form::Hollow{.at = l.at({lerp(end[0], up[0][0], v / 0.16), head + v * S}), .radius = S * 0.125 + floor * 0.55, .depth = 0.3, .flat = 0.88});
      const V2& before = line[line.size() - 2];
      return {
        .forms = forms, .age = age(0.36, {.repose = 42, .loose = 0.3, .ice = 0.6}),
        .waters = seaIn(c, {.rivers = 0.5, .lakes = 0.25, .said = {said({"river", snake(r, {curve(l.line({up[1], up[0], end, {lerp(end[0], before[0], 0.25), lerp(end[1], before[1], 0.25)}})), S * 0.02, S * 0.09}), flow})}, .clear = 8, .tint = "#123c46"}),
        .stones = Shares{{"granite", 4}, {"slate", 1}}, .beyond = "same",
      };
    },
  }, {
    .id = "falls", .label = "Falls", .says = "A broad river over the broken edge of the high ground in one leap or two, with a pool under it and green level land before it", .size = {.usual = 1024, .least = 256, .most = 2048},
    .params = {
      {"drop", {.says = "How far the water falls, metres", .unit = "m", .range = V2{28, 64}, .pin = V2{6, 200}, .grows = 0.5}},
      {"width", {.says = "How wide the river is, metres", .unit = "m", .range = V2{30, 62}, .pin = V2{2, 140}, .grows = 0.5}},
      {"leaps", {.says = "In how many leaps it comes down", .range = V2{1, 2}, .pin = V2{1, 4}, .whole = true}},
    },
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("falls");
      const Lay l = layOf(c);
      const double S = c.least, drop = c.num("drop"), wide = c.num("width"), leaps = c.num("leaps"), u = r.range(-0.14, 0.14) * S, v = r.range(-0.02, 0.12) * S, notch = S * r.range(0.07, 0.14);
      List<Form> forms{form::Base{.height = 90, .tilt = l.at({0, -0.016})}, rolls(5 + drop * 0.22, S * 0.36, {.crest = 0.15, .rough = 0.5})};
      const double each = drop / leaps, step = max(wide * 2.4, each * 1.1), edge = max(3, each * 0.2);
      // (the river's own shallow valley first: the high ground lifts it whole, and does not let it down to the edge by degrees)
      List<V2> down = winding(r, {{u + r.range(-0.24, 0.24) * S, l.out}, {u, v + notch + leaps * step + S * 0.05}, 2, S * 0.05});
      const List<V2> lower = winding(r, {{u, v - notch * 0.4}, {u + r.range(-0.3, 0.3) * S, -l.out}, 2, S * 0.09});
      down.push_back({u, v + notch * 0.7}), append(down, lower);
      const List<V2> line = curve(l.line(down), 6);
      forms.push_back(form::Valley{.line = line, .floor = wide * 2.2, .depth = 4 + wide * 0.08, .sides = S * 0.08, .round = 0.3});
      // One edge for all the leaps, gone back furthest where the river comes over it. The ledges between them are of the river's making, so they draw together away from it.
      const auto face = [&](double hand) { return winding(r, {{hand * l.out * 1.4, v + r.range(-0.2, 0) * S}, {u + hand * (S * 0.1 + wide), v - notch * 0.3}, 3, S * 0.07}); };
      List<V2> brow = face(-1);
      append(brow, List<V2>{{u - wide * 0.9 - S * 0.02, v + notch * 0.7}, {u, v + notch}, {u + wide * 0.9 + S * 0.02, v + notch * 0.7}}), append(brow, reversed(face(1)));
      for (int i = 0; i < leaps; i++) {
        const List<V2> edgeOf = map(brow, [&](const V2& p) { return V2{p[0], p[1] + i * step * lerp(1, 0.3, smooth(S * 0.05, S * 0.4, abs(p[0] - u)))}; });
        forms.push_back(form::Shelf{.outline = landward(l, curve(edgeOf, 6)), .height = each, .edge = edge, .rough = 0.7});
      }
      // a way up beside it, where a dry valley has worn the edge down to a slope
      const double hand = r.chance(0.5) ? 1 : -1, way = r.range(0.2, 0.3) * S;
      forms.push_back(form::Valley{.line = curve(l.line({{u + hand * (way + r.range(0, 0.1) * S), v + leaps * step + S * 0.32}, {u + hand * way, v + (leaps - 1) * step * 0.5}, {u + hand * way * r.range(0.6, 0.8), v - S * 0.3}})), .floor = S * 0.02, .depth = 1, .sides = S * 0.055 + each * 0.6, .round = 0.3});
      append(forms, hill(r, {l.at({u - hand * r.range(0.22, 0.34) * S, v + r.range(0.22, 0.34) * S}), S * r.range(0.16, 0.22), drop * r.range(0.5, 0.9)}));
      forms.push_back(form::Hollow{.at = l.at({u + r.range(-0.12, 0.12) * S, v - S * 0.2}), .radius = S * 0.17, .depth = 1.5, .flat = 0.8});
      // the pool it has dug at its foot; and rock in the river over the edge, which sends a part of it down on either side
      double long_ = 0, over = 0;
      for (std::size_t i = 1; i < line.size(); i++) {
        const double far = len(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
        long_ = long_ + far;
        if (l.back(line[i])[1] > v + notch) over = over + far;
      }
      const double at = over / long_;
      const V2 pool = nearest(line, l.at({u, v + notch - each * 0.4 - wide * 0.7}));
      forms.push_back(form::Hollow{.at = pool, .radius = wide * 1.25 + 8, .depth = 2 + wide * 0.06, .flat = 0.5});
      List<Waters::Said> ways{said({"river", line, wide})};
      const auto part = [&](double m) { return clamp(at + m / long_, 0.02, 0.98); };
      if (wide > 9) for (const double side : {1.0, -1.0}) if (side == hand || r.chance(0.65)) {
        const double from = part(-(wide * r.range(1.6, 2.6) + leaps * step)), to = part(wide * r.range(1.1, 1.7) + 12 + each * 0.3);
        ways.push_back(said({"arm" + std::to_string(ways.size()), armOf(line, from, to, side * wide * r.range(0.95, 1.3)), wide * r.range(0.22, 0.42)}));
      }
      return {.forms = forms, .age = age(0, {.repose = 40, .loose = 0.6}), .waters = water({.rivers = 0.35, .lakes = 0, .said = ways, .clear = 6, .tint = "#1f5c5a"}), .stones = Shares{{"basalt", 3}, {"limestone", 2}, {"granite", 2}, {"slate", 1}}};
    },
  }, {
    .id = "gorge", .label = "Gorge", .says = "A river far down between two walls, level ground on both rims, and a way in where it opens", .size = {.usual = 1024, .least = 256, .most = 2048},
    .params = {
      {"deep", {.says = "From the rim to the river, metres", .unit = "m", .range = V2{60, 140}, .grows = 0.5}},
      {"wide", {.says = "How wide its floor is, metres", .unit = "m", .range = V2{18, 40}, .grows = 0.4}},
    },
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("gorge");
      const Lay l = layOf(c, true);
      const double S = c.least, deep = c.num("deep"), wide = c.num("wide"), flow = wide * r.range(0.35, 0.55);
      const List<V2> line = winding(r, {{r.range(-0.18, 0.18) * S, -l.out}, {r.range(-0.18, 0.18) * S, l.out}, 4, S * 0.1}), way = curve(l.line(line));
      List<Form> forms{form::Base{.height = 120 + deep, .tilt = l.at({0, 0.014})}, rolls(4 + deep * 0.09, S * 0.36, {.crest = 0.1, .rough = 0.5})};
      const double sides = deep * r.range(0.45, 0.65);
      forms.push_back(form::Valley{.line = way, .floor = wide, .depth = deep, .sides = sides, .round = 0});
      // where it opens: one side comes down gently, to the foot of the wall and no farther
      const V2 at = along(way, r.chance(0.5) ? r.range(0.3, 0.38) : r.range(0.62, 0.7));
      const double hand = r.chance(0.5) ? 1 : -1;
      const V2 off = l.at({hand * S * 0.4, r.range(-0.16, 0.16) * S});
      for (const auto& [from, k] : List<V2>{{1, 0.36}, {0.55, 0.3}})
        forms.push_back(form::Valley{.line = shortOf(curve({{at[0] + off[0] * from, at[1] + off[1] * from}, {at[0] + off[0] * 0.3, at[1] + off[1] * 0.3}, at}, 8), way, wide / 2 + sides * 0.5), .floor = S * 0.035, .depth = deep * k, .sides = S * 0.07, .round = 0.2});
      forms.push_back(form::Hollow{.at = {at[0] + off[0] * 0.16, at[1] + off[1] * 0.16}, .radius = S * 0.07, .depth = 2, .flat = 0.6});
      return {
        .forms = forms, .age = age(0.16, {.repose = 42, .loose = 0.1}), .waters = water({.rivers = 0.3, .lakes = 0.1, .said = {said({"river", snake(r, {way, max(1, (wide - flow) * 0.4), wide * 9}), flow})}, .clear = 7, .tint = "#1f6460"}),
        .stones = Shares{{"limestone", 3}, {"slate", 2}, {"granite", 1}, {"basalt", 1}},
      };
    },
  }, {
    .id = "glacier", .label = "Glacier", .says = "A tongue of ice down its valley, peaks at its head, and bare stones, grey water and level gravel before it", .size = {.usual = 4096, .least = 1024, .most = 8192},
    .params = {
      {"peaks", {.says = "How high the peaks stand over the ice, metres", .unit = "m", .range = V2{350, 700}, .grows = 0.5}},
      {"lake", {.says = "Whether a lake lies at the foot of the ice", .chance = 0.6}},
    },
    .climate = Weathers{.warmth = V2{-1.5, 4}, .swing = V2{9, 40}, .rain = V2{0.35, 1}}, .usual = Weathers{.warmth = V2{-1, 2}, .swing = V2{9, 12}, .rain = V2{0.5, 0.75}, .latitude = V2{60, 70}},
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("glacier");
      const Lay l = layOf(c, true);
      const double S = c.least, high = c.num("peaks"), firn = land::firnLine(c.climate), v = -S * r.range(0.08, 0.16), wide = S * r.range(0.13, 0.17), drop = clamp(S * 0.16, 260, 900), foot = max(90, firn - drop - 80);
      // level gravel at the foot, and a long slope that goes up through the height where snow outlives the summer: the ice begins over that and melts before it is down
      const List<V2> line = winding(r, {{r.range(-0.1, 0.1) * S, S * 0.4}, {r.range(-0.1, 0.1) * S, -l.out}, 2, S * 0.08}), way = curve(l.line(line));
      List<Form> forms{
        form::Base{.height = foot + 150, .tilt = l.at({0, 0.008})}, form::Shelf{.outline = l.line({{-l.out * 9, v}, {l.out * 9, v}, {l.out * 9, l.out * 9}, {-l.out * 9, l.out * 9}}), .height = drop, .edge = S * 0.52, .rough = 0.1},
        rolls(high * 0.1, S * 0.25, {.crest = 0.2, .rough = 0.6}),
      };
      for (const double hand : {1.0, -1.0}) forms.push_back(form::Range{.line = l.line(winding(r, {{hand * S * 0.37, l.out}, {hand * S * r.range(0.36, 0.47), -l.out}, 3, S * 0.04})), .heights = {high * 1.25, high * 1.35, high, high * 0.8, high * 0.6}, .width = S * 0.27, .sharp = 0.7, .rough = 0.65});
      forms.push_back(form::Range{.line = l.line({{-S * 0.4, S * 0.52}, {0, S * r.range(0.56, 0.62)}, {S * 0.4, S * 0.52}}), .heights = {high * 1.2, high * 1.5, high * 1.2}, .width = S * 0.24, .sharp = 0.7, .rough = 0.6});
      forms.push_back(form::Valley{.line = way, .floor = wide, .depth = 150, .sides = S * 0.12, .round = 0.9});
      if (c.yes("lake")) forms.push_back(form::Hollow{.at = nearest(way, l.at({0, v + S * r.range(-0.02, 0.06)})), .radius = wide * r.range(0.5, 0.65), .depth = 14, .rim = 5, .flat = 0.5});
      return {
        .forms = forms, .age = age(0.42, {.repose = 39, .loose = 0.45, .ice = 0.6}), .waters = water({.rivers = 0.55, .lakes = 0.4, .clear = 0.9, .tint = "#6f8f92"}), .stones = Shares{{"granite", 3}, {"slate", 2}},
        .never = {"boreal", "woodland", "rainwood"}, .beyond = "same",
      };
    },
  }, {
    .id = "icefield", .label = "Icefield", .says = "Ice to the skyline, tops of buried mountains out of it, and the edge where it breaks", .size = {.usual = 4096, .least = 1024, .most = 8192},
    .params = {
      {"peaks", {.says = "How many tops stand out of the ice", .range = V2{2, 5}, .pin = V2{0, 12}, .whole = true}},
      {"relief", {.says = "How far the ice goes up and down, metres", .unit = "m", .range = V2{40, 110}, .grows = 0.4}},
      {"edge", {.says = "What it ends at on one side: the `sea`, a wall of `mountains`, or `none` where it goes on", .of = List<Str>{"sea", "mountains", "none"}}},
    },
    .climate = Weathers{.warmth = V2{-40, -5}, .rain = V2{0.3, 1}}, .usual = Weathers{.warmth = V2{-14, -8}, .swing = V2{8, 12}, .rain = V2{0.4, 0.7}, .latitude = V2{66, 80}},
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("icefield");
      const Lay l = layOf(c);
      const double S = c.least, high = c.num("relief");
      const Str edge = c.word("edge");
      const double firn = max(0, land::firnLine(c.climate));
      const bool sea = edge == "sea" && firn < 260;
      const double base = firn + 260, v = -S * r.range(0.2, 0.3);
      List<Form> forms{form::Base{.height = base, .tilt = l.at({0, -(sea ? 0.06 : 0.02)})}, rolls(high * 0.5, S * 0.34, {.crest = 0, .rough = 0.3, .warp = 0.3})};
      // tops of a buried range: ridges with bare sides too steep for snow, now and then a horn or a table by itself
      const double grain = r() * TAU;
      const List<V2> tops = apart(c.num("peaks"), anywhere(c, r, 0.12), S * 0.2, [&](const V2& p) { return l.back(p)[1] > v + S * 0.18; });
      for (std::size_t i = 0; i < tops.size(); i++) {
        const V2& at = tops[i];
        const double tall = S * r.range(0.05, 0.095) + 70;
        if (i % 3 == 2) {
          forms.push_back(form::Peak{.at = at, .radius = S * r.range(0.06, 0.1), .height = tall, .shape = r.chance(0.6) ? "horn" : "mesa", .rough = 0.8});
          continue;
        }
        const double a = grain + r.range(-0.4, 0.4), long_ = S * r.range(0.07, 0.15), dx = cos(a), dz = sin(a), bend = r.range(-0.3, 0.3) * long_;
        const auto p = [&](double t, double w = 0) { return V2{at[0] + dx * t * long_ - dz * (w + bend * (1 - t * t)), at[1] + dz * t * long_ + dx * (w + bend * (1 - t * t))}; };
        forms.push_back(form::Range{.line = {p(-1), p(-0.5), p(0), p(0.5), p(1)}, .heights = times({0.35, r.range(0.6, 0.95), 1, r.range(0.55, 0.9), 0.3}, tall), .width = tall * r.range(1.15, 1.5), .sharp = 0.85, .rough = 0.75});
        // (an arm off the middle of it)
        const double side = r.chance(0.5) ? 1 : -1, far = long_ * r.range(0.5, 0.8);
        forms.push_back(form::Range{.line = {p(0.1), p(0.2, side * far * 0.5), p(0.15, side * far)}, .heights = times({0.85, 0.6, 0.25}, tall), .width = tall * 1.1, .sharp = 0.85, .rough = 0.7});
      }
      if (edge == "mountains") forms.push_back(form::Range{.line = l.line(winding(r, {{-l.out, -v * 1.5}, {l.out, -v * 1.5}, 4, S * 0.05})), .heights = times({0.7, 1, 0.8, 1.1, 0.7}, S * 0.09 + 160), .width = S * 0.22, .sharp = 0.75, .rough = 0.7});
      if (sea) forms.push_back(form::Shelf{.outline = landward(l, winding(r, {{-l.out * 1.4, v}, {l.out * 1.4, v + r.range(-0.1, 0.1) * S}, 4, S * 0.05}), -1), .height = -(base + S * 0.02 + 70), .edge = S * 0.13, .rough = 0.6});
      Bones b{
        .forms = forms, .age = age(0.2, {.repose = 40, .loose = 0.4, .ice = 0.5}), .waters = sea ? seaIn(c, {.rivers = 0.2, .lakes = 0.2, .clear = 16, .tint = "#123a4c"}) : water({.rivers = 0.2, .lakes = 0.2, .clear = 5, .tint = "#4a7f92"}),
        .stones = Shares{{"granite", 2}, {"basalt", 2}, {"slate", 1}}, .beyond = "same",
      };
      if (sea) {
        const int many = r.int_(3, 7);
        for (const V2& at : apart(many, [&] { return l.at({r.range(-0.44, 0.44) * S, v - S * r.range(0.12, 0.2)}); }, S * 0.1, [&](const V2& p) { return abs(p[0]) < c.size[0] * 0.47 && abs(p[1]) < c.size[1] * 0.47; }))
          b.things.push_back({.kind = "iceberg", .variant = r.int_(0, 5), .at = at, .turn = r() * TAU, .scale = r.range(0.7, 1.6)});
      }
      return b;
    },
  }, {
    .id = "volcano", .label = "Volcano", .says = "A cone with an open crater, black streams of old lava down its sides, and green low land that they missed", .size = {.usual = 4096, .least = 1024, .most = 8192},
    .params = {
      {"high", {.says = "How high it stands, metres", .unit = "m", .range = V2{450, 850}, .grows = 0.8}},
      {"crater", {.says = "How wide its crater is, beside the whole mountain, 0 to 1", .range = V2{0.1, 0.16}, .pin = V2{0, 0.35}}},
      {"flows", {.says = "How many streams of lava came down it that are still bare", .range = V2{2, 4}, .pin = V2{0, 9}, .whole = true}},
      {"stands", {.says = "Where it stands: out of the `sea`, or on the `land`", .of = List<Str>{"sea", "land"}}},
      {"lake", {.says = "Whether water stands in the crater, where rain is enough", .chance = 0.35}},
    },
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("volcano");
      const Lay l = layOf(c);
      const double S = c.least, high = c.num("high");
      const bool sea = c.word("stands") == "sea" && !c.dry;
      const double wide = c.num("crater"), lakes = c.yes("lake") ? 0.4 : 0;
      const V2 at = l.at({r.range(-0.12, 0.12) * S, r.range(-0.1, 0.1) * S});
      const double R = S * (sea ? 0.35 : 0.4);
      List<Form> forms{form::Base{.height = sea ? 26.0 : 120.0}, rolls(sea ? 14 : 26, S * 0.13, {.crest = 0.15, .rough = 0.5})};
      forms.push_back(form::Peak{.at = at, .radius = R, .height = max(high * 0.6, high - (sea ? 26 : 10)), .shape = "volcano", .rough = 0.55, .crater = wide});
      // smaller fires broke out on its sides
      for (int i = r.int_(1, 3); i > 0; i--) {
        const double a = r() * TAU, q = R * r.range(0.5, 0.95);
        forms.push_back(form::Peak{.at = {at[0] + cos(a) * q, at[1] + sin(a) * q}, .radius = S * r.range(0.04, 0.065), .height = (S * r.range(0.013, 0.024) + 12) * 0.7, .shape = "volcano", .rough = 0.4, .crater = 0.24});
      }
      const double turn = r() * TAU, many = c.num("flows");
      List<List<V2>> flows;
      for (int i = 0; i < many; i++) {
        const double a = turn + ((i + r.range(-0.25, 0.25)) / max(1, many)) * TAU, far = R * r.range(0.85, 1.25);
        const auto p = [&](double q, double k) { return V2{at[0] + cos(a + k) * q, at[1] + sin(a + k) * q}; };
        flows.push_back(curve({p(R * max(0.08, wide * 1.1), 0), p(far * 0.4, r.range(-0.12, 0.12)), p(far * 0.7, r.range(-0.2, 0.2)), p(far, r.range(-0.25, 0.25))}, 4));
      }
      for (const List<V2>& f : flows) forms.push_back(form::Range{.line = f, .heights = {high * 0.012 + 5}, .width = S * 0.03, .sharp = 0, .rough = 0.7});
      if (sea) forms.push_back(form::Coast{.outline = blob(r, {.at = {at[0] * 0.5, at[1] * 0.5}, .radius = S * 0.36, .wild = 0.2, .long_ = r.range(1, 1.25), .points = 34}), .shore = clamp(S * 0.045, 40, 200), .deep = 90, .rough = 0.5, .cliff = r.range(0.2, 0.5)});
      Bones b{
        .forms = forms, .age = age(0.36, {.repose = 37, .loose = 0.55}), .waters = sea ? seaIn(c, {.rivers = 0.4, .lakes = lakes}) : water({.rivers = 0.4, .lakes = lakes}), .stones = Shares{{"basalt", 1}}, .has = {"volcanic"},
        .zones = {{.country = {.biomes = List<Str>{"volcanic"}}, .id = "place/cone", .outline = blob(r, {at, R * 0.42, 0.22}), .fade = S * 0.03}}, .beyond = sea ? "sea" : "same",
      };
      for (std::size_t i = 0; i < flows.size(); i++)
        b.zones.push_back({.country = {.biomes = List<Str>{"volcanic"}, .stone = "lava"}, .id = "place/flow/" + std::to_string(i + 1), .outline = strip(flows[i], [&](double t) { return S * lerp(0.012, 0.04, t) * sqrt(clamp((1 - t) * 6, 0.04, 1)); }), .fade = 12});
      return b;
    },
  }};
  return all;
}

}  // namespace env::catalogue
