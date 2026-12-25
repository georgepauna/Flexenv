// Country that water made: lakes, rivers and what lies between them.
#include "water.h"
#include "kit.h"

namespace env::catalogue {

const List<PlaceDef>& WATER() {
  static const List<PlaceDef> all{{
    .id = "lakeland", .label = "Lakeland", .says = "Lakes with islands in them, low rock and wood between, a stream from each to the next", .size = {.usual = 2048, .least = 512, .most = 4096},
    .params = {
      {"lakes", {.says = "How much of what could hold water does, 0 to 1", .range = V2{0.6, 1}, .pin = V2{0, 1}}},
      {"relief", {.says = "From the shores to the tops, metres", .unit = "m", .range = V2{22, 60}, .grows = 0.4}},
      {"lie", {.says = "How the water lies: `great` one lake with islands and arms, `chain` long lakes one below another, `many` small ones everywhere", .of = List<Str>{"great", "chain", "many"}}},
    },
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("lakeland");
      const Lay l = layOf(c, true);
      const double S = c.least, high = c.num("relief");
      const Str lie = c.word("lie");
      List<Form> forms{form::Base{.height = 120, .tilt = l.at({0, 0.004})}, rolls(high * 0.5, clamp(S * 0.21, 160, 460), {.crest = 0.2, .rough = 0.6, .warp = 0.6})};
      if (lie == "great") {
        // broad basins on a crooked line, narrow between; arms go out from it into the land to one side and the other, and islands stand in it
        const List<V2> line = curve(winding(r, {l.at({r.range(-0.14, 0.14) * S, -l.V * 0.62}), l.at({r.range(-0.14, 0.14) * S, l.V * 0.56}), 3, S * 0.13}), 3);
        const int many = 5;
        for (int i = 0; i < many; i++) forms.push_back(form::Hollow{.at = along(line, (i + 0.5) / many), .radius = S * (i % 2 ? r.range(0.055, 0.08) : r.range(0.1, 0.15)), .depth = r.range(13, 24), .flat = 0.4});
        const int arms = r.int_(4, 5);
        double side = r.chance(0.5) ? 1 : -1;
        for (int i = 0; i < arms; i++, side = -side) {
          const V2 from = along(line, (i + r.range(0.3, 0.7)) / arms);
          const double long_ = r.range(0.22, 0.34) * S, bend = r.range(-0.6, 0.6);
          for (const auto& [t, wide] : List<V2>{{0.35, 0.05}, {0.55, 0.043}, {0.78, 0.04}, {1, 0.032}}) {
            const V2 d = l.at({side * long_ * t, bend * long_ * t * t});
            forms.push_back(form::Hollow{.at = {from[0] + d[0], from[1] + d[1]}, .radius = S * wide * r.range(0.9, 1.25), .depth = 13 - 4 * t, .flat = 0.35});
          }
        }
        const int islands = r.int_(6, 9);
        for (const V2& at : apart(islands, [&] {
          const V2 p = along(line, r.range(0.05, 0.95));
          return V2{p[0] + r.range(-0.1, 0.1) * S, p[1] + r.range(-0.1, 0.1) * S};
        }, S * 0.075)) append(forms, hill(r, {at, S * r.range(0.026, 0.056), r.range(24, 38)}));
      }
      if (lie == "chain") {
        const List<V2> line = curve(l.line(winding(r, {{r.range(-0.15, 0.15) * S, -l.out}, {r.range(-0.15, 0.15) * S, l.out}, 2, S * 0.12})), 4);
        const int n = r.int_(3, 4);
        forms.push_back(form::Valley{.line = line, .floor = S * 0.06, .depth = high * 0.5, .sides = S * 0.12, .round = 0.7});
        for (int i = 0; i < n; i++) for (const double t : {-0.045, 0.0, 0.045}) forms.push_back(form::Hollow{.at = along(line, 0.2 + (0.6 * (i + 0.5)) / n + t), .radius = S * r.range(0.05, 0.085), .depth = r.range(9, 20), .flat = 0.4});
      }
      return {.forms = forms, .age = age(0.32, {.loose = 0.6, .ice = 0.55}), .waters = water({.rivers = 0.55, .lakes = c.num("lakes"), .clear = 6}), .stones = Shares{{"granite", 4}, {"slate", 1}}};
    },
  }, {
    .id = "river", .label = "River", .says = "A river in loops through its meadows, an island in it, and a steep bank on one side", .size = {.usual = 2048, .least = 512, .most = 4096},
    .params = {
      {"width", {.says = "How wide the river is, metres", .unit = "m", .range = V2{16, 42}, .pin = V2{4, 160}, .grows = 0.5}},
      {"bends", {.says = "How far it swings from side to side: 0 straight, 1 in loops", .range = V2{0.45, 1}, .pin = V2{0, 1}}},
      {"banks", {.says = "How high the country stands over its meadows, metres", .unit = "m", .range = V2{18, 55}, .grows = 0.4}},
      {"island", {.says = "Whether it parts round an island", .chance = 0.6}},
    },
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("river");
      const Lay l = layOf(c, true);
      const double S = c.least, wide = c.num("width"), high = c.num("banks"), bed = clamp(wide * 11, S * 0.16, S * 0.42);
      const List<V2> way = curve(l.line(winding(r, {{r.range(-0.12, 0.12) * S, -l.out}, {r.range(-0.12, 0.12) * S, l.out}, 2, S * 0.1}))), line = snake(r, {way, c.num("bends") * (bed / 2 - wide) + 1, clamp(wide * 12, 120, 900)});
      const List<Form> forms{
        form::Base{.height = 35 + high, .tilt = l.at({0, 0.003})}, rolls(high * 0.35, clamp(S * 0.3, 220, 800), {.crest = 0.1, .rough = 0.45}),
        form::Valley{.line = way, .floor = bed, .depth = high, .sides = clamp(high * 4.5, 60, S * 0.3), .round = 0.35},
      };
      Waters waters = water({.rivers = 0.45, .lakes = 0.35, .said = {said({"river", line, wide})}, .clear = 2, .tint = "#2c4a40"});
      if (c.yes("island")) {
        const double t = r.range(0.42, 0.55), hand = r.chance(0.5) ? 1 : -1;
        waters.said.push_back(said({"arm", armOf(line, t - 0.05, t + 0.05, hand * wide * r.range(2.2, 3.4)), wide * 0.5}));
      }
      // (a loop that the river left behind)
      const V2 old = along(way, r.range(0.15, 0.35));
      const double hand = r.chance(0.5) ? 1 : -1;
      const V2 off = l.at({hand * bed * 0.36, 0});
      if (S >= 1000) waters.held.push_back({.id = "mere", .at = {old[0] + off[0], old[1] + off[1]}, .radius = wide * 1.3});
      return {.forms = forms, .age = age(0.4, {.loose = 0.9}), .waters = waters};
    },
  }, {
    .id = "greatriver", .label = "Great river", .says = "A river too wide to swim, level land that it floods on both sides, and dry high ground past that", .size = {.usual = 4096, .least = 1024, .most = 8192},
    .params = {
      {"width", {.says = "How wide the river is, metres", .unit = "m", .range = V2{110, 240}, .pin = V2{30, 600}, .grows = 0.5}},
      {"plain", {.says = "How wide the level land along it is, metres, with the river", .unit = "m", .range = V2{1100, 2000}, .grows = 1}},
      {"high", {.says = "How high the ground past that stands over it, metres", .unit = "m", .range = V2{22, 80}, .grows = 0.3}},
      {"islands", {.says = "How many islands lie in the river", .range = V2{1, 3}, .pin = V2{0, 8}, .whole = true}},
    },
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("greatriver");
      const Lay l = layOf(c, true);
      const double S = c.least, wide = c.num("width"), plain = max(c.num("plain"), wide * 3), high = c.num("high");
      const List<V2> way = curve(l.line(winding(r, {{r.range(-0.12, 0.12) * S, -l.out}, {r.range(-0.12, 0.12) * S, l.out}, 2, S * 0.07}))), line = snake(r, {way, plain * 0.22, clamp(wide * 11, 900, 3000)});
      const double dry = clamp((0.3 - c.climate.rain) / 0.2);
      List<Form> forms{form::Base{.height = 90 + high, .tilt = l.at({0, 0.0008})}, rolls(high * 0.3, clamp(S * 0.22, 300, 900), {.crest = 0.15, .rough = 0.5})};
      const double sides = clamp(high * r.range(3, 6), 80, S * 0.2);
      // (a dry valley down to it on each side, where the way into the high country is)
      for (const double hand : {1.0, -1.0}) {
        const V2 at = along(way, r.range(0.35, 0.65)), d = l.at({hand * S * 0.9, r.range(-0.3, 0.1) * S});
        forms.push_back(form::Valley{.line = shortOf(curve(winding(r, {{at[0] + d[0], at[1] + d[1]}, at, 2, S * 0.05}), 8), way, plain / 2 + sides * 0.5), .floor = S * 0.03, .depth = high * 0.92, .sides = S * 0.06, .round = 0.3});
      }
      forms.push_back(form::Valley{.line = way, .floor = plain, .depth = high, .sides = sides, .round = 0.3});
      Waters waters = water({.rivers = lerp(0.35, 0.1, dry), .lakes = 0.3, .said = {said({"river", line, wide})}, .clear = 1.2, .tint = brown.tint});
      const double many = c.num("islands");
      for (int i = 0; i < many; i++) {
        const double t = lerp(0.3, 0.7, many > 1 ? i / (many - 1) : r.range(0.3, 0.7)), half = clamp((wide * r.range(2.4, 4)) / (l.out * 2), 0.02, 0.09), hand = r.chance(0.5) ? 1 : -1;
        waters.said.push_back(said({"arm" + std::to_string(i + 1), armOf(line, t - half, t + half, hand * wide * r.range(1.6, 2.4)), wide * r.range(0.3, 0.5)}));
      }
      // (what it floods is green, whatever falls on the country round it)
      Bones b{.forms = forms, .age = age(0.4, {.loose = 0.8}), .waters = waters, .stones = Shares{{"sandstone", 3}, {"limestone", 2}}};
      if (dry > 0.2) b.zones.push_back({.id = "place/flooded", .outline = strip(way, plain * 0.54), .fade = 50, .rain = 0.42 * dry});
      return b;
    },
  }, {
    .id = "delta", .label = "Delta", .says = "Where a river comes apart into arms and builds flat land out into the sea", .size = {.usual = 4096, .least = 1024, .most = 8192},
    .params = {
      {"arms", {.says = "How many arms it has", .range = V2{3, 5}, .pin = V2{1, 7}, .whole = true}},
      {"width", {.says = "How wide the river is before it parts, metres", .unit = "m", .range = V2{50, 110}, .grows = 0.6}},
    },
    .usual = Weathers{.warmth = V2{12, 24}, .rain = V2{0.35, 0.7}, .latitude = V2{22, 45}},
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("delta");
      const Lay l = layOf(c);
      const double S = c.least, wide = c.num("width"), many = c.num("arms"), top = r.range(-0.26, -0.12) * S, sea = r.range(0.2, 0.3) * S, lean = r.range(-0.12, 0.12) * S;
      // the land it built stands out into the sea as a fan, with a tongue at the mouth of every arm
      List<V2> ends, between;
      for (int i = 0; i < many; i++) {
        const double t = many > 1 ? i / (many - 1) - 0.5 : 0;
        ends.push_back({t * S * 0.92 + r.range(-0.03, 0.03) * S, sea + (0.13 - 0.75 * t * t) * S});
      }
      for (std::size_t i = 0; i + 1 < ends.size(); i++) between.push_back({(ends[i + 1][0] + ends[i][0]) / 2, (ends[i + 1][1] + ends[i][1]) / 2 - S * r.range(0.05, 0.09)});
      const double side = sea - S * 0.2;
      List<V2> shore{{-l.out * 9, side}, {-S * 0.62, side}};
      for (std::size_t i = 0; i < ends.size(); i++) { shore.push_back(ends[i]); if (i < between.size()) shore.push_back(between[i]); }
      append(shore, List<V2>{{S * 0.62, side}, {l.out * 9, side}, {l.out * 9, -l.out * 9}, {-l.out * 9, -l.out * 9}});
      const int main = static_cast<int>(floor(many / 2));
      List<V2> stem = winding(r, {{lean + r.range(-0.1, 0.1) * S, -l.out}, {lean, top}, 2, S * 0.05});
      const auto way = [&](const V2& from, int i, double wild) { return winding(r, {from, {ends[i][0] * 1.08, ends[i][1] + S * 0.2}, 2, S * wild}); };
      append(stem, slice(way({lean, top}, main, 0.03), 1));
      const List<V2> full = snake(r, {curve(l.line(stem)), wide * 1.1, wide * 13});
      Waters waters = seaIn(c, {.rivers = 0.08, .lakes = 0.7, .said = {said({"river", full, wide})}, .clear = 2.5, .tint = "#2e5648"});
      // the outer arms leave it first
      for (int i = 0; i < many; i++) {
        const int off = abs(i - main);
        if (!off) continue;
        const V2 at = nearest(full, l.at({lean, lerp(top, top + S * 0.2, clamp((many / 2 - off) / 2)) + r.range(-0.02, 0.02) * S}));
        List<V2> line{at};
        append(line, l.line(slice(way(l.back(at), i, 0.035), 1)));
        List<V2> arm = snake(r, {curve(line), wide * 0.6, wide * 9});
        const double broad = wide * r.range(0.35, 0.65);
        int last = 0;
        for (int q = 0; q < static_cast<int>(arm.size()); q++) if (offLine(full, arm[q]) < (wide + broad) * 0.75) last = q;
        // (it leaves the river where it last touches it, or it would come to it again and end there)
        if (last > 0 && last < static_cast<int>(arm.size()) - 2) {
          List<V2> cut{nearest(full, arm[last])};
          append(cut, slice(arm, last + 1)), arm = cut;
        }
        waters.said.push_back(said({"arm" + std::to_string(i + 1), arm, broad}));
      }
      return {
        .forms = {form::Base{.height = 4.6, .tilt = l.at({0, 0.0016})}, rolls(1.1, clamp(S * 0.12, 160, 520), {.crest = 0, .rough = 0.4}), form::Coast{.outline = l.line(shore), .shore = clamp(S * 0.03, 36, 140), .deep = 22, .rough = 0.45}},
        .age = age(0.2, {.loose = 1}), .waters = waters, .has = {"marsh"}, .beyond = "same",
      };
    },
  }, {
    .id = "marsh", .label = "Marsh", .says = "Reeds, black pools and winding water, with firm ground in few places and one way through", .size = {.usual = 1024, .least = 256, .most = 4096},
    .params = {
      {"dry", {.says = "How much of it is firm ground, 0 to 1", .range = V2{0.25, 0.55}, .pin = V2{0.05, 0.9}}},
      {"creeks", {.says = "How many creeks wind through it", .range = V2{2, 4}, .pin = V2{0, 8}, .whole = true}},
      {"wood", {.says = "Whether a part of it is drowned forest", .chance = 0.4}},
    },
    .climate = Weathers{.rain = V2{0.8, 1}}, .usual = Weathers{.warmth = V2{7, 12}, .rain = V2{0.88, 0.98}},
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("marsh");
      const Lay l = layOf(c, true);
      const double S = c.least, firm = c.num("dry");
      List<Form> forms{form::Base{.height = 9, .tilt = l.at({0, 0.0012})}, rolls(0.7, clamp(S * 0.17, 60, 260), {.crest = 0, .rough = 0.6, .warp = 0.8})};
      // the way through: a low back that winds from one side to the other
      const List<V2> way = winding(r, {{r.range(-0.2, 0.2) * S, -l.out}, {r.range(-0.2, 0.2) * S, l.out}, 3, S * 0.12}), line = curve(l.line(way), 3);
      forms.push_back(form::Range{.line = line, .heights = {2.6}, .width = clamp(S * 0.05, 26, 110), .sharp = 0, .rough = 0.15});
      // firm ground in as many places as make that share of it
      const double many = max(1.0, round(1 + firm * 7)), R = S * sqrt(firm / many / 3.4);
      const List<V2> spots = apart(many, anywhere(c, r, 0.04), R * 1.9);
      const List<Ring> isles = map(spots, [&](const V2& at) { return blob(r, {.at = at, .radius = R * r.range(0.8, 1.15), .wild = 0.3, .long_ = r.range(1, 1.8), .points = 20}); });
      const List<V2> pools = apart(round(44 * (1.05 - firm)), anywhere(c, r, 0.02), S * 0.115, [&](const V2& p) { return offLine(line, p) > S * 0.06 && every(spots, [&](const V2& q) { return len(p[0] - q[0], p[1] - q[1]) > R; }); });
      // (a pool is two or three that ran together, so none is round)
      for (const V2& at : pools) {
        const double wide = S * r.range(0.022, 0.055) + 4, turn = r() * TAU;
        for (int k = 0; k < 3; k++)
          forms.push_back(form::Hollow{.at = {at[0] + cos(turn + k * r.range(0.2, 0.9)) * wide * 0.95 * k, at[1] + sin(turn + k * r.range(0.2, 0.9)) * wide * 0.95 * k}, .radius = wide * r.range(0.6, 1.05), .depth = r.range(1.1, 2), .flat = 0.5});
      }
      for (const Ring& outline : isles) forms.push_back(form::Shelf{.outline = outline, .height = r.range(1.5, 2.6), .edge = 20, .rough = 0.4});
      Waters waters = water({.rivers = 0, .lakes = 1, .clear = 0.7, .tint = "#231d10"});
      const double creeks = c.num("creeks");
      for (int i = 0; i < creeks; i++) {
        const double u = lerp(-0.42, 0.42, (i + 0.5) / creeks) * S;
        waters.said.push_back(said({"creek" + std::to_string(i + 1), snake(r, {l.line(winding(r, {{u, -l.out}, {u + r.range(-0.15, 0.15) * S, l.out}, 2, S * 0.06})), S * 0.045, clamp(S * 0.13, 40, 260)}), clamp(S * r.range(0.004, 0.011), 2, 22), 0.9}));
      }
      // (what is not firm is peat and moss under sedge, and no meadow)
      List<Region> zones{{.country = {.biomes = List<Str>{"marsh"}}, .id = "place/fen", .outline = {{-S * 9, -S * 9}, {S * 9, -S * 9}, {S * 9, S * 9}, {-S * 9, S * 9}}, .fade = 1}};
      List<Ring> dry = isles;
      dry.push_back(strip(line, S * 0.012 + 5));
      for (const Ring& outline : dry)
        zones.push_back({
          .country = {.biomes = List<Str>{"grassland"}, .stand = SomeStand{.close = 0.12, .trees = Shares{{"willow", 2}, {"alder", 3}, {"birch", 3}}, .thick = 0.12, .small = Shares{{"buttercups", 3}, {"cottongrass", 2}}, .sward = 0.95}},
          .id = "place/firm/" + std::to_string(zones.size()), .outline = outline, .fade = 12,
        });
      if (c.yes("wood")) {
        const double off = r.range(0.12, 0.26) * S, hand = r.chance(0.5) ? 1 : -1;
        const V2 at = l.at({off * hand, r.range(-0.2, 0.2) * S});
        zones.push_back({
          .country = {.biomes = List<Str>{c.climate.warmth < 5 ? "boreal" : "woodland"}, .stand = SomeStand{.close = 0.8, .trees = Shares{{"alder", 4}, {"willow", 2}, {"deadtree", 1.2}, {"snag", 0.8}}}},
          .id = "place/drowned", .outline = blob(r, {at, S * 0.24, 0.3, 1.5}), .fade = 26,
        });
      }
      return {
        .forms = forms, .age = age(0.03, {.repose = 30, .loose = 1}), .waters = waters, .has = {"marsh"}, .never = {"grassland", "woodland", "boreal", "rainwood", "monsoon", "jungle", "drywood", "alpine", "coldsteppe", "prairie", "snowfield"},
        .stand = SomeStand{.close = 0.05, .trees = Shares{{"willow", 3}, {"alder", 3}, {"birch", 1.5}, {"deadtree", 1}}, .under = Shares{{"sedgeclump", 5}, {"reeds", 4}, {"cattails", 1.5}}, .thick = 0.42, .grass = Shares{{"sedge", 3}, {"tussock", 1}}, .sward = 0.75},
        .zones = zones, .wild = true,
      };
    },
  }, {
    .id = "oasis", .label = "Oasis", .says = "A pool with palms round it, sand on every side, and rock behind for shade", .size = {.usual = 1024, .least = 256, .most = 4096},
    .params = {
      {"pool", {.says = "Metres across the water", .unit = "m", .range = V2{70, 170}, .pin = V2{12, 900}, .grows = 0.5}},
      {"dunes", {.says = "How high the sand stands round it, metres", .unit = "m", .range = V2{9, 26}, .pin = V2{0, 140}, .grows = 0.4}},
      {"rock", {.says = "What stands over it: `cliff` a long wall of rock, `butte` one block, `none` sand alone", .of = List<Str>{"cliff", "butte", "none"}}},
    },
    .climate = Weathers{.warmth = V2{14, 32}, .rain = V2{0, 0.12}}, .usual = Weathers{.warmth = V2{21, 26}, .swing = V2{8, 12}, .rain = V2{0.01, 0.06}, .latitude = V2{20, 33}},
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("oasis");
      const Lay l = layOf(c);
      const double S = c.least, R = min(c.num("pool") / 2, S * 0.2), high = c.num("dunes");
      const Str rock = c.word("rock");
      const V2 at = l.at({r.range(-0.1, 0.1) * S, r.range(-0.08, 0.08) * S});
      const double L = clamp(high * 11, 70, S * 0.4), room = R * 1.5 + clamp(S * 0.09, 30, 130);
      const List<V2> wadi = curve({l.at({r.range(-0.3, 0.3) * S, -l.out}), l.at({r.range(-0.2, 0.2) * S, -0.3 * S}), at}, 4);
      List<Form> forms{
        form::Base{.height = 110}, rolls(4 + high * 0.12, clamp(S * 0.4, 120, 600), {.crest = 0, .rough = 0.35, .within = around(c, {blob(r, {at, room * 1.5, 0.1})}), .fade = room * 0.6}),
        form::Hollow{.at = at, .radius = room * 1.4, .depth = 6, .flat = 0.45},
      };
      if (S >= 500) forms.push_back(form::Valley{.line = wadi, .floor = S * 0.03, .depth = 4, .sides = S * 0.05, .round = 0.3});
      const double cu = r.range(-0.12, 0.12) * S, cv = 0.1 * S + room;
      if (rock == "cliff") {
        List<V2> outline = winding(r, {{-S * r.range(0.3, 0.7), cv + 0.1 * S}, {S * r.range(0.3, 0.7), cv + 0.1 * S}, 4, S * 0.05});
        append(outline, List<V2>{{S * 0.6, l.out * 5}, {-S * 0.6, l.out * 5}});
        forms.push_back(form::Shelf{.outline = l.line(outline), .height = S * r.range(0.045, 0.075) + 12, .edge = S * 0.03 + 6, .steps = 2, .rough = 0.8});
      }
      if (rock == "butte") {
        const V2 p = l.at({cu, cv});
        forms.push_back(form::Peak{.at = {p[0] + at[0], p[1] + at[1]}, .radius = S * 0.13 + 14, .height = S * r.range(0.05, 0.085) + 14, .shape = r.chance(0.5) ? "butte" : "mesa", .rough = 0.8});
      }
      if (high >= 1) forms.push_back(form::Dunes{.height = high, .length = L, .to = c.climate.wind.to, .shape = r.weighted(Shares{{"barchan", 2}, {"line", 1}}), .within = around(c, {blob(r, {at, room, 0.2})}), .fade = clamp(L * 0.6, 30, 160)});
      return {
        .forms = forms, .age = age(0.12, {.repose = 34, .loose = 0.6}), .waters = water({.rivers = 0, .lakes = 0, .held = {{.id = "pool", .at = at, .radius = R, .level = 102.4}}, .clear = 2.5, .tint = "#1f5a50"}),
        .stones = Shares{{"sandstone", 3}, {"redrock", 2}, {"limestone", 1}}, .has = {"oasis"}, .never = notSand(),
      };
    },
  }};
  return all;
}

}  // namespace env::catalogue
