// Where land meets the sea, and the sea by itself. A shore has cliffs on some stretches and sand on others, somewhere a
// boat is out of the wind, and level ground behind.
#include "shore.h"
#include "kit.h"

namespace env::catalogue {
namespace {
/** Rock that stands in the sea's way: chalk in the mild north, granite, slate; dark lava where it is hot. */
Shares cliffs(const PlaceContext& c) {
  if (c.climate.warmth > 20) return {{"basalt", 3}, {"limestone", 2}};
  if (c.climate.warmth > 12) return {{"limestone", 4}, {"sandstone", 1}, {"granite", 1}};
  return {{"granite", 3}, {"slate", 2}, {"chalk", 1}, {"sandstone", 1}};
}
struct Isle { V2 at{}; double radius = 0, over = 0, deep = 0; Opt<double> long_, turn; double wild = 0.17; Opt<double> edge; };
/** Low land out of deep water: a table that comes up just over the sea and runs in all but level. */
Form isle(Rng& r, const Isle& o) {
  const double long_ = o.long_ ? *o.long_ : r.range(1, 1.8);
  return form::Shelf{.outline = blob(r, {o.at, o.radius, o.wild, long_, o.turn, 30}), .height = o.deep + o.over, .edge = o.edge ? *o.edge : clamp(o.radius * 0.5, 14, 160), .rough = 0.4};
}
}  // namespace

const List<PlaceDef>& SHORE() {
  static const List<PlaceDef> all{{
    .id = "coast", .label = "Coast", .says = "Open shore: long beaches, a headland or two, fields and dunes behind", .size = {.usual = 2048, .least = 512, .most = 8192},
    .params = {
      {"high", {.says = "How high the country stands behind the shore, metres", .unit = "m", .range = V2{16, 60}, .grows = 0.3}},
      {"cliffs", {.says = "How much of the shore is cliff, 0 to 1", .range = V2{0.1, 0.55}, .pin = V2{0, 1}}},
      {"lie", {.says = "What it has: `heads` that stand out, a `river` that comes down to the sea, a `spit` of sand with quiet water behind", .of = List<Str>{"heads", "river", "spit"}}},
    },
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("coast");
      const Lay l = layOf(c);
      const double S = c.least, high = c.num("high");
      const Str lie = c.word("lie");
      const double v = r.range(-0.16, 0.02) * S;
      const List<V2> shore = winding(r, {{-l.out * 1.4, v + r.range(-0.08, 0.08) * S}, {l.out * 1.4, v + r.range(-0.08, 0.08) * S}, 3, S * 0.05});
      List<V2> land = shore;
      if (lie == "heads") {
        List<double> heads{r.range(-0.36, -0.14)};
        if (r.chance(0.6)) heads.push_back(r.range(0.16, 0.38));
        land = slice(shore, 0, 2);
        for (const double u : heads) append(land, List<V2>{{(u - 0.09) * S, v}, {(u - 0.04) * S, v - S * r.range(0.09, 0.17)}, {(u + 0.04) * S, v - S * r.range(0.09, 0.17)}, {(u + 0.1) * S, v + 0.02 * S}});
        land.push_back(shore.back());
      }
      List<Form> forms{form::Base{.height = 9 + high * 0.55, .tilt = l.at({0, -high / S})}, rolls(high * 0.38, clamp(S * 0.32, 220, 900), {.crest = 0.15, .rough = 0.5})};
      Waters waters = seaIn(c, {.rivers = 0.45});
      if (lie == "river") {
        const double u = r.range(-0.2, 0.2) * S;
        List<V2> down = winding(r, {{u + r.range(-0.2, 0.2) * S, l.out}, {u, v + 0.02 * S}, 2, S * 0.07});
        down.push_back({u, v - 0.35 * S});
        const List<V2> way = curve(l.line(down));
        const double wide = clamp(S * 0.011, 6, 60);
        forms.push_back(form::Valley{.line = way, .floor = wide * 8, .depth = 7 + high * 0.6, .sides = S * 0.1, .round = 0.3}), waters.said.push_back(said({"river", snake(r, {way, wide * 2.4, wide * 13}), wide}));
      }
      forms.push_back(form::Coast{.outline = landward(l, land), .shore = clamp(S * 0.07, 45, 230), .deep = 34, .rough = 0.5, .cliff = c.num("cliffs")});
      if (lie == "spit") {
        // sand the sea carried along the shore, from the land out: open water before it, a flat lagoon behind
        const double hand = r.chance(0.5) ? 1 : -1, off = v - S * r.range(0.11, 0.15);
        const List<V2> line = l.line(curve({{hand * 0.62 * S, v + 0.02 * S}, {hand * 0.36 * S, off + 0.02 * S}, {0, off}, {-hand * 0.24 * S, off + 0.03 * S}}, 4));
        forms.push_back(form::Range{.line = line, .heights = {34, 24, 23, 26, 25, 24, 26, 25, 25, 24, 22}, .width = S * 0.055 + 30, .sharp = 0, .rough = 0.12});
      }
      return {.forms = forms, .age = age(0.45, {.loose = 0.8}), .waters = waters, .stones = cliffs(c)};
    },
  }, {
    .id = "bay", .label = "Bay", .says = "A beach between two headlands: anchorage before it, level ground behind it, hills round that", .size = {.usual = 2048, .least = 512, .most = 4096},
    .params = {
      {"mouth", {.says = "How wide it is open to the sea, beside the whole place, 0 to 1", .range = V2{0.24, 0.46}, .pin = V2{0.1, 0.8}}},
      {"heads", {.says = "How high the headlands stand, metres", .unit = "m", .range = V2{35, 100}, .grows = 0.4}},
      {"stream", {.says = "Whether a stream comes down into it", .chance = 0.6}},
      {"islet", {.says = "Whether an islet lies in its mouth", .chance = 0.4}},
    },
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("bay");
      const Lay l = layOf(c);
      const double S = c.least, high = c.num("heads"), mouth = (c.num("mouth") * S) / 2, u = r.range(-0.08, 0.08) * S, back = S * r.range(0.1, 0.2), front = -S * r.range(0.2, 0.3), wide = mouth * r.range(1.15, 1.5), a = r.range(-0.07, 0.07) * S, b = r.range(-0.07, 0.07) * S;
      const List<V2> shore{
        {-l.out * 1.4, front + S * 0.12 + a}, {u - mouth - S * 0.22, front + 0.04 * S + a}, {u - mouth - S * 0.07, front + a}, {u - mouth, front + 0.05 * S + a}, {u - wide, (front + back) / 2}, {u - wide * 0.72, back - 0.04 * S}, {u, back},
        {u + wide * 0.72, back - 0.04 * S}, {u + wide, (front + back) / 2}, {u + mouth, front + 0.05 * S + b}, {u + mouth + S * 0.07, front + b}, {u + mouth + S * 0.22, front + 0.04 * S + b}, {l.out * 1.4, front + S * 0.12 + b},
      };
      List<Form> forms{form::Base{.height = 12, .tilt = l.at({0, -0.012})}, rolls(6 + high * 0.08, clamp(S * 0.2, 160, 560), {.crest = 0.1, .rough = 0.5})};
      Waters waters = seaIn(c, {.rivers = 0.35, .lakes = 0.3});
      // the headlands are the ends of two hills that come down to the sea
      for (const double hand : {-1.0, 1.0}) {
        const double e = hand < 0 ? a : b;
        forms.push_back(form::Range{
          .line = l.line({{u + hand * (mouth + S * 0.05), front + e}, {u + hand * (wide + S * 0.17), S * 0.06}, {u + hand * (wide * 0.7 + S * 0.26), S * r.range(0.3, 0.5)}}),
          .heights = {high * r.range(0.75, 1), high * r.range(1, 1.5), high * r.range(1.2, 1.9)}, .width = S * r.range(0.17, 0.23), .sharp = 0.2, .rough = 0.5,
        });
      }
      forms.push_back(form::Hollow{.at = l.at({u, back + S * 0.09}), .radius = wide * 0.85, .depth = 3, .flat = 0.7});
      if (c.yes("stream")) {
        const List<V2> way = curve(l.line(winding(r, {{u + r.range(-0.2, 0.2) * S, l.out}, {u + r.range(-0.6, 0.6) * wide, back - S * 0.12}, 3, S * 0.05})));
        forms.push_back(form::Valley{.line = way, .floor = S * 0.05, .depth = 8, .sides = S * 0.09, .round = 0.3}), waters.said.push_back(said({"stream", snake(r, {way, S * 0.018, S * 0.14}), clamp(S * 0.0035, 2.5, 12)}));
      }
      forms.push_back(form::Coast{.outline = landward(l, curve(shore, 3)), .shore = clamp(S * 0.055, 40, 170), .deep = 30, .rough = 0.28, .cliff = 0.42});
      if (c.yes("islet")) append(forms, hill(r, {l.at({u + r.range(-0.4, 0.4) * mouth, front - S * r.range(0.06, 0.12)}), S * 0.055, 40 + high * 0.3, 0.8}));
      return {.forms = forms, .age = age(0.45, {.loose = 0.7}), .waters = waters, .stones = cliffs(c)};
    },
  }, {
    .id = "cliffs", .label = "Cliffs", .says = "High land that ends at the sea in a wall, stacks before it, and one way down to a beach", .size = {.usual = 1024, .least = 512, .most = 4096},
    .params = {
      {"high", {.says = "How high the wall is, metres", .unit = "m", .range = V2{45, 110}, .pin = V2{15, 400}, .grows = 0.4}},
      {"stacks", {.says = "How many stacks and skerries stand before it", .range = V2{2, 6}, .pin = V2{0, 20}, .whole = true}},
    },
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("cliffs");
      const Lay l = layOf(c);
      const double S = c.least, high = c.num("high"), v = r.range(-0.14, 0) * S, gap = r.range(-0.28, 0.28) * S;
      const auto side = [&](double hand) {
        List<V2> out;
        for (double u = l.out * 1.4; u > S * 0.09; u -= S * r.range(0.1, 0.2)) out.push_back({gap + hand * u, v + (out.size() % 2 ? 1 : -1) * r.range(0.015, 0.07) * S});
        return out;
      };
      List<V2> shore = side(-1);
      append(shore, List<V2>{{gap - S * 0.05, v + S * 0.02}, {gap, v + S * 0.09}, {gap + S * 0.05, v + S * 0.02}}), append(shore, reversed(side(1)));
      List<Form> forms{form::Base{.height = high, .tilt = l.at({r.range(-0.03, 0.03), r.range(-0.02, 0.035)})}, rolls(high * 0.12, clamp(S * 0.34, 200, 700), {.crest = 0, .rough = 0.4})};
      const List<V2> way = curve(l.line({{gap + r.range(-0.2, 0.2) * S, v + S * 0.62}, {gap + r.range(-0.06, 0.06) * S, v + S * 0.3}, {gap, v + S * 0.1}, {gap, v - S * 0.1}}));
      forms.push_back(form::Valley{.line = way, .floor = S * 0.05, .depth = high * 0.96, .sides = high * 1.5 + S * 0.03, .round = 0.2});
      forms.push_back(form::Coast{.outline = landward(l, shore), .shore = clamp(high * 0.5, 26, 110), .deep = 26, .rough = 0.55, .cliff = 1});
      // what is left of the wall where it stood before, its foot under the water
      const List<V2> wall = l.line(shore), stacks = apart(c.num("stacks"), [&] { return l.at({r.range(-0.46, 0.46) * S, v - S * r.range(0, 0.22)}); }, 34, [&](const V2& p) {
        const V2 b = l.back(p);
        const double off = offLine(wall, p);
        return off > 42 && off < 130 && b[1] < v + S * 0.02 && abs(b[0] - gap) > S * 0.06 && abs(p[0]) < c.size[0] * 0.48 && abs(p[1]) < c.size[1] * 0.48;
      });
      List<Thing> things;
      for (const V2& at : stacks) things.push_back({.kind = "stack", .variant = r.int_(0, 5), .at = at, .y = -5, .turn = r() * TAU, .scale = clamp((high * r.range(0.35, 0.8)) / 30, 0.6, 2.4)});
      // (each on the shoal that the sea has left of the rock it was cut from: the bed is thirty metres down before long)
      for (const Thing& t : things) forms.push_back(form::Peak{.at = t.at, .radius = 14 * *t.scale + 22, .height = 30, .shape = "butte", .rough = 0.5, .top = -3});
      return {.forms = forms, .age = age(0.18, {.repose = 38, .loose = 0.4}), .waters = seaIn(c, {.rivers = 0.3, .lakes = 0.1}), .stones = c.climate.warmth > 13 ? cliffs(c) : Shares{{"chalk", 4}, {"granite", 2}, {"slate", 1}, {"basalt", 1}}, .things = things};
    },
  }, {
    .id = "island", .label = "Island", .says = "High ground out of the sea, a sheltered bay, beaches and cliffs all round", .size = {.usual = 2048, .least = 512, .most = 8192},
    .params = {
      {"peak", {.says = "How high it stands, metres", .unit = "m", .range = V2{130, 400}, .grows = 0.85}},
      {"cliffs", {.says = "How much of its shore is cliff, 0 to 1", .range = V2{0.1, 0.6}, .pin = V2{0, 1}}},
      {"shape", {.says = "What shape it has: `round` about one mountain, `long` along a ridge, `horseshoe` round a bay, `twins` two hills with low land between", .of = List<Str>{"round", "long", "horseshoe", "twins"}}},
    },
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("island");
      const Lay l = layOf(c, true);
      const double S = c.least, high = max(c.num("peak") * 0.6, c.num("peak") - 13);
      const Str shape = c.word("shape");
      const bool long_ = shape == "long", horseshoe = shape == "horseshoe", twins = shape == "twins";
      List<Form> forms{form::Base{.height = 13}, rolls(9, clamp(S * 0.13, 120, 420), {.crest = 0.15, .rough = 0.5})};
      List<V2> ring;
      const int n = 36;
      const double f = r() * TAU, g = r() * TAU, bay = r.range(-0.4, 0.4), stretch = long_ || twins ? 1.35 : 1.08;
      // its shore, by the way one looks from the middle: a bay is cut into one side of any, and deep into a horseshoe
      for (int i = 0; i < n; i++) {
        const double a = (double(i) / n) * TAU, bite = max(0, 1 - abs(mod(a - bay + TAU * 1.5, TAU) - TAU / 2) / (horseshoe ? 0.62 : 0.36)), waist = twins ? 0.42 * max(0, 1 - sin(a) * sin(a) * 2.6) : 0;
        const double q = (1 + 0.1 * sin(2 * a + f) + 0.08 * sin(3 * a + g) + 0.05 * sin(5 * a - f)) * (1 - bite * bite * (3 - 2 * bite) * (horseshoe ? 0.78 : 0.34)) * (1 - waist);
        ring.push_back({cos(a) * q * (long_ ? 0.66 : twins ? 0.95 : 1), sin(a) * q * stretch});
      }
      // (as great as leaves water all round it)
      const List<V2> reach = l.line(ring);
      double R = S * r.range(0.32, 0.37);
      for (int k = 0; k < 2; k++) R = min(R, (c.size[k] * 0.43) / maxOf(map(reach, [&](const V2& p) { return abs(p[k]); })));
      const double far = R * 0.5;
      if (shape == "round") {
        forms.push_back(form::Peak{.at = l.at({-R * r.range(0.12, 0.26), r.range(-0.2, 0.2) * R}), .radius = R * 0.86, .height = high, .shape = high > R * 0.5 ? "horn" : "cone", .rough = 0.7});
        append(forms, hill(r, {l.at({R * 0.1, (r.chance(0.5) ? 1 : -1) * R * 0.55}), R * 0.36, high * 0.3}));
      } else if (long_) {
        const List<V2> line = l.line(winding(r, {{-R * 0.2, -R * stretch * 0.72}, {-R * 0.2, R * stretch * 0.72}, 2, R * 0.1}));
        const double a = r.range(0.7, 1), b = r.range(0.8, 1);
        forms.push_back(form::Range{.line = line, .heights = {0.3 * high, a / max(a, b) * high, b / max(a, b) * high, 0.3 * high}, .width = R * 0.5, .sharp = 0.5, .rough = 0.6});
      } else if (horseshoe) {
        const List<V2> arc = map(List<double>{0.95, 1.55, 2.35, 3.14, 3.95, 4.75, 5.35}, [&](double a) { return V2{cos(a + bay) * R * 0.66, sin(a + bay) * R * 0.66 * stretch}; });
        forms.push_back(form::Range{.line = l.line(curve(arc, 2)), .heights = map(List<double>{0.3, 0.45, 0.6, 0.75, 0.9, 1, 1, 0.95, 0.8, 0.7, 0.55, 0.42, 0.3}, [&](double k) { return k * high; }), .width = R * 0.42, .sharp = 0.6, .rough = 0.6});
      } else {
        forms.push_back(form::Peak{.at = l.at({0, -far * stretch * 1.15}), .radius = R * 0.62, .height = high, .shape = "cone", .rough = 0.7});
        append(forms, hill(r, {l.at({0, far * stretch * 1.15}), R * 0.5, high * r.range(0.35, 0.6), 0.7}));
      }
      forms.push_back(form::Coast{.outline = map(reach, [&](const V2& p) { return V2{p[0] * R, p[1] * R}; }), .shore = clamp(S * 0.05, 34, 220), .deep = 60, .rough = 0.42, .cliff = c.num("cliffs")});
      // somewhere to live: level ground behind the bay
      forms.push_back(form::Hollow{.at = l.at({cos(bay) * R * (horseshoe ? -0.02 : 0.42), sin(bay) * R * 0.42}), .radius = R * 0.24 + 20, .depth = 4, .flat = 0.75});
      const int islets = r.int_(0, 2);
      for (const V2& at : apart(islets, [&] {
        const double a = r() * TAU;
        return l.at({cos(a) * R * 1.32, sin(a) * R * 1.32 * stretch});
      }, S * 0.2, [&](const V2& p) { return abs(p[0]) < c.size[0] * 0.44 && abs(p[1]) < c.size[1] * 0.44; })) forms.push_back(isle(r, {at, S * 0.028, 4, 60})), append(forms, hill(r, {at, S * 0.026, 12 + high * r.range(0.04, 0.14), 0.8}));
      return {.forms = forms, .age = age(0.5, {.repose = 38, .loose = 0.6}), .waters = seaIn(c, {.rivers = 0.5, .lakes = 0.2}), .stones = cliffs(c), .beyond = "sea"};
    },
  }, {
    .id = "archipelago", .label = "Archipelago", .says = "Islands of every size with narrow water between them, one great enough to live on", .size = {.usual = 4096, .least = 1024, .most = 8192},
    .params = {
      {"islands", {.says = "How many islands there are, rocks not counted", .range = V2{6, 11}, .pin = V2{2, 24}, .whole = true}},
      {"high", {.says = "How high the greatest stands, metres", .unit = "m", .range = V2{60, 220}, .grows = 0.5}},
    },
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("archipelago");
      const Lay l = layOf(c, true);
      const double S = c.least, high = c.num("high"), deep = 30, many = c.num("islands");
      const List<V2> chain = curve(l.line(winding(r, {{r.range(-0.2, 0.2) * S, -l.V * 0.8}, {r.range(-0.2, 0.2) * S, l.V * 0.8}, 2, S * 0.17})));
      const double turn = r() * TAU;
      List<Form> forms{form::Base{.height = -deep}, rolls(7, S * 0.12, {.crest = 0, .rough = 0.4})};
      const V2 main = along(chain, r.range(0.35, 0.65));
      const double R = S * r.range(0.17, 0.21);
      List<V2> all{main};
      append(all, apart(many - 1, [&] {
        const V2 p = along(chain, r());
        return V2{p[0] + r.range(-0.22, 0.22) * S, p[1] + r.range(-0.22, 0.22) * S};
      }, S * 0.17, [&](const V2& p) { return len(p[0] - main[0], p[1] - main[1]) > R + S * 0.11 && abs(p[0]) < c.size[0] * 0.45 && abs(p[1]) < c.size[1] * 0.45; }));
      // all lie the way the rock under them does
      for (std::size_t i = 0; i < all.size(); i++) {
        const V2& at = all[i];
        const double radius = i ? S * r.range(0.04, 0.115) : R, tall = high * (i ? r.range(0.15, 0.6) : 1), way = turn + r.range(-0.25, 0.25), long_ = r.range(1.2, 2.1);
        forms.push_back(isle(r, {.at = at, .radius = radius, .over = r.range(4, 7), .deep = deep, .long_ = long_, .turn = way, .wild = 0.24}));
        // (its hill stands to one side, so that the other is low)
        const double a = r() * TAU, off = radius * (i ? 0.2 : 0.42);
        append(forms, hill(r, {{at[0] + cos(a) * off, at[1] + sin(a) * off}, radius * (i ? 0.62 : 0.55), tall, 0.8}));
        if (!i) append(forms, hill(r, {{at[0] - cos(a) * off * 1.3, at[1] - sin(a) * off * 1.3}, radius * 0.36, tall * 0.35, 0.8}));
      }
      for (const V2& at : apart(round(many * 1.2), anywhere(c, r, 0.06), S * 0.08, [&](const V2& p) { return offLine(chain, p) < S * 0.36; })) forms.push_back(form::Peak{.at = at, .radius = S * r.range(0.012, 0.024), .height = deep + r.range(1, 14), .shape = "cone", .rough = 1});
      return {.forms = forms, .age = age(0.4, {.repose = 38, .loose = 0.55}), .waters = seaIn(c, {.rivers = 0.4, .lakes = 0.4}), .stones = cliffs(c), .beyond = "sea"};
    },
  }, {
    .id = "atoll", .label = "Atoll", .says = "A ring of low sand islands on a reef, a shallow lagoon in it, and one pass to the open sea", .size = {.usual = 2048, .least = 1024, .most = 8192},
    .params = {
      {"islets", {.says = "How many islands stand on the ring", .range = V2{4, 8}, .pin = V2{1, 16}, .whole = true}},
      {"lagoon", {.says = "How deep the lagoon is, metres", .unit = "m", .range = V2{6, 16}, .pin = V2{2, 60}}},
      {"passes", {.says = "How many ways there are through the reef", .range = V2{1, 2}, .pin = V2{0, 4}, .whole = true}},
    },
    .climate = Weathers{.warmth = V2{20, 31}}, .usual = Weathers{.warmth = V2{25, 28}, .swing = V2{1, 3}, .rain = V2{0.6, 0.9}, .latitude = V2{-18, 12}},
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("atoll");
      const Lay l = layOf(c, true);
      const double S = c.least, deep = c.num("lagoon"), long_ = min(l.V / l.U, r.range(1, 1.5)), R = S * 0.35, f = r() * TAU, g = r() * TAU;
      const int n = 56;
      const auto off = [&](double a) { return 1 + 0.1 * sin(2 * a + f) + 0.09 * sin(3 * a + g) + 0.05 * sin(5 * a + f) + 0.02 * sin(9 * a + g); };
      const auto ring = [&](double k, double by = 0) {
        List<V2> out;
        for (int i = 0; i < n; i++) {
          const double a = (double(i) / n) * TAU, q = R * off(a) * k + by;
          out.push_back({(cos(a) * q) / sqrt(long_), sin(a) * q * sqrt(long_)});
        }
        return l.line(out);
      };
      List<V2> whole = ring(1);
      whole.push_back(whole[0]);
      const auto arc = [&](double a, double b, int n) {
        List<V2> out;
        for (int i = 0; i < n; i++) out.push_back(along(whole, mod(mod(a + ((b - a) * i) / (n - 1), 1) + 1, 1)));
        return out;
      };
      const double flat = clamp(S * 0.06, 60, 220);
      List<double> gates;
      for (int i = 0; i < c.num("passes"); i++) { const double from = r.range(0.1, 0.3); gates.push_back(mod(from + i * r.range(0.4, 0.55), 1)); }
      const double many = c.num("islets"), first = gates.empty() ? 0 : gates[0];
      // the reef runs from pass to pass, just under the water; the outside of it goes down a long way
      List<V2> shut;
      for (std::size_t i = 0; i < gates.size(); i++) shut.push_back({gates[i] + 0.022, (i + 1 < gates.size() ? gates[i + 1] : gates[0] + 1) - 0.022});
      if (gates.empty()) shut = {{0, 0.5}, {0.5, 1}};
      List<Form> forms{form::Base{.height = -deep}, rolls(deep * 0.16, S * 0.09, {.crest = 0, .rough = 0.5}), form::Coast{.outline = ring(1, flat * 0.9), .shore = clamp(S * 0.03, 26, 120), .deep = 95, .rough = 0.3}};
      for (const V2& s : shut)
        forms.push_back(form::Shelf{.outline = strip(arc(s[0], s[1], 22), [&](double t) { return flat * (0.62 + 0.14 * sin(t * 17 + f) + 0.1 * sin(t * 41 + g)) * sqrt(clamp(min(t, 1 - t) * 14, 0.08, 1)); }), .height = deep - 0.9, .edge = flat * 0.45, .rough = 0.7});
      // the islands lie on it: sand and broken coral that storms threw up, long and flat, no two alike
      for (int i = 0; i < many; i++) {
        const double at = first + (i + 0.5) / many + r.range(-0.14, 0.14) / many, half = (r.range(0.14, 0.44) * 0.9) / many, wide = flat * r.range(0.3, 0.62), wave = r() * TAU;
        forms.push_back(form::Shelf{.outline = strip(arc(at - half, at + half, 14), [&](double t) { return wide * sqrt(max(0.04, 1 - (2 * t - 1) * (2 * t - 1))) * (1 + 0.22 * sin(t * 9 + wave)); }), .height = r.range(2.9, 4.2), .edge = clamp(wide * 0.5, 9, 34), .rough = 0.6});
      }
      // (heads of coral in the lagoon, that a boat goes round)
      const int heads = r.int_(4, 9);
      for (const V2& at : apart(heads, [&] {
        const double a = r() * TAU, q = R * r.range(0.1, 0.72);
        return l.at({(cos(a) * q) / sqrt(long_), sin(a) * q * sqrt(long_)});
      }, S * 0.07)) forms.push_back(form::Peak{.at = at, .radius = S * r.range(0.012, 0.03), .height = deep - 1.2, .shape = "dome", .rough = 0.8});
      return {.forms = forms, .age = age(0, {.repose = 34, .loose = 1}), .waters = seaIn(c, {.rivers = 0, .lakes = 0.2, .clear = 26, .tint = "#0a5876"}), .stones = Shares{{"limestone", 1}}, .has = {"reef"}, .beyond = "sea"};
    },
  }, {
    .id = "reef", .label = "Reef", .says = "Shallow bright water over coral, lanes of sand between, a bank that stands dry, and the edge where it drops", .size = {.usual = 1024, .least = 256, .most = 4096},
    .params = {
      {"deep", {.says = "How deep the water over it is, metres", .unit = "m", .range = V2{4, 9}, .pin = V2{2, 25}}},
      {"bank", {.says = "Metres across the sand bank that stands out of the water; 0 for none", .unit = "m", .range = V2{90, 180}, .pin = V2{0, 800}, .grows = 0.6}},
      {"edge", {.says = "How far down it drops at its edge, metres", .unit = "m", .range = V2{25, 70}, .pin = V2{0, 200}}},
    },
    .climate = Weathers{.warmth = V2{20, 31}}, .usual = Weathers{.warmth = V2{24, 28}, .swing = V2{1, 4}, .rain = V2{0.4, 0.8}, .latitude = V2{-22, 24}},
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("reef");
      const Lay l = layOf(c);
      const double S = c.least, deep = c.num("deep"), wide = c.num("bank") / 2, edge = c.num("edge"), v = -S * r.range(0.18, 0.3);
      const List<V2> rim = winding(r, {{-l.out * 1.4, v + r.range(-0.1, 0.1) * S}, {l.out * 1.4, v + r.range(-0.1, 0.1) * S}, 5, S * 0.055});
      List<Form> forms{form::Base{.height = -deep}, rolls(deep * 0.42, clamp(S * 0.09, 40, 200), {.crest = 0.6, .rough = 0.6, .warp = 0.6})};
      // spurs of coral run out towards the edge, with sand between them
      for (double u = -0.62 * S; u < 0.62 * S; u += S * r.range(0.06, 0.12)) forms.push_back(form::Range{.line = l.line({{u, v + S * 0.02}, {u + r.range(-0.04, 0.04) * S, v + S * r.range(0.14, 0.3)}}), .heights = {deep * 0.75, deep * 0.35}, .width = S * 0.03 + 6, .sharp = 0, .rough = 0.5});
      if (edge >= 1) forms.push_back(form::Shelf{.outline = landward(l, rim, -1), .height = -edge, .edge = edge * 1.1 + 10, .steps = 2, .rough = 0.9});
      const V2 at = l.at({r.range(-0.18, 0.18) * S, r.range(0.04, 0.24) * S});
      if (wide >= 4) forms.push_back(isle(r, {.at = at, .radius = wide * 1.25, .over = 2.3, .deep = deep, .long_ = r.range(1.2, 2), .edge = wide * 0.42}));
      return {.forms = forms, .age = age(0, {.repose = 40, .loose = 1}), .waters = seaIn(c, {.rivers = 0, .lakes = 0, .clear = 30, .tint = "#0b6484"}), .stones = Shares{{"limestone", 1}}, .has = {"reef"}, .wild = true, .beyond = "sea"};
    },
  }, {
    .id = "ocean", .label = "Ocean", .says = "Open water to the horizon, with a mountain under it that may break the surface", .size = {.usual = 4096, .least = 512, .most = 16384},
    .params = {
      {"deep", {.says = "How deep it is, metres", .unit = "m", .range = V2{60, 260}, .pin = V2{5, 3000}, .grows = 0.3}},
      {"rock", {.says = "What comes up in it: `none`, `skerries` awash, `rock` with a landing place", .of = List<Str>{"none", "skerries", "rock"}}},
    },
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("ocean");
      const Lay l = layOf(c);
      const double S = c.least, deep = c.num("deep");
      const Str rock = c.word("rock");
      const V2 at = l.at({r.range(-0.22, 0.22) * S, r.range(-0.22, 0.22) * S});
      List<Form> forms{form::Base{.height = -deep, .tilt = l.at({0, deep * 0.12 / S})}, rolls(deep * 0.16, S * 0.3, {.crest = 0.3, .rough = 0.5})};
      const double foot = clamp(deep * 3.2, S * 0.1, S * 0.32), top = clamp(S * 0.022, 16, 60);
      forms.push_back(form::Peak{.at = at, .radius = foot, .height = deep * (rock == "none" ? r.range(0.5, 0.8) : 0.94), .shape = "cone", .rough = 0.7});
      if (rock == "rock") forms.push_back(form::Peak{.at = at, .radius = top * 5.5, .height = deep + top * r.range(0.9, 1.5), .shape = "mesa", .rough = 0.9});
      if (rock != "none") {
        const int many = rock == "rock" ? 3 : r.int_(4, 7);
        for (const V2& p : apart(many, [&] { return V2{at[0] + r.range(-0.09, 0.09) * S, at[1] + r.range(-0.09, 0.09) * S}; }, S * 0.03, [&](const V2& q) { return rock != "rock" || len(q[0] - at[0], q[1] - at[1]) > top * 5; }))
          forms.push_back(form::Peak{.at = p, .radius = S * r.range(0.008, 0.018) + 6, .height = deep + r.range(0.4, 9), .shape = "butte", .rough = 1});
      }
      Bones b{
        .forms = forms, .age = age(0, {.repose = 40, .loose = 0.3}), .waters = seaIn(c, {.rivers = 0, .lakes = 0, .clear = c.climate.warmth > 21 ? 30 : 14, .tint = c.climate.warmth > 13 ? "#0a3560" : "#0f3346"}),
        .stones = cliffs(c), .wild = true, .beyond = "sea",
      };
      if (c.climate.warmth < -1) {
        const int many = r.int_(4, 9);
        for (const V2& p : apart(many, anywhere(c, r, 0.08), S * 0.12)) b.things.push_back({.kind = "iceberg", .variant = r.int_(0, 5), .at = p, .turn = r() * TAU, .scale = r.range(0.8, 1.6)});
      }
      return b;
    },
  }};
  return all;
}

}  // namespace env::catalogue
