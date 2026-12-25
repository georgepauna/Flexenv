#include "check.h"
#include "../catalogue/biomes.h"
#include "../catalogue/places.h"
#include "../catalogue/worlds.h"
#include "../flora/registry.h"
#include "../geom.h"
#include "../look/index.h"
#include "../maths.h"
#include "../rocks/forms.h"
#include "../sky/heavens.h"
#include "../sky/weather.h"
#include "../surface/ids.h"

namespace env::planning {
namespace {
using Say = Call<void(const Str&)>;
using Check = Fn<void(const Json&, const Str&, const Say&)>;
using Words = Fn<List<std::string_view>()>;
/** Metres from the middle beyond which nothing is anywhere. */
constexpr double FAR_ = 1e6;

bool record(const Json* v) { return v && v->kind == Json::Object; }
bool isList(const Json* v) { return v && v->kind == Json::Array; }
bool isWord(const Json* v) { return v && v->kind == Json::Word; }
bool isNumber(const Json& v) { return v.kind == Json::Number; }
int unitsOf(std::string_view s) { int n = 0; units(s, [&](uint32_t) { n++; }); return n; }
Str count(int n, const Str& what) { return std::to_string(n) + " " + what + (n == 1 ? "" : "s"); }

Check num(double lo = -FAR_, double hi = FAR_, const Str& what = "a number") {
  return [=](const Json& v, const Str& at, const Say& say) {
    if (!isNumber(v) || !(v.number >= lo && v.number <= hi)) say("`" + at + "` is " + what + (lo > -FAR_ || hi < FAR_ ? " from " + text(lo) + " to " + text(hi) : "") + ", not " + show(v));
  };
}
/** The nearest words there are, for one that is spelt wrong. */
Str near(const Json& v, const List<std::string_view>& all) {
  if (v.kind != Json::Word || unitsOf(v.word) > 40) return "";
  const auto pairs = [](const Str& s) {
    std::set<uint32_t> out;
    uint32_t last = 0;
    units(" " + s + " ", [&](uint32_t u) { if (last) out.insert(last << 16 | u); last = u; });
    return out;
  };
  Str low = v.word;
  for (char& c : low) if (c >= 'A' && c <= 'Z') c = static_cast<char>(c + 32);
  const auto own = pairs(low);
  List<std::pair<Str, double>> like;
  for (const std::string_view w : all) {
    const auto p = pairs(Str(w));
    int both = 0;
    for (const uint32_t q : p) if (own.count(q)) both++;
    const double s = double(both) / static_cast<double>(max(p.size(), own.size()));
    if (s > 0.4) like.push_back({Str(w), s});
  }
  sort(like, [](const auto& a, const auto& b) { return b.second - a.second; });
  if (like.empty()) return "";
  return "; " + join(map(slice(like, 0, 3), [](const auto& l) { return l.first; }), ", ") + " are near it";
}
Check word(Words list, const Str& what) {
  return [list, what](const Json& v, const Str& at, const Say& say) {
    const List<std::string_view> all = list();
    if (v.kind != Json::Word || !includes(all, v.word)) say("`" + at + "`: there is no " + what + " " + show(v) + (all.size() <= 60 ? ", there are " + join(all, ", ") : near(v, all)));
  };
}
Check words(List<Str> of) {
  return [of](const Json& v, const Str& at, const Say& say) {
    if (v.kind != Json::Word || !includes(of, v.word)) say("`" + at + "` is one of " + join(of, ", ") + ", not " + show(v));
  };
}
void name(const Json& v, const Str& at, const Say& say) {
  if (v.kind != Json::Word || blank(v.word) || unitsOf(v.word) > 120) say("`" + at + "` is a name, not " + show(v));
}
void flag(const Json& v, const Str& at, const Say& say) {
  if (v.kind != Json::Truth) say("`" + at + "` is true or false, not " + show(v));
}
void color(const Json& v, const Str& at, const Say& say) {
  const auto fine = [&] {
    if (v.kind != Json::Word || v.word.size() != 7 || v.word[0] != '#') return false;
    return every(v.word.substr(1), [](char c) { return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F'); });
  };
  if (!fine()) say("`" + at + "` is a colour as #rrggbb, not " + show(v));
}
/** A list, each of whose things is checked; of a long one that is all wrong only the first few are told. */
Check list(Check item, int least = 0, const Str& what = "thing", int most = 20000) {
  return [=](const Json& v, const Str& at, const Say& say) {
    if (v.kind != Json::Array) return say("`" + at + "` is a list, not " + show(v));
    const int n = static_cast<int>(v.list.size());
    if (n < least) return say("`" + at + "` needs " + count(least, what) + " or more, and has " + std::to_string(n));
    if (n > most) return say("`" + at + "` has " + std::to_string(n) + " " + what + "s, more than the " + std::to_string(most) + " it may have");
    int told = 0;
    const auto tell = [&](const Str& s) { told++, say(s); };
    for (int i = 0; i < n && told < 4; i++) item(v.list[i], at + "[" + std::to_string(i) + "]", tell);
  };
}
void point(const Json& v, const Str& at, const Say& say) {
  if (v.kind != Json::Array || v.list.size() != 2 || !every(v.list, [](const Json& x) { return isNumber(x) && abs(x.number) <= FAR_; })) say("`" + at + "` is a point [x, z] in metres, not " + show(v));
}
const Check& points() { static const Check all = list(point, 2, "point"); return all; }
const Check& ring() { static const Check all = list(point, 3, "point"); return all; }
bool isPoint(const Json* v) { return isList(v) && !v->list.empty() && isNumber(v->list[0]); }
V2 at2(const Json& v) { return {v.list[0].number, v.list[1].number}; }
/** The point of a list that lies farthest from its first, and how far off that is. */
std::pair<V2, double> farthest(const Json& v) {
  const V2 a = at2(v.list[0]);
  std::pair<V2, double> m{a, 0};
  for (const Json& q : v.list) {
    const V2 p = at2(q);
    const double d = len(p[0] - a[0], p[1] - a[1]);
    if (d > m.second) m = {p, d};
  }
  return m;
}
bool sound(const Check& check, const Json& v, const Str& at, const Say& say) {
  bool ok = true;
  const auto tell = [&](const Str& s) { ok = false, say(s); };
  check(v, at, tell);
  return ok;
}
/** Less than this is no length and no breadth, metres: a click without a drag. */
constexpr double LEAST = 0.01;
void line(const Json& v, const Str& at, const Say& say) {
  if (sound(points(), v, at, say) && farthest(v).second < LEAST) say("`" + at + "` goes nowhere: all its points are at " + show(v.list[0]));
}
void outline(const Json& v, const Str& at, const Say& say) {
  if (!sound(ring(), v, at, say)) return;
  const V2 a = at2(v.list[0]);
  const auto most = farthest(v);
  const V2& b = most.first;
  const double far = most.second;
  if (far < LEAST || every(v.list, [&](const Json& q) { const V2 p = at2(q); return abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) < LEAST * far; })) say("`" + at + "` has nothing inside it: all its points lie on one line");
}
/** Outlines with their holes. (A ring by itself is what is mostly given for one.) */
void mpoly(const Json& v, const Str& at, const Say& say) {
  if (isList(&v) && !v.list.empty() && isPoint(&v.list[0])) return say("`" + at + "` is a list of outlines, each a list of rings (`[[ring]]` for one without a hole), not a ring");
  const Check one = [&](const Json& r, const Str& p, const Say& tell) {
    if (isPoint(&r)) tell("`" + p + "` is a ring, not a point: `" + at + "` is `[[ring]]` for one without a hole");
    else ring()(r, p, tell);
  };
  list(list(one, 1, "ring"), 1, "outline")(v, at, say);
}
void nothing(const Json&, const Str&, const Say&) {}
Check either(Fn<bool(const Json&)> a, Check yes, Check no) {
  return [=](const Json& v, const Str& at, const Say& say) { (a(v) ? yes : no)(v, at, say); };
}
Str names(const Named<Check>& of) { return join(map(of, [](const auto& f) { return f.first; }), ", "); }
/** A record: these fields, none else, and those of `need` there. */
Check fields(Named<Check> of, List<Str> need = {}) {
  return [of, need](const Json& v, const Str& at, const Say& say) {
    if (!record(&v)) return say("`" + (at.empty() ? "the request" : at) + "` is a record of " + names(of) + ", not " + show(v));
    const auto under = [&](const Str& k) { return at.empty() ? k : at + "." + k; };
    for (const Str& k : need) if (!v.find(k)) say("`" + under(k) + "` is missing");
    for (const auto& f : v.names) {
      const Str& k = f.first;
      if (const Check* check = of.find(k)) (*check)(f.second, under(k), say);
      else say((at.empty() ? "a request" : "`" + at + "`") + " has no `" + k + "`: it has " + names(of));
    }
  };
}
Check pair(Check first, Check second, const Str& what) {
  return [=](const Json& v, const Str& at, const Say& say) {
    if (v.kind == Json::Array && v.list.size() == 2) first(v.list[0], at + "[0]", say), second(v.list[1], at + "[1]", say);
    else say("`" + at + "` is " + what + ", not " + show(v));
  };
}

template <class L> List<std::string_view> idsOf(const L& all) { List<std::string_view> out; for (const auto& x : all) out.push_back(x.id); return out; }
template <class T> List<std::string_view> keysOf(const Named<T>& all) { List<std::string_view> out; for (const auto& x : all) out.push_back(x.first); return out; }
List<std::string_view> species() { return idsOf(SPECIES()); }
List<std::string_view> rocksThere() { return idsOf(rocks::ROCKS()); }
List<std::string_view> surfaces(bool ground) { List<std::string_view> out; for (const auto& s : surface::SURFACE_INFO()) if (!ground || s.on == "ground") out.push_back(s.id); return out; }
Check biome() { return word([] { return idsOf(catalogue::BIOMES()); }, "biome"); }
Check surfaceOf() { return word([] { return surfaces(true); }, "surface of ground"); }
Check wall() { return word([] { return surfaces(false); }, "surface"); }
Check share() { return num(0, 1); }
Check shares(Words of, const Str& what) { return list(pair(word(of, what), num(0, 1e6), "a " + what + " and its share"), 0, "pair", 200); }
Check stand() {
  const Check loose = fields({{"share", share()}, {"of", shares(rocksThere, "form of rock")}}, {"share", "of"}), plants = shares(species, "plant");
  return fields({{"close", share()}, {"trees", plants}, {"under", plants}, {"thick", share()}, {"small", plants}, {"grass", plants}, {"sward", share()}, {"rocks", loose}, {"stones", loose}});
}
Named<Check> country() { return {{"biomes", list(biome(), 1, "biome", 60)}, {"stand", stand()}, {"stone", surfaceOf()}}; }
/** The two together, the first ahead: `{ ...a, ...b }`. */
Named<Check> with(Named<Check> a, const Named<Check>& b) { return a.take(b); }
void wind(const Json& v, const Str& at, const Say& say) {
  List<Str> said;
  const auto tell = [&](const Str& s) { said.push_back(s); };
  point(v, at, tell);
  if (said.empty()) {
    const V2 p = at2(v);
    const double l = len(p[0], p[1]);
    if (abs(l - 1) > 1e-6) said.push_back("`" + at + "` is a unit vector [x, z], and " + show(v) + " is " + text(round(l * 1000) / 1000) + " long");
  }
  for (const Str& s : said) say(s);
}

Check of(const Named<Check>& more, List<Str> need) {
  List<Str> all{"id"};
  append(all, need);
  return fields(with({{"id", name}, {"of", name}, {"kind", name}}, more), all);
}
const Check& layer() { static const Check all = words({"trees", "under", "rocks", "stones", "small", "grass"}); return all; }
const Named<Check>& WORKS() {
  static const Named<Check> all = [] {
    const Check skirt = either(isNumber, num(0, 500), fields({{"slope", num(1, 80)}}, {"slope"})), positive = num(0.01, FAR_, "a number of metres");
    return Named<Check>{
      {"level", of({{"outline", outline}, {"y", num()}, {"skirt", skirt}, {"wall", wall()}, {"margin", num(0, 100)}}, {"outline", "skirt"})},
      {"way", of({{"line", line}, {"width", positive}, {"skirt", skirt}, {"surface", surfaceOf()}, {"even", share()}, {"ys", list(either([](const Json& v) { return v.kind == Json::Null; }, nothing, num()), 0, "height")}, {"grade", num(0.001, 2)},
        {"bank", list(num(-1, 1))}, {"loop", flag}, {"over", words({"gap", "ford", "fill"})}}, {"line", "width", "skirt", "surface"})},
      {"pit", of({{"outline", outline}, {"y", num()}, {"depth", positive}, {"water", num()}}, {"outline", "depth"})},
      {"pool", of({{"outline", outline}, {"level", num()}, {"depth", positive}, {"edge", num(0, 500)}, {"wall", wall()}}, {"outline", "depth", "edge"})},
      {"channel", of({{"line", line}, {"width", positive}, {"depth", positive}, {"sides", num(0, 500)}, {"water", either(isNumber, num(), words({"joins"}))}, {"surface", surfaceOf()}}, {"line", "width", "depth", "sides"})},
      {"lay", of({{"outline", mpoly}, {"surface", surfaceOf()}, {"edge", num(0, 500)}}, {"outline", "surface"})},
      {"raise", of({{"outline", outline}, {"by", num(-1000, 1000)}, {"skirt", num(0, 1000)}}, {"outline", "by", "skirt"})},
      {"clear", of({{"outline", mpoly}, {"layers", list(layer(), 1, "layer", 6)}, {"margin", num(0, 1000)}}, {"outline"})},
      {"cover", of({{"outline", outline}, {"y", num()}, {"height", positive}}, {"outline", "y", "height"})},
      {"put", of({{"things", list(fields({{"id", name}, {"kind", word([] { List<std::string_view> l = species(); append(l, rocksThere()); return l; }, "plant or rock")}, {"variant", num(0, 1e6)}, {"at", point}, {"y", num()}, {"turn", num()}, {"scale", num(0.01, 100)}},
        {"id", "kind", "at"}))}}, {"things"})},
    };
  }();
  return all;
}
/** Metres past the edge of a place that somebody may still build: as far as the country round it is made as the place is. */
constexpr int PAST = 512;
void twice(const List<const Json*>& v, const Str& what, const Say& say) {
  std::set<Str> seen;
  for (const Json* x : v) {
    const Json* id = record(x) ? x->find("id") : nullptr;
    if (isWord(id) && !seen.insert(id->word).second) say("two " + what + " are called " + show(id));
  }
}
List<const Json*> listed(const Json* v) { List<const Json*> out; if (isList(v)) for (const Json& x : v->list) out.push_back(&x); return out; }
List<const Json*> listed(const Json& of, std::string_view key) { return listed(of.find(key)); }
List<const Json*> thingsOf(const List<const Json*>& works) { List<const Json*> out; for (const Json* w : works) if (record(w)) append(out, listed(*w, "things")); return out; }

Check byKey(const Str& key, const Named<Check>& all, const Str& what) {
  return [=](const Json& v, const Str& at, const Say& say) {
    const Json* k = record(&v) ? v.find(key) : nullptr;
    const Check* one = isWord(k) ? all.find(k->word) : nullptr;
    if (one) (*one)(v, at, say);
    else say("`" + at + "` is " + what + ": its `" + key + "` is one of " + names(all) + ", not " + show(k));
  };
}
const Check& work() { static const Check all = byKey("kind", WORKS(), "a work"); return all; }

const Check& REQUEST() {
  static const Check all = [] {
    const Check forbid = fields({{"forbid", words({"water", "trees", "steep"})}, {"within", ring()}, {"slope", num(1, 80)}, {"soft", flag}}, {"forbid", "within"}), pin = byKey("place", {
      {"peak", fields({{"place", name}, {"at", point}, {"height", num(1, 9000)}, {"radius", num(5, 20000)}, {"soft", flag}}, {"at"})}, {"lake", fields({{"place", name}, {"at", point}, {"radius", num(3, 8000)}, {"soft", flag}}, {"at", "radius"})},
      {"river", fields({{"place", name}, {"line", line}, {"width", num(0.5, 400)}, {"soft", flag}}, {"line"})}, {"clearing", fields({{"place", name}, {"at", point}, {"radius", num(2, 1000)}, {"soft", flag}}, {"at", "radius"})},
    }, "a pin, or something that is forbidden");
    const auto isText = [](const Json& v) { return v.kind == Json::Word; };
    const Check look = word([] { return idsOf(LOOKS()); }, "look"), paint = wall();
    /** Looked at where it is laid down (`wrongWaters` of `plan.cpp`). */
    const Check later = nothing;
    return fields({
      {"place", word([] { return idsOf(catalogue::PLACES()); }, "place")}, {"world", word([] { return idsOf(catalogue::WORLDS()); }, "world")},
      {"tags", list(word([] { List<std::string_view> l; for (const List<Str>* some : {&catalogue::AGES(), &catalogue::CULTURES(), &catalogue::GENRES()}) append(l, *some); return l; }, "tag"))}, {"seed", num(-9e15, 9e15, "a whole number")},
      {"size", either(isNumber, num(1, FAR_), pair(num(1, FAR_), num(1, FAR_), "metres a side, or [along x, along z]"))},
      // (which parameters there are is the place's to say)
      {"params", [](const Json& v, const Str& p, const Say& say) { if (!record(&v)) say("`" + p + "` is a record of the place's parameters, not " + show(v)); }},
      {"climate", fields({{"warmth", num(-150, 80)}, {"swing", num(0, 60)}, {"rain", share()}, {"latitude", num(-90, 90)}, {"wind", fields({{"to", wind}, {"speed", num(0, 60)}}, {"to", "speed"})}})},
      {"country", fields(country())}, {"zones", list(fields(with(country(), {{"id", name}, {"outline", ring()}, {"fade", num(0, 5000)}, {"warmth", num(-100, 100)}, {"rain", num(-1, 1)}}), {"id", "outline"}), 0, "zone", 200)},
      {"waters", fields({{"of", words({"water", "lava", "tar", "acid", "methane"})}, {"clear", num(0, 1000)}, {"tint", color}, {"rivers", share()}, {"lakes", share()}, {"said", later}, {"held", later}})}, {"beyond", words({"same", "sea", "ranges", "void"})},
      {"heavens", either(isText, word([] { return keysOf(sky::HEAVENS()); }, "sky"), fields({
        {"air", num(0, 10)}, {"day", color}, {"edge", color}, {"dusk", color}, {"tilt", num(0, 90)}, {"hours", num(0.1, 1e5)}, {"days", num(0.1, 1e6)}, {"gravity", num(0, 100)},
        {"bodies", list(fields({{"id", name}, {"kind", words({"sun", "moon", "planet"})}, {"size", num(0.001, 120)}, {"color", color}, {"light", num(0, 100)}, {"lag", num(-1e5, 1e5)}, {"rings", flag}, {"fixed", list(num(-1, 1), 3, "number", 3)}},
          {"id", "kind", "size", "color", "light", "lag"}), 0, "body", 40)},
      }))},
      {"step", [](const Json& v, const Str& p, const Say& say) { if (!isNumber(v) || (v.number != 0.5 && v.number != 1 && v.number != 2)) say("`" + p + "` is 0.5, 1 or 2 metres, not " + show(v)); }},
      {"constraints", list([=](const Json& v, const Str& p, const Say& say) { (record(&v) && v.find("forbid") ? forbid : pin)(v, p, say); }, 0, "constraint", 200)},
      {"use", either([](const Json& v) { return v.kind == Json::Truth && !v.truth; }, nothing, fields({{"share", share()}, {"parcel", num(4, 2000)}, {"crops", list(pair(name, num(0, 1e6), "a crop and its share"), 1, "crop", 60)}, {"bounds", words({"hedge", "wall", "ditch", "trees", "none"})}, {"lay", words({"patch", "strip", "square", "terrace"})}}))},
      {"works", list(work())}, {"gone", list(fields({{"layer", layer()}, {"at", point}}, {"layer", "at"}), 0, "thing", 1000000)},
      {"look", either(isText, look, fields({{"id", look}, {"set", [](const Json& v, const Str& p, const Say& say) { if (!record(&v)) say("`" + p + "` is a record of sliders, not " + show(v)); }}, {"paints", [paint](const Json& v, const Str& p, const Say& say) {
        if (!record(&v)) return say("`" + p + "` is a record of surfaces and their colours, not " + show(v));
        for (const auto& f : v.names) paint(treeOf(f.first), p, say), color(f.second, p + "." + f.first, say);
      }}}, {"id"}))},
      {"state", fields({{"day", num(-1e6, 1e6)}, {"hour", num(0, 24)}, {"weather", word([] { return keysOf(sky::WEATHERS()); }, "weather")}})},
    });
  }();
  return all;
}
/** Each thing that is said, once. */
struct Told {
  List<Str> all;
  void operator()(const Str& s) { if (!includes(all, s)) all.push_back(s); }
};
/** How far a tree has a point that is outside; null for none. */
const Json* strays(const Json* v, const V2& size) {
  if (isPoint(v)) {
    const double x = abs(v->list[0].number), z = v->list.size() > 1 && isNumber(v->list[1]) ? abs(v->list[1].number) : 0;
    return x > size[0] / 2 + PAST || z > size[1] / 2 + PAST ? v : nullptr;
  }
  if (isList(v)) for (const Json& p : v->list) if (const Json* f = strays(&p, size)) return f;
  return nullptr;
}
}  // namespace

bool blank(std::string_view s) {
  bool all = true;
  units(s, [&](uint32_t u) { all = all && ((u >= 9 && u <= 13) || u == 32 || u == 0xa0 || u == 0x1680 || (u >= 0x2000 && u <= 0x200a) || u == 0x2028 || u == 0x2029 || u == 0x202f || u == 0x205f || u == 0x3000 || u == 0xfeff); });
  return all;
}
Str show(const Json* v) {
  if (!v) return "undefined";
  const double n = v->number;
  Str s = v->kind == Json::Number && !std::isfinite(n) ? "\"" + text(n) + "\"" : toJson(*v);
  if (s.size() <= 48 || unitsOf(s) <= 48) return s;
  // (cut by JavaScript's count of letters, and never inside one)
  int at = 0;
  std::size_t end = 0;
  while (end < s.size()) {
    const auto c = static_cast<unsigned char>(s[end]);
    const std::size_t wide = c < 0x80 ? 1 : c < 0xe0 ? 2 : c < 0xf0 ? 3 : 4;
    at += wide == 4 ? 2 : 1;
    if (at > 45) break;
    end += wide;
  }
  return s.substr(0, end) + "...";
}

List<Str> strayWorks(const Json* works, const V2& size, Call<bool(int)> asked) {
  List<Str> out;
  if (!isList(works)) return out;
  for (int i = 0; i < static_cast<int>(works->list.size()); i++) {
    const Json& w = works->list[i];
    if (!record(&w) || (asked && !asked(i))) continue;
    const auto has = [&](const char* k) { const Json* f = w.find(k); return f && f->kind != Json::Null && !(f->kind == Json::Truth && !f->truth) && !(isNumber(*f) && !(f->number < 0 || f->number > 0)) && !(isWord(f) && f->word.empty()); };
    const Str key = has("line") ? "line" : has("outline") ? "outline" : "things";
    const Json *f = w.find(key), *p = nullptr;
    Json spots{.kind = Json::Array};
    if (key == "things" && isList(f)) {
      for (const Json& t : f->list) { const Json* at = record(&t) ? t.find("at") : nullptr; spots.list.push_back(at ? *at : Json{}); }
      p = strays(&spots, size);
    } else p = strays(f, size);
    if (p) out.push_back("`works[" + std::to_string(i) + "]." + key + "` goes to " + show(p) + ", more than " + std::to_string(PAST) + " m outside the place, which is " + text(size[0]) + " x " + text(size[1]) + " m about its middle");
  }
  return out;
}

List<Str> wrongWith(const Json& request) {
  Told told;
  const Say say = told;
  REQUEST()(request, "", say);
  if (!record(&request)) return told.all;
  twice(listed(request, "works"), "works", say), twice(listed(request, "zones"), "zones", say), twice(thingsOf(listed(request, "works")), "things", say);
  if (const Json* seed = request.find("seed"); seed && isNumber(*seed) && !isInteger(seed->number)) say("`seed` is a whole number, not " + show(seed));
  int i = 0;
  for (const Json* z : listed(request, "zones")) {
    if (record(z)) for (const Json* b : listed(*z, "biomes")) if (isWord(b) && some(catalogue::BIOMES(), [&](const catalogue::Biome& x) { return x.id == b->word && x.only == "made"; })) say("`zones[" + std::to_string(i) + "].biomes`: water, salt or the sea makes \"" + b->word + "\" where it is, and no zone can");
    i++;
  }
  return told.all;
}
List<Str> wrongWorks(const Json& works, const V2& size, Call<bool(int)> asked) {
  Told told;
  const Say say = told;
  if (!isList(&works)) return {"`works` is a list, not " + show(works)};
  bool any = false;
  for (int i = 0; i < static_cast<int>(works.list.size()); i++) if (!asked || asked(i)) any = true, work()(works.list[i], "works[" + std::to_string(i) + "]", say);
  if (any) {
    for (const Str& s : strayWorks(&works, size, asked)) say(s);
    twice(listed(&works), "works", say), twice(thingsOf(listed(&works)), "things", say);
  }
  return told.all;
}
List<Str> wrongWorks(const List<Work>& works, const V2& size, Call<bool(int)> asked) {
  // (of those that are not asked about only what they are called: two of a name may be one of them)
  Json all;
  all.kind = Json::Array, all.list.resize(works.size());
  for (int i = 0; i < static_cast<int>(works.size()); i++) {
    const Work& w = works[i];
    Json& to = all.list[i];
    if (!asked || asked(i)) { to = treeOf(w); continue; }
    to.kind = Json::Object, to.names.push_back({"id", treeOf(w.id)});
    if (const auto* put = w.as<work::Put>()) {
      Json things;
      things.kind = Json::Array;
      for (const Thing& t : put->things) { Json one; one.kind = Json::Object, one.names.push_back({"id", treeOf(t.id)}), things.list.push_back(std::move(one)); }
      to.names.push_back({"things", std::move(things)});
    }
  }
  return wrongWorks(all, size, asked);
}

}  // namespace env::planning
