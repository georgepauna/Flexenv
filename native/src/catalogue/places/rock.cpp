// Dry country and bare rock: what wind, rare floods and old seas left. Nothing hides its shape, so the shape is all.
#include "rock.h"
#include "kit.h"

namespace env::catalogue {
namespace {
/** Stone that lies in storeys, red where the country is dry. */
Shares storeys(const PlaceContext& c) {
  if (c.climate.rain < 0.4) return {{"redrock", 4}, {"sandstone", 3}, {"limestone", 1.5}};
  return {{"sandstone", 4}, {"limestone", 2}, {"redrock", 1}};
}
bool inside(const PlaceContext& c, const V2& p, double edge) { return abs(p[0]) < c.size[0] * (0.5 - edge) && abs(p[1]) < c.size[1] * (0.5 - edge); }
}  // namespace

const List<PlaceDef>& ROCK() {
  static const List<PlaceDef> all{{
    .id = "dunes", .label = "Dunes", .says = "A sea of sand: ridges a hundred metres high and kilometres long, small ones on their backs, hard flat pans between, and rock that shows through", .size = {.usual = 4096, .least = 256, .most = 8192},
    .params = {
      {"high", {.says = "How high the greatest dunes stand, metres", .unit = "m", .range = V2{42, 100}, .pin = V2{2, 240}, .grows = 0.6}},
      {"shape", {.says = "What the wind makes of them: `barchan` horned dunes on open ground, `line` long ridges, `star` great heaps", .of = List<Str>{"barchan", "line", "star"}}},
      {"pans", {.says = "How many hard flat pans lie between them", .range = V2{1, 3}, .pin = V2{0, 9}, .whole = true}},
      {"rock", {.says = "Whether rock stands out of the sand", .chance = 0.5}},
    },
    .climate = Weathers{.rain = V2{0, 0.2}}, .usual = Weathers{.warmth = V2{21, 27}, .swing = V2{8, 12}, .rain = V2{0.01, 0.06}, .latitude = V2{18, 32}},
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("dunes");
      const Lay l = layOf(c);
      const double S = c.least, high = c.num("high");
      const Str shape = c.word("shape");
      const double long_ = clamp(high * (shape == "star" ? 8 : shape == "line" ? 7 : 8.5), 60, S * 0.34);
      List<Form> forms{form::Base{.height = 180, .tilt = l.at({0, 0.003})}, rolls(4 + high * 0.1, S * 0.4, {.crest = 0, .rough = 0.3})};
      const List<V2> pans = apart(c.num("pans"), anywhere(c, r, 0.14), S * 0.24);
      const double fade = clamp(long_ * 0.4, 30, 320);
      const List<Ring> rings = map(pans, [&](const V2& at) { return blob(r, {.at = at, .radius = S * r.range(0.07, 0.12) + 24, .wild = 0.25, .long_ = r.range(1, 1.9)}); });
      const V2 to = c.climate.wind.to;
      const auto field = [&](double height, double length, const Str& shape) {
        form::Dunes d{.height = height, .length = length, .to = to, .shape = shape};
        if (!rings.empty()) d.within = around(c, rings), d.fade = fade;
        return d;
      };
      if (c.yes("rock")) {
        const double hand = r.chance(0.5) ? 1 : -1, u = hand * S * r.range(0.2, 0.34);
        const V2 at = l.at({u, r.range(-0.3, 0.3) * S});
        for (int i = 0; i < 3; i++) forms.push_back(form::Peak{.at = {at[0] + r.range(-0.06, 0.06) * S * i, at[1] + r.range(-0.06, 0.06) * S * i}, .radius = (S * r.range(0.045, 0.075) + 14) / (1 + i * 0.4), .height = (high * r.range(1.1, 1.7)) / (1 + i * 0.3), .shape = r.pick({"butte", "mesa"}), .rough = 0.9});
      }
      // one field of sand with holes in it, where the wind keeps the ground clean; and what this year's wind made ride on what a thousand years made
      forms.push_back(field(high, long_, shape));
      if (high > 24) forms.push_back(field(clamp(high * 0.055, 1.6, 6), clamp(high * 1.1, 30, 120), "barchan"));
      for (std::size_t i = 0; i < pans.size(); i++) forms.push_back(form::Hollow{.at = pans[i], .radius = S * 0.1, .depth = i ? 2.5 : 3, .flat = 0.8});
      return {.forms = forms, .age = age(0.05, {.repose = 33, .loose = 1}), .waters = water({.rivers = 0, .lakes = 0}), .stones = storeys(c), .has = {"desert"}, .never = notSand(), .wild = true};
    },
  }, {
    .id = "mesa", .label = "Mesas", .says = "Flat-topped rocks and their fallen stones on a wide dry plain, with room to ride between", .size = {.usual = 4096, .least = 512, .most = 8192},
    .params = {
      {"high", {.says = "How high the greatest stand, metres", .unit = "m", .range = V2{120, 260}, .grows = 0.5}},
      {"many", {.says = "How many tables and towers there are", .range = V2{5, 9}, .pin = V2{1, 24}, .whole = true}},
      {"wash", {.says = "Whether a dry river bed winds between them", .chance = 0.7}},
    },
    .usual = Weathers{.warmth = V2{17, 22}, .swing = V2{9, 13}, .rain = V2{0.08, 0.17}, .latitude = V2{30, 40}},
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("mesa");
      const Lay l = layOf(c, true);
      const double S = c.least, high = c.num("high"), many = c.num("many");
      const bool wash = c.yes("wash");
      const List<V2> way = curve(l.line(winding(r, {{r.range(-0.2, 0.2) * S, -l.out}, {r.range(-0.2, 0.2) * S, l.out}, 4, S * 0.1})));
      List<Form> forms{form::Base{.height = 640, .tilt = l.at({0, 0.005})}, rolls(high * 0.09, S * 0.24, {.crest = 0.1, .rough = 0.5})};
      // the greatest stands to one side, a table as long as three; the rest are what is left of its like
      struct Table { V2 at; double wide; };
      const double hand = r.chance(0.5) ? 1 : -1;
      const V2 lead = l.at({hand * S * r.range(0.2, 0.28), r.range(-0.2, 0.08) * S});
      const double big = S * r.range(0.075, 0.1), turn = r() * TAU;
      const int parts = r.int_(3, 4);
      List<Table> tables;
      const auto stands = [&](const V2& at, double wide, double tall, const char* shape) { tables.push_back({at, wide}), forms.push_back(form::Peak{.at = at, .radius = wide, .height = tall, .shape = shape, .rough = 0.85}); };
      for (int i = 0; i < parts; i++) {
        const double q = (i - (parts - 1) / 2.0) * big * 1.05, bend = r.range(-0.35, 0.35) * big;
        stands({lead[0] + cos(turn) * q - sin(turn) * bend, lead[1] + sin(turn) * q + cos(turn) * bend}, big * r.range(0.8, 1.15) + high * 0.35, high, "mesa");
      }
      const List<V2> rest = apart(many - 1, anywhere(c, r, 0.07), S * 0.14, [&](const V2& p) { return len(p[0] - lead[0], p[1] - lead[1]) > big * (1 + parts * 0.55) + S * 0.07 && offLine(way, p) > S * 0.07; });
      for (std::size_t i = 0; i < rest.size(); i++) {
        const double tall = high * r.range(0.6, 1.02);
        const bool slim = i >= 2 && r.chance(0.6);
        stands(rest[i], S * (slim ? r.range(0.014, 0.022) : r.range(0.034, 0.06)) + tall * 0.45, tall, slim ? "butte" : "mesa");
      }
      // towers that came away from a table, close before its wall
      const List<Table> before = tables;
      for (const Table& t : before) if (r.chance(0.6)) {
        const double a = r() * TAU, d = t.wide * r.range(1.02, 1.25);
        const V2 p{t.at[0] + cos(a) * d, t.at[1] + sin(a) * d};
        if (!inside(c, p, 0.02) || !(offLine(way, p) > S * 0.05)) continue;
        const double wide = S * r.range(0.008, 0.013) + high * 0.3, tall = high * r.range(0.45, 0.85);
        stands(p, wide, tall, "butte");
      }
      if (wash) forms.push_back(form::Valley{.line = way, .floor = S * 0.018 + 6, .depth = 7, .sides = S * 0.028, .round = 0.6});
      return {.forms = forms, .age = age(0.12, {.repose = 38, .loose = 0.12}), .waters = water({.rivers = c.dry ? 0.12 : 0.35, .lakes = 0, .clear = 1.2, .tint = "#6b5236"}), .stones = storeys(c), .beyond = "same"};
    },
  }, {
    .id = "canyon", .label = "Canyon", .says = "A river far below its rim, benches of rock between, side canyons that lead down, and a level floor to stand on", .size = {.usual = 4096, .least = 1024, .most = 8192},
    .params = {
      {"deep", {.says = "From the rim to the river, metres", .unit = "m", .range = V2{260, 480}, .grows = 0.6}},
      {"floor", {.says = "How wide the floor is, metres", .unit = "m", .range = V2{170, 360}, .pin = V2{20, 1500}, .grows = 0.7}},
      {"sides", {.says = "How many side canyons come into it", .range = V2{3, 5}, .pin = V2{0, 10}, .whole = true}},
    },
    .usual = Weathers{.warmth = V2{16, 21}, .swing = V2{9, 13}, .rain = V2{0.1, 0.22}, .latitude = V2{30, 40}},
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("canyon");
      const Lay l = layOf(c, true);
      const double S = c.least, deep = c.num("deep"), floor = c.num("floor");
      const List<V2> way = curve(l.line(winding(r, {{r.range(-0.16, 0.16) * S, -l.out}, {r.range(-0.16, 0.16) * S, l.out}, 4, S * 0.13})), 6);
      const double wide = deep * r.range(1.15, 1.5);
      List<Form> forms{form::Base{.height = 900 + deep, .tilt = l.at({0, 0.008})}, rolls(deep * 0.07, S * 0.34, {.crest = 0.1, .rough = 0.5})};
      // a wide upper canyon with a bench at its foot, and in it the one that the river still cuts
      const double upper = r.range(0.42, 0.56), bench = deep * r.range(0.5, 1), half = floor / 2 + wide * (1 - upper) + bench, n = c.num("sides");
      // Side canyons go up from the floor by steps to the high ground, so each is a way down. They are cut first and end short of the middle: a hole of theirs there would let the whole floor down.
      for (int i = 0; i < n; i++) {
        const V2 at = along(way, clamp((i + 0.5 + r.range(-0.28, 0.28)) / n, 0.08, 0.92) * 0.8 + 0.1);
        const double hand = i % 2 ? 1 : -1, far = half + S * r.range(0.13, 0.24);
        const V2 off = l.at({hand, r.range(-0.55, 0.55)});
        const auto p = [&](double q, double w = 0) { return V2{at[0] + off[0] * q - off[1] * w, at[1] + off[1] * q + off[0] * w}; };
        const double bend = r.range(-0.03, 0.03) * S;
        const List<V2> line = shortOf(curve({p(far, bend * 2), p(far * 0.7, bend), p(far * 0.35, -bend * 0.6), at}, 6), way, floor * 0.3 + deep * 0.4);
        const int many = static_cast<int>(line.size());
        for (const auto& [from, k] : List<V2>{{0, 0.3}, {0.3, 0.27}, {0.6, 0.3}}) forms.push_back(form::Valley{.line = slice(line, min(many - 2, static_cast<int>(from * many))), .floor = floor * 0.2, .depth = deep * k, .sides = deep * 0.36, .round = 0});
      }
      forms.push_back(form::Valley{.line = way, .floor = half * 2, .depth = deep * upper, .sides = wide * upper, .round = 0});
      forms.push_back(form::Valley{.line = way, .floor = floor, .depth = deep * (1 - upper), .sides = wide * (1 - upper), .round = 0});
      forms.push_back(form::Beds{.thick = clamp(deep * 0.09, 14, 44), .hard = 0.8});
      const double flow = clamp(floor * 0.13, 6, 60);
      return {
        .forms = forms, .age = age(0.32, {.repose = 38, .loose = 0.3}), .waters = water({.rivers = c.dry ? 0.2 : 0.4, .lakes = 0, .said = {said({"river", snake(r, {way, floor * 0.3, floor * 2.4}), flow})}, .clear = 1.2, .tint = "#6d5538"}),
        .stones = storeys(c), .beyond = "same",
      };
    },
  }, {
    .id = "badlands", .label = "Badlands", .says = "Soft striped hills cut into a thousand gullies, with flat pale washes between them that lead everywhere", .size = {.usual = 1024, .least = 256, .most = 4096},
    .params = {
      {"relief", {.says = "How high the hills stand over the washes, metres", .unit = "m", .range = V2{38, 85}, .grows = 0.4}},
      {"washes", {.says = "How many washes run through them", .range = V2{2, 4}, .pin = V2{0, 9}, .whole = true}},
    },
    .usual = Weathers{.warmth = V2{11, 18}, .swing = V2{10, 14}, .rain = V2{0.1, 0.24}, .latitude = V2{36, 48}},
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("badlands");
      const Lay l = layOf(c, true);
      const double S = c.least, high = c.num("relief"), many = c.num("washes");
      List<Form> forms{form::Base{.height = 760, .tilt = l.at({0, 0.006})}, rolls(high * 0.62, clamp(S * 0.17, 80, 420), {.crest = 0.6, .rough = 0.6, .warp = 0.6})};
      const List<V2> back = winding(r, {{-l.out, r.range(-0.2, 0.2) * S}, {l.out, r.range(-0.2, 0.2) * S}, 4, S * 0.09});
      forms.push_back(form::Range{.line = l.line(back), .heights = map(back, [&](const V2&) { return high * r.range(0.7, 1.2); }), .width = S * 0.24, .sharp = 0.5, .rough = 0.8});
      const List<V2> main = curve(l.line(winding(r, {{r.range(-0.26, 0.26) * S, -l.out}, {r.range(-0.26, 0.26) * S, l.out}, 4, S * 0.08})), 5);
      const double floor = S * 0.07 + 10;
      for (int i = 1; i < many; i++) {
        const V2 at = along(main, r.range(0.22, 0.78));
        const double hand = i % 2 ? 1 : -1;
        const V2 off = l.at({hand * l.out, r.range(-0.4, 0.4) * S});
        forms.push_back(form::Valley{
          .line = shortOf(curve({{at[0] + off[0], at[1] + off[1]}, {at[0] + off[0] * 0.45 + r.range(-0.08, 0.08) * S, at[1] + off[1] * 0.45 + r.range(-0.08, 0.08) * S}, at}, 8), main, floor / 2 + high * 0.6),
          .floor = floor * 0.65, .depth = high * 0.56, .sides = high * 1.1, .round = 0.75,
        });
      }
      if (many > 0) forms.push_back(form::Valley{.line = main, .floor = floor, .depth = high * 0.62, .sides = high * 1.3, .round = 0.75});
      forms.push_back(form::Hollow{.at = along(main, r.range(0.35, 0.65)), .radius = S * 0.09 + 12, .depth = high * 0.12, .flat = 0.75});
      forms.push_back(form::Beds{.thick = clamp(high * 0.13, 4, 14), .hard = 0.3});
      return {
        .forms = forms, .age = age(0.62, {.repose = 42, .loose = 0.42}), .waters = water({.rivers = c.dry ? 0.15 : 0.35, .lakes = 0, .clear = 0.6, .tint = "#8d7b5c"}), .stones = Shares{{"sandstone", 3}, {"redrock", 2}, {"chalk", 1}},
        .stand = SomeStand{.close = 0.03, .thick = 0.12, .sward = 0.1}, .wild = true,
      };
    },
  }, {
    .id = "karst", .label = "Karst", .says = "Towers of limestone, green to their tops, out of flat fields with a slow river between them; or high bare rock full of sinks", .size = {.usual = 2048, .least = 512, .most = 4096},
    .params = {
      {"lie", {.says = "What the rain made of it: `towers`, or `sinks` in high ground", .of = List<Str>{"towers", "sinks"}}},
      {"high", {.says = "How high the towers stand, or the high ground over its low edge, metres", .unit = "m", .range = V2{70, 160}, .grows = 0.4}},
      {"many", {.says = "How many towers or sinks there are", .range = V2{24, 44}, .pin = V2{2, 120}, .whole = true}},
    },
    .usual = Weathers{.warmth = V2{17, 23}, .swing = V2{5, 9}, .rain = V2{0.62, 0.8}, .latitude = V2{18, 28}},
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("karst");
      const Lay l = layOf(c, true);
      const double S = c.least, high = c.num("high"), many = c.num("many");
      const Shares stones{{"limestone", 1}};
      if (c.word("lie") == "sinks") {
        const double v = -S * r.range(0.2, 0.3);
        List<Form> forms{form::Base{.height = 190, .tilt = l.at({0, -0.008})}, rolls(high * 0.16, S * 0.16, {.crest = 0, .rough = 0.7})};
        forms.push_back(form::Shelf{.outline = landward(l, winding(r, {{-l.out * 1.4, v}, {l.out * 1.4, v + r.range(-0.1, 0.1) * S}, 4, S * 0.06})), .height = high, .edge = high * 1.1, .steps = 2, .rough = 0.8});
        const List<V2> sinks = apart(many, [&] { return l.at({r.range(-0.46, 0.46) * S, r.range(-0.12, 0.46) * S}); }, S * 0.085, [&](const V2& p) { return inside(c, p, 0.03); });
        List<Waters::Held> pools;
        const V2 field = l.at({r.range(-0.2, 0.2) * S, r.range(0.06, 0.2) * S});
        // most are dry and have earth in them; the roof of a few fell in down to the water
        for (const V2& at : sinks) {
          const double R = S * r.range(0.018, 0.05);
          const bool deep = pools.size() < 3 && r.chance(0.25) && len(at[0] - field[0], at[1] - field[1]) > S * 0.18;
          forms.push_back(form::Hollow{.at = at, .radius = R, .depth = R * r.range(0.25, 0.5) + 3, .flat = r.range(0.1, 0.4)});
          if (deep) pools.push_back({.id = "sink" + std::to_string(pools.size() + 1), .at = at, .radius = R * 0.55});
        }
        forms.push_back(form::Hollow{.at = field, .radius = S * 0.13, .depth = S * 0.012 + 5, .flat = 0.75});
        return {.forms = forms, .age = age(0.24, {.repose = 40, .loose = 0.4}), .waters = water({.rivers = 0.3, .lakes = 0, .held = pools, .clear = 9, .tint = "#1a5a5c"}), .stones = stones, .has = {"karstwood"}, .beyond = "same"};
      }
      const List<V2> way = curve(l.line(winding(r, {{r.range(-0.2, 0.2) * S, -l.out}, {r.range(-0.2, 0.2) * S, l.out}, 4, S * 0.12})), 5);
      const double flow = clamp(S * 0.018, 9, 60);
      List<Form> forms{form::Base{.height = 42, .tilt = l.at({0, 0.0012})}, rolls(3, S * 0.2, {.crest = 0, .rough = 0.4}), form::Valley{.line = way, .floor = flow * 3, .depth = 4, .sides = S * 0.05, .round = 0.4}};
      // they stand in groups, some run together into one wall with many heads, and open fields lie between
      const List<V2> groups = apart(clamp(round(many / 6), 2, 9), anywhere(c, r, 0.04), S * 0.24, [&](const V2& p) { return offLine(way, p) > S * 0.12; });
      const List<V2> towers = apart(many, [&] {
        const V2 g = r.pick(groups);
        const double a = r() * TAU, q = S * 0.16 * sqrt(r());
        return V2{g[0] + cos(a) * q, g[1] + sin(a) * q};
      }, S * 0.042, [&](const V2& p) { return offLine(way, p) > flow + S * 0.045 && inside(c, p, 0.01); });
      for (const V2& at : towers) {
        const double tall = high * r.range(0.4, 1.1);
        forms.push_back(form::Peak{.at = at, .radius = max(S * r.range(0.026, 0.05), tall * 0.55), .height = tall, .shape = "butte", .rough = r.range(0.85, 1)});
      }
      return {
        .forms = forms, .age = age(0.12, {.repose = 42, .loose = 0.35}), .waters = water({.rivers = 0.25, .lakes = 0.4, .said = {said({"river", snake(r, {way, S * 0.04, flow * 14}), flow})}, .clear = 2.4, .tint = "#2c5a4c"}),
        .stones = stones, .has = {"karstwood"}, .beyond = "same",
      };
    },
  }, {
    .id = "craters", .label = "Cratered ground", .says = "Pits of every age and size on pits, wide old plains between the great ones", .size = {.usual = 4096, .least = 512, .most = 16384},
    .params = {
      {"count", {.says = "How many craters show", .range = V2{90, 240}, .pin = V2{0, 900}, .whole = true}},
      {"great", {.says = "Metres across the greatest", .unit = "m", .range = V2{900, 1700}, .pin = V2{40, 9000}, .grows = 1}},
      {"relief", {.says = "How far the ground under them goes up and down, metres", .unit = "m", .range = V2{30, 110}, .pin = V2{0, 600}, .grows = 0.5}},
    },
    .own = planning::Own{.sky = Shares{{"airless", 3}, {"rust", 1}}, .dry = true, .only = List<Str>{"barren"}}, .usual = Weathers{.warmth = V2{-40, -10}, .swing = V2{30, 60}, .rain = V2{0, 0.01}, .latitude = V2{-20, 20}},
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("craters");
      const Lay l = layOf(c);
      const double S = c.least, wide = min(c.num("great"), S * 0.8), relief = c.num("relief");
      List<Form> forms{form::Base{.height = 200}, rolls(relief * 0.5, S * 0.4, {.crest = 0.1, .rough = 0.55})};
      forms.push_back(form::Craters{.count = static_cast<int>(c.num("count")), .radius = {max(6, S * 0.006), wide * 0.24}});
      // the great one is younger than most, so that its wall and its fallen storeys still stand; and level ground was poured into an old one
      const V2 at = l.at({r.range(-0.2, 0.2) * S, r.range(-0.2, 0.2) * S}), old = l.at({(l.back(at)[0] > 0 ? -1 : 1) * S * r.range(0.22, 0.32), r.range(-0.3, 0.3) * S});
      forms.push_back(form::Hollow{.at = old, .radius = wide * 0.3, .depth = wide * 0.022, .rim = wide * 0.012, .flat = 0.8});
      forms.push_back(form::Craters{.count = 1, .radius = {wide * 0.5, wide * 0.5}, .within = blob(r, {at, S * 0.02, 0})});
      return {.forms = forms, .age = age(0, {.repose = 36, .loose = 0.7}), .waters = water({.rivers = 0, .lakes = 0}), .stones = Shares{{"regolith", 3}, {"basalt", 3}}, .wild = true, .beyond = "same"};
    },
  }, {
    .id = "crater", .label = "Crater", .says = "One great ring wall with level ground inside it, a gap to come in by, and perhaps a lake", .size = {.usual = 2048, .least = 512, .most = 8192},
    .params = {
      {"wide", {.says = "Metres across from rim to rim", .unit = "m", .range = V2{950, 1350}, .pin = V2{80, 7000}, .grows = 1}},
      {"wall", {.says = "How high the wall stands over the floor, metres", .unit = "m", .range = V2{90, 190}, .grows = 0.6}},
      {"inside", {.says = "What lies in it: a `lake`, a `hill` in the middle, or `open` ground", .of = List<Str>{"lake", "hill", "open"}}},
    },
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("crater");
      const Lay l = layOf(c);
      const double S = c.least, R = min(c.num("wide") / 2, S * 0.42), wall = c.num("wall");
      const Str what = c.word("inside");
      const V2 at = l.at({r.range(-0.05, 0.05) * S, r.range(-0.05, 0.05) * S});
      const double a = r() * TAU, f = r() * TAU;
      const int n = 14;
      const auto at0 = [&](int i) { return (double(i) / n) * TAU; };
      List<Form> forms{form::Base{.height = 140, .tilt = l.at({0, 0.004})}, rolls(8 + wall * 0.06, S * 0.2, {.crest = 0.1, .rough = 0.5})};
      // the wall is a chain bent into a ring, higher on one side, with its two ends at the gap
      const auto ring = [&](double q, double k, double off = 0) { return V2{at[0] + cos(a + k + off) * q, at[1] + sin(a + k + off) * q}; };
      List<V2> ridge;
      for (int i = 0; i <= n; i++) ridge.push_back(ring(R * 0.84 * (1 + 0.07 * sin(2 * at0(i) + f) + 0.04 * sin(3 * at0(i) - f) + 0.02 * sin(7 * at0(i) + f)), 0.2 + ((TAU - 0.4) * i) / n));
      const List<V2> crest = curve(ridge, 2);
      const int many = static_cast<int>(crest.size());
      List<double> heights;
      for (int i = 0; i < many; i++) heights.push_back(wall * (0.8 + 0.2 * cos((double(i) / many - 0.5) * TAU + f)) * (i < 2 || i > many - 3 ? 0.62 : 1));
      forms.push_back(form::Range{.line = crest, .heights = heights, .width = R * 0.36, .sharp = 0.55, .rough = 0.5});
      forms.push_back(form::Hollow{.at = at, .radius = R * 0.62, .depth = what == "lake" ? wall * 0.16 : 0.5, .flat = 0.75});
      forms.push_back(form::Valley{.line = {ring(R * 0.35, 0), ring(R * 0.85, 0, r.range(-0.06, 0.06)), ring(R * 1.5, 0, r.range(-0.2, 0.2))}, .floor = R * 0.1, .depth = wall * 0.05, .sides = R * 0.16, .round = 0.5});
      if (what == "hill") append(forms, hill(r, {at, R * 0.2, wall * r.range(0.35, 0.6), 0.8}));
      const double pool = R * r.range(0.24, 0.34);
      SomeWaters waters{.rivers = c.dry ? 0 : 0.35, .lakes = 0, .clear = 9, .tint = "#16505c"};
      if (what == "lake" && c.climate.rain > 0.03) waters.held.push_back({.id = "lake", .at = ring(R * 0.17, TAU / 2), .radius = pool});
      return {.forms = forms, .age = age(c.dry ? 0.1 : 0.36, {.repose = 37, .loose = 0.55}), .waters = water(waters), .stones = Shares{{"basalt", 2}, {"granite", 2}, {"sandstone", 1}}, .beyond = "same"};
    },
  }, {
    .id = "spires", .label = "Spires", .says = "A wood of rock needles over green ground, passages between them, and an open floor in the midst", .size = {.usual = 1024, .least = 256, .most = 4096},
    .params = {
      {"high", {.says = "How high the greatest stand, metres", .unit = "m", .range = V2{55, 120}, .grows = 0.4}},
      {"close", {.says = "How close together they stand, 0 to 1", .range = V2{0.35, 0.8}, .pin = V2{0.05, 1}}},
      {"floor", {.says = "Metres across the open ground between them", .unit = "m", .range = V2{170, 280}, .pin = V2{30, 1600}, .grows = 0.8}},
    },
    .usual = Weathers{.warmth = V2{10, 17}, .swing = V2{8, 12}, .rain = V2{0.42, 0.7}, .latitude = V2{24, 40}},
    .bones = [](const PlaceContext& c) -> Bones {
      Rng r = c.rng("spires");
      const Lay l = layOf(c, true);
      const double S = c.least, high = c.num("high"), close = c.num("close"), open = min(c.num("floor") / 2, S * 0.3);
      const V2 hall = l.at({r.range(-0.08, 0.08) * S, r.range(-0.1, 0.1) * S});
      const List<V2> way = curve(l.line({{r.range(-0.24, 0.24) * S, -l.out}, {r.range(-0.2, 0.2) * S, -0.27 * S}, l.back(hall), {r.range(-0.2, 0.2) * S, 0.27 * S}, {r.range(-0.24, 0.24) * S, l.out}}));
      List<Form> forms{form::Base{.height = 420, .tilt = l.at({0, 0.012})}, rolls(high * 0.2, S * 0.26, {.crest = 0.2, .rough = 0.5})};
      const auto free = [&](const V2& p, double room) { return len(p[0] - hall[0], p[1] - hall[1]) > open + room && offLine(way, p) > S * 0.022 + room; };
      // thin walls of rock, all the way the cracks in it ran; blocks and needles are what is left of others
      const double grain = r() * TAU, many = round(lerp(20, 72, close)), gap = S * lerp(0.095, 0.05, close);
      const List<V2> rows = apart(many, anywhere(c, r, 0.02), gap, [&](const V2& p) { return free(p, S * 0.035); });
      List<V2> fins;
      for (const V2& at : rows) {
        const double tall = high * r.range(0.4, 1), a = grain + r.range(-0.16, 0.16), long_ = S * r.range(0.022, 0.055), dx = cos(a) * long_, dz = sin(a) * long_;
        if (r.chance(0.45)) forms.push_back(form::Peak{.at = at, .radius = S * r.range(0.022, 0.04) + 5, .height = tall, .shape = "butte", .rough = 1});
        else {
          const List<V2> wall{{at[0] - dx, at[1] - dz}, {at[0] + dz * 0.12, at[1] - dx * 0.12}, {at[0] + dx, at[1] + dz}};
          forms.push_back(form::Shelf{.outline = strip(wall, [&](double t) { return (S * 0.006 + 7) * (0.75 + 0.5 * sin(t * 7 + a)); }), .height = tall * 0.85, .edge = S * 0.004 + 6, .rough = 0.5});
          fins.push_back({at[0] + dx * 1.35, at[1] + dz * 1.35}), fins.push_back({at[0] - dx * 1.4, at[1] - dz * 1.4});
        }
      }
      forms.push_back(form::Hollow{.at = hall, .radius = open * 1.25, .depth = 3, .flat = 0.8});
      forms.push_back(form::Valley{.line = way, .floor = S * 0.022 + 4, .depth = 5, .sides = S * 0.04, .round = 0.4});
      const List<V2> stand = filter(fins, [&](const V2& p) { return r.chance(0.7) && free(p, 6) && inside(c, p, 0.02); });
      List<Thing> needles;
      for (const V2& at : stand) needles.push_back({.kind = "spire", .variant = r.int_(0, 5), .at = at, .turn = r() * TAU, .scale = clamp((high * r.range(0.25, 0.65)) / 28, 0.4, 2.2)});
      return {
        .forms = forms, .age = age(0.1, {.repose = 42, .loose = 0.35}), .waters = water({.rivers = c.dry ? 0 : 0.35, .lakes = 0.1, .clear = 5}),
        .stones = c.dry ? Shares{{"redrock", 3}, {"sandstone", 2}} : Shares{{"limestone", 2}, {"sandstone", 2}, {"granite", 2}}, .things = needles, .beyond = "same",
      };
    },
  }};
  return all;
}

}  // namespace env::catalogue
