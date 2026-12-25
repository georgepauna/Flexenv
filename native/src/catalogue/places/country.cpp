// Green country and grass: what most places on Earth are, and where most of what a game has happens. Each has somewhere
// to stand and look from, somewhere to go down to, and level ground between.
#include "country.h"
#include "kit.h"

namespace env::catalogue {

const List<PlaceDef>& COUNTRY() {
  static const List<PlaceDef> all{{
    .id = "hills", .label = "Hills", .says = "Rolling country with streams between", .size = {.usual = 1024, .least = 256, .most = 4096},
    .params = {
      {"relief", {.says = "From the valleys to the tops, metres", .unit = "m", .range = V2{45, 120}, .grows = 0.5}},
      {"broad", {.says = "From one top to the next, metres", .unit = "m", .range = V2{360, 620}, .grows = 0.4}},
      {"lie", {.says = "How they lie: `open` all over, `vale` on both sides of a stream's valley, `ridge` about one long hill, `bowl` round a hollow with a way out", .of = List<Str>{"open", "vale", "ridge", "bowl"}}},
      {"pond", {.says = "Whether a pond lies among them", .chance = 0.4}},
    },
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("hills");
      const Lay l = layOf(c);
      const double S = c.least, high = c.num("relief"), L = c.num("broad");
      const Str lie = c.word("lie");
      const List<V2> way = curve(l.line(winding(r, {{r.range(-0.15, 0.15) * S, -l.out}, {r.range(-0.15, 0.15) * S, l.out}, 2, S * 0.13})));
      List<Form> forms{form::Base{.height = 25 + high * 0.6 + S * 0.012, .tilt = l.at({0, 0.012})}};
      const double low = lie == "open" ? 1 : lie == "ridge" ? 0.5 : 0.8;
      forms.push_back(rolls((high / 2) * low, L, {.crest = r.range(0.05, 0.35), .rough = r.range(0.35, 0.5)}));
      // (one hill that stands over the rest, to go by)
      if (lie == "open") forms.push_back(form::Peak{.at = l.at({r.range(-0.28, 0.28) * S, r.range(-0.3, 0.1) * S}), .radius = L * r.range(0.55, 0.8), .height = high * r.range(0.45, 0.7), .shape = "dome", .rough = 0.5});
      if (lie == "ridge") {
        const double u = r.range(-0.22, 0.22) * S;
        forms.push_back(form::Range{.line = l.line(winding(r, {{u, -l.out}, {u * 0.4, l.out * r.range(0.1, 0.4)}, 2, S * 0.08})), .heights = {high * 0.5, high * 0.95, high, high * 0.55}, .width = L * 0.75, .sharp = 0.12, .rough = 0.5});
      }
      const double floor = clamp(S * 0.075, 44, 110);
      const bool pond = c.yes("pond");
      if (lie == "bowl") {
        const V2 at = l.at({r.range(-0.12, 0.12) * S, -0.05 * S});
        const double wide = S * r.range(0.2, 0.27);
        forms.push_back(form::Hollow{.at = at, .radius = wide, .depth = high * 0.32, .rim = high * 0.12, .flat = 0.5});
        List<V2> out{at};
        append(out, l.line({{r.range(-0.2, 0.2) * S, 0.3 * S}, {r.range(-0.3, 0.3) * S, l.out}}));
        forms.push_back(form::Valley{.line = curve(out), .floor = floor, .depth = high * 0.42, .sides = L * 0.32, .round = 0.35});
      } else forms.push_back(form::Valley{.line = way, .floor = lie == "vale" ? floor * 1.5 : floor, .depth = high * (lie == "vale" ? 0.42 : 0.2), .sides = L * (lie == "vale" ? 0.6 : 0.42), .round = 0.3});
      const double mere = clamp(S * 0.035, 14, 46);
      SomeWaters waters{.rivers = 0.55, .lakes = 0.3};
      if (pond) {
        V2 at = l.at({0, -0.05 * S});
        if (lie != "bowl") at = along(way, r.range(0.34, 0.66)), at[0] = at[0] + mere * 0.6;
        waters.held.push_back({.id = "pond", .at = at, .radius = mere});
      }
      return {.forms = forms, .age = age(0.55, {.loose = 0.85}), .waters = water(waters)};
    },
  }, {
    .id = "valley", .label = "Valley", .says = "A river on a level floor between two high sides", .size = {.usual = 2048, .least = 512, .most = 8192},
    .params = {
      {"walls", {.says = "From the river to the shoulders on both sides, metres", .unit = "m", .range = V2{130, 330}, .grows = 0.5}},
      {"floor", {.says = "How wide the level floor is, metres", .unit = "m", .range = V2{230, 480}, .grows = 0.6}},
      {"river", {.says = "How wide the river is, metres", .unit = "m", .range = V2{7, 20}, .grows = 0.4}},
      {"lie", {.says = "What shape it has: `through` from side to side, `meeting` where another valley comes in, `head` where it begins under high ground", .of = List<Str>{"through", "meeting", "head"}}},
    },
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("valley");
      const Lay l = layOf(c, true);
      const double S = c.least, high = c.num("walls"), floor = c.num("floor"), river = c.num("river");
      const Str lie = c.word("lie");
      const double cold = clamp((9 - c.climate.warmth) / 8), sides = clamp(high * r.range(2, 2.7), S * 0.12, S * 0.4), round = lerp(0.3, 0.85, cold);
      const V2 start = lie == "head" ? V2{r.range(-0.1, 0.1) * S, -l.V * 0.72} : V2{r.range(-0.2, 0.2) * S, -l.out};
      const List<V2> line = winding(r, {start, {r.range(-0.2, 0.2) * S, l.out}, double(r.int_(2, 3)), S * 0.12}), way = curve(l.line(line));
      List<Form> forms{form::Base{.height = 130 + high, .tilt = l.at({0, 0.004})}, rolls(high * 0.24, clamp(S * 0.42, 300, 1100), {.crest = r.range(0.25, 0.5), .rough = 0.5})};
      if (lie == "head") forms.push_back(form::Range{.line = l.line({{-l.out, -l.V * r.range(0.8, 1)}, {0, -l.V * 1.12}, {l.out, -l.V * r.range(0.8, 1)}}), .heights = {high * 0.5, high * 0.8, high * 0.5}, .width = S * 0.4, .sharp = 0.5, .rough = 0.6});
      Waters waters = water({.rivers = 0.5, .lakes = 0.35, .said = {said({"river", snake(r, {way, max(0, floor / 2 - river) * 0.7, clamp(floor * 1.7, 180, 900)}), river})}});
      if (lie != "through") {
        const V2 from = along(way, r.range(0.4, 0.58));
        const double hand = r.chance(0.5) ? 1 : -1;
        const List<V2> side = curve({l.at({hand * l.out, r.range(-0.35, -0.05) * l.V}), l.at({hand * S * 0.27, r.range(-0.2, 0) * l.V}), from}, 8);
        forms.push_back(form::Valley{.line = shortOf(side, way, floor / 2 + sides * 0.5), .floor = floor * 0.45, .depth = high * 0.88, .sides = sides * 0.7, .round = round});
        waters.said.push_back(said({"side", snake(r, {side, floor * 0.1, floor}), river * 0.5}));
      }
      forms.push_back(form::Valley{.line = way, .floor = floor, .depth = high, .sides = sides, .round = round});
      return {.forms = forms, .age = age(0.36, {.repose = 36, .loose = 0.75, .ice = cold > 0.5 ? 0.35 * cold : 0}), .waters = waters};
    },
  }, {
    .id = "plains", .label = "Plains", .says = "Level country to the skyline, a slow river, and a low rise to see it from", .size = {.usual = 2048, .least = 512, .most = 8192},
    .params = {
      {"relief", {.says = "From the low ground to the rises, metres", .unit = "m", .range = V2{5, 18}, .grows = 0.2}},
      {"river", {.says = "How wide the river is, metres; 0 for none", .unit = "m", .range = V2{5, 24}, .pin = V2{0, 80}, .grows = 0.4}},
      {"rise", {.says = "What stands out of it: `bluff` a step beside the river, `knolls` a few low hills, `ridge` one long back", .of = List<Str>{"bluff", "knolls", "ridge"}}},
    },
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("plains");
      const Lay l = layOf(c, true);
      const double S = c.least, high = c.num("relief"), wide = c.num("river"), u = r.range(-0.24, 0.24) * S;
      const List<V2> line = winding(r, {{u, -l.out}, {r.range(-0.24, 0.24) * S, l.out}, 2, S * 0.09}), way = curve(l.line(line));
      const Str rise = c.word("rise");
      const double bed = wide * 5 + 60, hand = u > 0 ? -1 : 1;
      List<Form> forms{form::Base{.height = 42, .tilt = l.at({0, 0.0024})}, rolls(high * 0.4, clamp(S * 0.4, 260, 1100), {.crest = 0, .rough = 0.35, .warp = 0.3})};
      if (rise == "bluff") {
        const double far = l.out * 9;
        const List<V2> brow = map(line, [&](const V2& p) { return V2{p[0] + hand * (bed * 0.5 + S * 0.03), p[1]}; });
        List<V2> outline{{brow[0][0], -far}};
        append(outline, brow), append(outline, List<V2>{{brow.back()[0], far}, {hand * far, far}, {hand * far, -far}});
        forms.push_back(form::Shelf{.outline = l.line(outline), .height = high * 1.3, .edge = high * 5 + 24, .rough = 0.55});
      }
      if (rise == "ridge") forms.push_back(form::Range{.line = l.line(winding(r, {{hand * S * 0.3, -l.out}, {hand * S * 0.22, S * 0.22}, 1, S * 0.05})), .heights = {high * 1.4, high * 2.1, high}, .width = S * 0.16, .sharp = 0, .rough = 0.4});
      if (rise == "knolls") {
        const int many = r.int_(2, 4);
        for (const V2& at : apart(many, anywhere(c, r, 0.14), S * 0.24, [&](const V2& p) { return offLine(way, p) > S * 0.16; })) append(forms, hill(r, {at, S * r.range(0.09, 0.15), high * r.range(1.2, 2.4)}));
      }
      if (wide >= 1) forms.push_back(form::Valley{.line = way, .floor = bed, .depth = 2.5 + wide * 0.08, .sides = bed * 0.8, .round = 0.2});
      SomeWaters waters{.rivers = 0.35, .lakes = 0.5};
      if (wide >= 1) waters.said.push_back(said({"river", snake(r, {way, bed * 0.36, clamp(wide * 13, 90, 900)}), wide}));
      return {.forms = forms, .age = age(0.4, {.loose = 0.95}), .waters = water(waters)};
    },
  }, {
    .id = "steppe", .label = "Steppe", .says = "Grass to the skyline, a cold river in its trench, mountains far off", .size = {.usual = 4096, .least = 1024, .most = 16384},
    .params = {
      {"relief", {.says = "From the hollows to the backs of the swells, metres", .unit = "m", .range = V2{10, 32}, .grows = 0.2}},
      {"river", {.says = "How wide the river is, metres; 0 for none", .unit = "m", .range = V2{8, 26}, .pin = V2{0, 80}, .grows = 0.3}},
      {"mounds", {.says = "How many burial mounds stand on the high ground", .range = V2{2, 6}, .pin = V2{0, 40}, .whole = true}},
      {"crags", {.says = "Whether a hill of bare rock stands out of the grass", .chance = 0.6}},
    },
    .usual = Weathers{.warmth = V2{0, 6}, .swing = V2{16, 22}, .rain = V2{0.2, 0.32}, .latitude = V2{43, 51}},
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("steppe");
      const Lay l = layOf(c, true);
      const double S = c.least, high = c.num("relief"), wide = c.num("river");
      const List<V2> way = curve(l.line(winding(r, {{r.range(-0.3, 0.3) * S, -l.out}, {r.range(-0.3, 0.3) * S, l.out}, 3, S * 0.1})));
      const double bed = wide * 7 + 90;
      List<Form> forms{form::Base{.height = 240, .tilt = l.at({0.002, 0.004})}, rolls(high * 0.55, clamp(S * 0.3, 380, 1300), {.crest = 0.05, .rough = 0.3, .warp = 0.5})};
      if (wide >= 1) forms.push_back(form::Valley{.line = way, .floor = bed, .depth = 9 + high * 0.35, .sides = bed * 0.6 + 40, .round = 0.45});
      if (c.yes("crags")) {
        for (const V2& at : apart(1, anywhere(c, r, 0.2), 1, [&](const V2& p) { return offLine(way, p) > S * 0.16; }))
          for (int i = 0; i < 3; i++) forms.push_back(form::Peak{.at = {at[0] + r.range(-0.07, 0.07) * S, at[1] + r.range(-0.07, 0.07) * S}, .radius = S * r.range(0.04, 0.075), .height = 28 + high * r.range(0.8, 1.8), .shape = i ? "dome" : "horn", .rough = 0.8});
      }
      // (they stand in a row on a height, as they were put to be seen)
      const V2 from = l.at({r.range(-0.3, 0.3) * S, r.range(-0.2, 0.2) * S});
      const double to = r() * TAU, many = c.num("mounds");
      double d = 0;
      for (int i = 0; i < many; i++, d += r.range(70, 160)) {
        const V2 at{from[0] + sin(to) * d + r.range(-14, 14), from[1] + sin(to + TAU / 4) * d + r.range(-14, 14)};
        if (offLine(way, at) > bed) forms.push_back(form::Peak{.at = at, .radius = r.range(18, 34), .height = r.range(3, 7), .shape = "dome", .rough = 0});
      }
      SomeWaters waters{.rivers = 0.3, .lakes = 0.35, .clear = 5};
      if (wide >= 1) waters.said.push_back(said({"river", snake(r, {way, bed * 0.38, clamp(wide * 15, 160, 900)}), wide}));
      return {.forms = forms, .age = age(0.35, {.loose = 0.9}), .waters = water(waters), .beyond = "ranges"};
    },
  }, {
    .id = "downs", .label = "Downs", .says = "Chalk hills: smooth dry valleys behind, a steep green scarp in front and a clay vale at its foot", .size = {.usual = 2048, .least = 512, .most = 4096},
    .params = {
      {"scarp", {.says = "How high the scarp stands over the vale, metres", .unit = "m", .range = V2{70, 150}, .grows = 0.5}},
      {"combes", {.says = "How many dry valleys run down the long slope behind it", .range = V2{3, 5}, .pin = V2{0, 14}, .whole = true}},
    },
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("downs");
      const Lay l = layOf(c);
      const double S = c.least, high = c.num("scarp"), edge = high * r.range(1.9, 2.5), v = r.range(-0.2, -0.06) * S;
      // the brow runs across; before it lies the vale, and behind it the chalk goes down again a long way
      const double gap = r.range(-0.25, 0.25) * S, ends = r.range(-0.1, 0.1) * S;
      const auto face = [&](double hand) { return winding(r, {{hand * l.out * 1.6, v + hand * ends}, {gap + hand * S * 0.06, v}, 2, S * 0.04}); };
      // (a hollow goes back into its face, where the way up is)
      List<V2> brow = face(-1);
      brow.push_back({gap, v + S * r.range(0.07, 0.13)}), append(brow, reversed(face(1)));
      const auto behind = [&](double d) { return landward(l, map(brow, [&](const V2& p) { return V2{p[0], p[1] + d}; })); };
      List<Form> forms{
        form::Base{.height = 95, .tilt = l.at({0.003, 0})}, rolls(high * 0.06 + 2, clamp(S * 0.3, 200, 640), {.crest = 0, .rough = 0.3}),
        form::Shelf{.outline = behind(0), .height = high, .edge = edge, .rough = 0.35}, form::Shelf{.outline = behind(edge), .height = -high * 0.72, .edge = S * 0.8, .rough = 0.2},
      };
      const double many = c.num("combes");
      for (int i = 0; i < many; i++) {
        const double u = lerp(-0.6, 0.6, (i + 0.5) / many) * S + r.range(-0.06, 0.06) * S, from = v + edge + r.range(0.08, 0.2) * S, deep = high * r.range(0.22, 0.36);
        const List<V2> line = curve(l.line(winding(r, {{u, from}, {u + r.range(-0.2, 0.2) * S, l.out}, 2, S * 0.045})));
        forms.push_back(form::Valley{.line = line, .floor = S * 0.012, .depth = deep, .sides = S * r.range(0.08, 0.11), .round = 0.25});
        // (it branches, as a river that ran there once did)
        for (const double hand : {1.0, -1.0}) if (r.chance(0.7)) {
          const double t = r.range(0.2, 0.5);
          const V2 at = along(line, t), out = l.at({hand * r.range(0.08, 0.14) * S, -r.range(0.06, 0.13) * S});
          forms.push_back(form::Valley{.line = {{at[0] + out[0], at[1] + out[1]}, at}, .floor = S * 0.008, .depth = deep * 0.8, .sides = S * 0.065, .round = 0.25});
        }
      }
      const List<V2> brook = winding(r, {{-l.out, v - S * r.range(0.2, 0.3)}, {l.out, v - S * r.range(0.2, 0.3)}, 3, S * 0.04});
      // (rain goes into chalk and runs out at its foot)
      return {.forms = forms, .age = age(0.2, {.repose = 34, .loose = 1}), .waters = water({.rivers = 0, .lakes = 0, .said = {said({"brook", snake(r, {l.line(brook), S * 0.015, 160}), clamp(S * 0.0022, 2, 7)})}, .clear = 6}), .stones = Shares{{"chalk", 1}}};
    },
  }, {
    .id = "moor", .label = "Moor", .says = "High bare backs of heath, black pools between them, a crown of rock on the tops", .size = {.usual = 2048, .least = 512, .most = 4096},
    .params = {
      {"relief", {.says = "From the bogs to the tops, metres", .unit = "m", .range = V2{70, 170}, .grows = 0.5}},
      {"wet", {.says = "How much stands in pools, 0 to 1", .range = V2{0.3, 0.9}, .pin = V2{0, 1}}},
      {"edge", {.says = "Whether it ends on one side in a long step down", .chance = 0.45}},
    },
    .usual = Weathers{.warmth = V2{6, 9}, .rain = V2{0.65, 0.85}, .latitude = V2{51, 58}},
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("moor");
      const Lay l = layOf(c);
      const double S = c.least, high = c.num("relief"), L = clamp(S * 0.45, 260, 900);
      List<Form> forms{form::Base{.height = 330, .tilt = l.at({0.004, 0.009})}, rolls(high * 0.3, L, {.crest = 0.05, .rough = 0.45, .warp = 0.6})};
      List<V2> tops;
      // long backs that run beside one another and give out
      const double hand = r.chance(0.5) ? 1 : -1;
      const int backs = S < 1000 ? 1 : 2;
      for (int i = 0; i < backs; i++) {
        const double u = hand * (backs == 1 ? 0 : i ? r.range(0.24, 0.36) : r.range(-0.34, -0.14)) * S;
        const List<V2> line = l.line(winding(r, {{u + r.range(-0.1, 0.1) * S, i ? -l.V * r.range(0.1, 0.6) : -l.out}, {u + r.range(-0.16, 0.16) * S, i ? l.out : l.V * r.range(0.3, 0.7)}, 3, S * 0.09}));
        const List<double> tall = map(line, [&](const V2&) { return high * (i ? 0.62 : 0.85) * r.range(0.6, 1.08); });
        forms.push_back(form::Range{.line = line, .heights = tall, .width = S * r.range(0.26, 0.36), .sharp = 0.05, .rough = 0.55});
        append(tops, filter(slice(line, 1, -1), [&](const V2& p) { return abs(p[0]) < c.size[0] * 0.45 && abs(p[1]) < c.size[1] * 0.45; }));
      }
      if (c.yes("edge")) {
        const double v = S * r.range(0.22, 0.32);
        const List<V2> brow = winding(r, {{-l.out * 1.5, v}, {l.out * 1.5, v + r.range(-0.08, 0.08) * S}, 4, S * 0.05});
        forms.push_back(form::Shelf{.outline = landward(l, brow, -1), .height = high * 0.6, .edge = high * 0.5, .steps = 2, .rough = 0.6});
      }
      // level peat between the backs, where the water stands
      const List<V2> bog = apart(2, anywhere(c, r, 0.16), S * 0.3, [&](const V2& p) { return every(tops, [&](const V2& t) { return abs(t[0] - p[0]) + abs(t[1] - p[1]) > S * 0.22; }); });
      for (const V2& at : bog) forms.push_back(form::Hollow{.at = at, .radius = S * r.range(0.11, 0.17), .depth = 5, .flat = 0.75});
      List<Thing> things;
      for (const V2& at : slice(tops, 0, 4)) things.push_back({.kind = "tor", .variant = r.int_(0, 5), .at = at, .turn = r() * TAU, .scale = things.empty() ? 1.2 : 0.8});
      return {
        .forms = forms, .age = age(0.42, {.repose = 32, .loose = 0.85, .ice = 0}), .waters = water({.rivers = 0.6, .lakes = c.num("wet"), .clear = 0.9, .tint = "#1c1712"}), .stones = Shares{{"granite", 3}, {"slate", 1}, {"sandstone", 1}},
        .never = {"woodland", "rainwood", "boreal", "grassland", "coldsteppe", "alpine"}, .things = things,
      };
    },
  }, {
    .id = "savanna", .label = "Savanna", .says = "A great level of grass, hills of piled rock out of it, and a water hole all ways lead to", .size = {.usual = 2048, .least = 512, .most = 8192},
    .params = {
      {"koppies", {.says = "How many hills of piled rock stand on it", .range = V2{2, 5}, .pin = V2{0, 16}, .whole = true}},
      {"high", {.says = "How high they stand, metres", .unit = "m", .range = V2{18, 55}, .grows = 0.3}},
      {"hole", {.says = "Metres across the water hole; 0 for none", .unit = "m", .range = V2{50, 120}, .pin = V2{0, 600}, .grows = 0.3}},
      {"river", {.says = "Whether a river comes through it, brown and slow", .chance = 0.5}},
    },
    .climate = Weathers{.warmth = V2{18, 30}, .rain = V2{0.2, 0.5}}, .usual = Weathers{.warmth = V2{23, 27}, .swing = V2{3, 6}, .rain = V2{0.27, 0.4}, .latitude = V2{-12, 12}},
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("savanna");
      const Lay l = layOf(c, true);
      const double S = c.least, high = c.num("high"), hand = r.chance(0.5) ? 1 : -1;
      const List<V2> way = curve(l.line(winding(r, {{hand * S * r.range(0.12, 0.3), -l.out}, {hand * S * r.range(0.12, 0.3), l.out}, 3, S * 0.07})));
      const V2 pool = l.at({-hand * r.range(0.05, 0.2) * S, r.range(-0.15, 0.15) * S});
      const double wide = c.num("hole") / 2;
      List<Form> forms{form::Base{.height = 150, .tilt = l.at({0.001, 0.003})}, rolls(5 + S * 0.002, clamp(S * 0.45, 260, 1200), {.crest = 0, .rough = 0.35, .warp = 0.4})};
      const bool river = c.yes("river");
      for (const V2& at : apart(c.num("koppies"), anywhere(c, r, 0.1), S * 0.2, [&](const V2& p) { return (!river || offLine(way, p) > S * 0.09) && abs(p[0] - pool[0]) + abs(p[1] - pool[1]) > S * 0.17 + wide; })) {
        const int n = r.int_(2, 4);
        const double big = r.range(0.6, 1);
        for (int i = 0; i < n; i++)
          forms.push_back(form::Peak{.at = {at[0] + r.range(-1.1, 1.1) * high * (i ? 1 : 0), at[1] + r.range(-1.1, 1.1) * high * (i ? 1 : 0)}, .radius = high * r.range(1, 1.7), .height = high * big * (i ? r.range(0.4, 0.8) : 1), .shape = i % 2 ? "dome" : "butte", .rough = 0.9});
      }
      if (river) forms.push_back(form::Valley{.line = way, .floor = S * 0.035 + 20, .depth = 7, .sides = S * 0.04 + 20, .round = 0.5});
      SomeWaters waters{.rivers = 0.25, .lakes = 0, .clear = brown.clear, .tint = brown.tint};
      if (wide > 4) waters.held.push_back({.id = "hole", .at = pool, .radius = wide});
      if (river) waters.said.push_back(said({"river", snake(r, {way, S * 0.014, 260}), clamp(S * 0.006, 5, 26)}));
      return {.forms = forms, .age = age(0.3, {.repose = 38, .loose = 0.5}), .waters = water(waters), .stones = Shares{{"granite", 3}, {"redrock", 1}, {"sandstone", 1}}};
    },
  }, {
    .id = "jungle", .label = "Jungle", .says = "Steep little hills under a shut forest, a brown river, and a clearing beside it", .size = {.usual = 2048, .least = 512, .most = 4096},
    .params = {
      {"relief", {.says = "From the river to the tops, metres", .unit = "m", .range = V2{60, 170}, .grows = 0.5}},
      {"river", {.says = "How wide the river is, metres", .unit = "m", .range = V2{12, 36}, .grows = 0.5}},
      {"clearings", {.says = "How many clearings there are in the forest", .range = V2{1, 3}, .pin = V2{0, 12}, .whole = true}},
    },
    .climate = Weathers{.warmth = V2{20, 30}, .rain = V2{0.62, 1}}, .usual = Weathers{.warmth = V2{24, 27}, .swing = V2{1, 4}, .rain = V2{0.8, 0.97}, .latitude = V2{-10, 14}},
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("jungle");
      const Lay l = layOf(c, true);
      const double S = c.least, high = c.num("relief"), wide = c.num("river");
      const List<V2> way = curve(l.line(winding(r, {{r.range(-0.2, 0.2) * S, -l.out}, {r.range(-0.2, 0.2) * S, l.out}, 3, S * 0.14})));
      const double bed = wide * 3 + S * 0.075;
      List<Form> forms{
        form::Base{.height = 85 + high * 0.5, .tilt = l.at({0, 0.003})}, rolls(high * 0.42, clamp(S * 0.22, 170, 420), {.crest = r.range(0.35, 0.6), .rough = 0.55, .warp = 0.5}),
        form::Valley{.line = way, .floor = bed, .depth = high * 0.55, .sides = S * 0.12, .round = 0.2},
      };
      const List<V2> open = apart(c.num("clearings"), [&] {
        const V2 p = along(way, r.range(0.25, 0.75));
        const double a = r() * TAU, d = bed * 0.5 + S * 0.02;
        return V2{p[0] + sin(a) * d, p[1] + sin(a + TAU / 4) * d};
      }, S * 0.16, [&](const V2& p) { return offLine(way, p) > bed * 0.4 && abs(p[0]) < c.size[0] * 0.44 && abs(p[1]) < c.size[1] * 0.44; });
      for (const V2& at : open) forms.push_back(form::Hollow{.at = at, .radius = S * 0.06 + 34, .depth = 0.5, .flat = 0.8});
      Bones b{
        .forms = forms, .age = age(0.75, {.repose = 42, .loose = 0.9}), .waters = water({.rivers = 0.7, .lakes = 0.35, .said = {said({"river", snake(r, {way, bed * 0.3, clamp(wide * 11, 150, 700)}), wide})}, .clear = brown.clear, .tint = brown.tint}),
        .stones = Shares{{"limestone", 2}, {"granite", 2}, {"basalt", 1}},
      };
      for (const V2& at : open) b.zones.push_back({.country = {.stand = SomeStand{.close = 0.02, .thick = 0.05, .sward = 0.95}}, .id = "place/clearing/" + std::to_string(b.zones.size() + 1), .outline = blob(r, {at, S * 0.034 + 26, 0.25}), .fade = 10});
      return b;
    },
  }, {
    .id = "meadow", .label = "Meadow", .says = "A glade with a brook and one great tree, and the wood all round it", .size = {.usual = 256, .least = 64, .most = 1024},
    .params = {
      {"open", {.says = "How much of it is open grass, 0 to 1", .range = V2{0.35, 0.6}, .pin = V2{0.05, 0.95}}},
      {"relief", {.says = "How far the ground goes up and down, metres", .unit = "m", .range = V2{3, 11}, .grows = 0.6}},
      {"water", {.says = "What water it has", .of = List<Str>{"brook", "pond", "none"}}},
      {"tree", {.says = "Whether a great tree stands in it by itself", .chance = 0.7}},
    },
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("meadow");
      const Lay l = layOf(c, true);
      const double S = c.least, high = c.num("relief");
      const Ring glade = blob(r, {l.at({r.range(-0.05, 0.05) * S, 0}), sqrt((c.num("open") * c.size[0] * c.size[1]) / 3.14), 0.22, r.range(1, 1.5)});
      const double hand = r.chance(0.5) ? 1 : -1;
      const Str wet = c.word("water");
      const List<V2> way = curve(l.line(winding(r, {{hand * r.range(0.1, 0.24) * S, -l.out}, {hand * r.range(0, 0.24) * S, l.out}, 3, S * 0.06})));
      List<Form> forms{form::Base{.height = 60, .tilt = l.at({hand * -0.02, 0.02})}, rolls(high * 0.5, clamp(S * 0.6, 60, 260), {.crest = 0, .rough = 0.35})};
      if (wet == "brook") forms.push_back(form::Valley{.line = way, .floor = S * 0.03 + 3, .depth = 1.2 + high * 0.12, .sides = S * 0.09 + 5, .round = 0.4});
      const double warmth = c.climate.warmth, rain = c.climate.rain;
      const bool mild = warmth > 3 && warmth < 15 && rain > 0.35;
      const V2 tree = l.at({-hand * r.range(0.08, 0.2) * S, r.range(-0.14, 0.14) * S});
      SomeWaters waters{.rivers = 0, .lakes = 0, .clear = 3};
      if (wet == "brook") waters.said.push_back(said({"brook", snake(r, {way, S * 0.018, clamp(S * 0.17, 18, 60)}), clamp(S * 0.008, 1, 4)}));
      if (wet == "pond") waters.held.push_back({.id = "pond", .at = l.at({hand * 0.14 * S, r.range(-0.1, 0.1) * S}), .radius = clamp(S * 0.075, 6, 40)});
      // (woods of whatever the weather has; what is always open would leave no edge to the glade)
      Bones b{.forms = forms, .age = age(0.25, {.repose = 32, .loose = 1}), .waters = water(waters), .never = {"grassland", "heathland", "coldsteppe", "prairie"}, .stand = SomeStand{.close = 0.95}, .wild = true};
      Region open{.country = {.stand = SomeStand{.close = 0, .thick = 0.03, .sward = 0.95}}, .id = "place/glade", .outline = glade, .fade = clamp(S * 0.03, 4, 16)};
      if (mild) open.country.biomes = List<Str>{"grassland"};
      b.zones.push_back(open);
      if (c.yes("tree") && S >= 128) b.things.push_back({.kind = warmth > 20 ? (rain > 0.5 ? "fig" : "baobab") : warmth < 3 ? "larch" : warmth > 14 && rain < 0.45 ? "stonepine" : "oak", .variant = r.int_(0, 3), .at = tree, .turn = r() * TAU});
      return b;
    },
  }};
  return all;
}

}  // namespace env::catalogue
