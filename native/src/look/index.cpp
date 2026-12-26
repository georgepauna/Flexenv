#include "index.h"

namespace env {

const List<Look>& LOOKS() {
  static const List<Look> all{
    {
      .id = "real", .label = "Real", .says = "As real as code makes it: leaves on twigs, wet rock, light through the air", .leaves = "cards", .chunk = 0, .facet = false, .rough = 1, .grass = "blades",
      .surface = "real", .grain = 1, .relief = 1, .shade = "real", .bands = 0, .edge = 1, .shadow = "#1a2230", .shadowed = 0, .fill = 0, .rim = 0, .line = 0, .lineColor = "#000000", .lineOwn = 0,
      .hatch = 0, .saturation = 1, .contrast = 1, .warm = 0, .poster = 0, .tone = "film", .bright = 1.35, .bloom = 0.35, .smear = 0, .sky = "real", .clouds = "real", .water = "real", .haze = 1,
    },
    {
      .id = "natural", .label = "Natural", .says = "The same country with its detail calmed: what a game of today for a wide range of machines looks like", .leaves = "cards", .chunk = 0.35,
      .facet = false, .rough = 0.6, .grass = "tufts", .surface = "real", .grain = 0.5, .relief = 0.5, .shade = "real", .bands = 0, .edge = 1, .shadow = "#2f4270", .shadowed = 0.3, .fill = 0.4, .rim = 0,
      .line = 0, .lineColor = "#000000", .lineOwn = 0, .hatch = 0, .saturation = 1.08, .contrast = 1, .warm = 0.08, .poster = 0.2, .tone = "film", .bright = 1.35, .bloom = 0.3, .smear = 0,
      .sky = "real", .clouds = "real", .water = "real", .haze = 0.8,
    },
    {
      .id = "painted", .label = "Painted", .says = "Brush strokes, soft round light, blue shadows, leaves in clumps", .leaves = "clumps", .chunk = 0.55, .facet = false, .rough = 0.45, .grass = "tufts",
      .surface = "painted", .grain = 0.85, .relief = 0.35, .shade = "soft", .bands = 0, .edge = 1, .shadow = "#4a4a9a", .shadowed = 0.6, .fill = 0.85, .rim = 0.15, .line = 0, .lineColor = "#000000",
      .lineOwn = 0, .hatch = 0, .saturation = 1.15, .contrast = 0.94, .warm = 0.4, .poster = 0.55, .tone = "plain", .bright = 1.35, .bloom = 0.4, .smear = 0.9, .sky = "painted", .clouds = "strokes",
      .water = "painted", .haze = 1.15,
    },
    {
      .id = "ink", .label = "Ink", .says = "A hand-inked comic, as Flexoid draws its people: heavy outlines, hatched shade, flat colour", .leaves = "clumps", .chunk = 0.6, .facet = false, .rough = 0.6,
      .grass = "spikes", .surface = "ink", .grain = 0.9, .relief = 0, .shade = "cel", .bands = 3, .edge = 0.12, .shadow = "#2a3354", .shadowed = 0.35, .fill = 0.7, .rim = 0, .line = 3,
      .lineColor = "#15130f", .lineOwn = 0, .hatch = 0.7, .saturation = 1.12, .contrast = 1.14, .warm = 0.04, .poster = 0.7, .tone = "plain", .bright = 1.45, .bloom = 0.0, .smear = 0, .sky = "flat",
      .clouds = "puffs", .water = "toon", .haze = 0.7,
    },
    {
      .id = "toon", .label = "Cartoon", .says = "Round crowns, fat trunks, bright colour in two or three steps of light", .leaves = "blobs", .chunk = 0.85, .facet = false, .rough = 0.15,
      .grass = "spikes", .surface = "flat", .grain = 0.25, .relief = 0, .shade = "cel", .bands = 2, .edge = 0.06, .shadow = "#5560c8", .shadowed = 0.5, .fill = 1, .rim = 0.35, .line = 1.2,
      .lineColor = "#2b2a45", .lineOwn = 0.55, .hatch = 0, .saturation = 1.12, .contrast = 1.02, .warm = 0.1, .poster = 0.8, .tone = "plain", .bright = 1.35, .bloom = 0.25, .smear = 0, .sky = "flat",
      .clouds = "puffs", .water = "toon", .haze = 0.8,
    },
    {
      .id = "lowpoly", .label = "Low poly", .says = "Flat facets and few colours, each with an edge to it", .leaves = "facets", .chunk = 0.8, .facet = true, .rough = 0.5, .grass = "spikes",
      .surface = "flat", .grain = 0, .relief = 0, .shade = "soft", .bands = 0, .edge = 1, .shadow = "#6a5cb0", .shadowed = 0.55, .fill = 0.85, .rim = 0.1, .line = 0, .lineColor = "#000000",
      .lineOwn = 0, .hatch = 0, .saturation = 1.1, .contrast = 1, .warm = 0.45, .poster = 0.8, .tone = "plain", .bright = 1.4, .bloom = 0.25, .smear = 0, .sky = "flat", .clouds = "puffs",
      .water = "toon", .haze = 1,
    },
    {
      .id = "faceted", .label = "Faceted", .says = "Everything from small triangles that can be seen, each a brushed patch of a tone of its own, in light as it is", .leaves = "shards", .chunk = 0.8,
      .facet = true, .rough = 1, .grass = "spikes", .surface = "flat", .grain = 0, .relief = 0, .shade = "real", .bands = 0, .edge = 1, .shadow = "#33456e", .shadowed = 0, .fill = 0, .rim = 0,
      .line = 0, .lineColor = "#000000", .lineOwn = 0, .hatch = 0, .saturation = 1.04, .contrast = 1.14, .warm = 0, .poster = 0, .tone = "film", .bright = 1, .bloom = 0.2, .smear = 0,
      .sky = "flat", .clouds = "puffs", .water = "toon", .haze = 1,
    },
  };
  return all;
}

namespace {
const Named<List<Str>> WORDS{
  {"leaves", {"cards", "clumps", "blobs", "facets", "shards"}}, {"grass", {"blades", "tufts", "spikes", "none"}}, {"surface", {"real", "painted", "ink", "flat"}}, {"shade", {"real", "soft", "cel"}}, {"tone", {"film", "plain"}},
  {"sky", {"real", "painted", "flat"}}, {"clouds", {"real", "puffs", "strokes"}}, {"water", {"real", "painted", "toon"}},
};
/** How far a slider that is a number goes, where that is not from 0 to 1. A shader has no more than four steps of light. */
const Named<V2> FAR{{"bands", {0, 4}}, {"line", {0, 12}}, {"fill", {0, 4}}, {"saturation", {0, 3}}, {"contrast", {0.2, 3}}, {"warm", {-1, 1}}, {"bright", {0.05, 20}}, {"bloom", {0, 4}}, {"haze", {0, 20}}};

/** Lays one slider over a look, and says what is wrong with it; it may come out of a saved model, where nobody has looked at it. */
struct Slides {
  std::string_view k;
  const Slider& to;
  bool found = false;
  Str why;
  void operator()(std::string_view name, double& x) {
    if (name != k) return;
    found = true;
    const double* v = std::get_if<double>(&to);
    if (!v) { why = "takes a number"; return; }
    const V2* far = FAR.find(k);
    const V2 goes = far ? *far : V2{0, 1};
    if (*v >= goes[0] && *v <= goes[1]) x = *v;
    else why = "goes from " + text(goes[0]) + " to " + text(goes[1]) + ", not to " + text(*v);
  }
  void operator()(std::string_view name, bool& x) {
    if (name != k) return;
    found = true;
    if (const bool* v = std::get_if<bool>(&to)) x = *v;
    else why = "takes a boolean";
  }
  void operator()(std::string_view name, Str& x) {
    if (name != k || name == "id" || name == "label" || name == "says") return;
    found = true;
    const Str* v = std::get_if<Str>(&to);
    if (!v) { why = "takes a string"; return; }
    const auto digit = [](char c) { return (c >= '0' && c <= '9') || ((c | 32) >= 'a' && (c | 32) <= 'f'); };
    if (const auto* words = WORDS.find(k)) { if (!includes(*words, *v)) { why = "is one of " + join(*words, ", ") + ", not \"" + *v + "\""; return; } }
    else if (v->size() != 7 || (*v)[0] != '#' || !std::all_of(v->begin() + 1, v->end(), digit)) { why = "is a colour as #rrggbb, not \"" + *v + "\""; return; }
    x = *v;
  }
};
}  // namespace

Look lookOf(std::string_view id) {
  const Look* base = find(LOOKS(), [&](const Look& l) { return l.id == id; });
  if (!base) throw Refused("no look \"" + Str(id) + "\": there are " + join(map(LOOKS(), [](const Look& l) { return l.id; }), ", "));
  return *base;
}
Look lookOf(const LookSaid& from) {
  Look out = lookOf(from.id);
  if (from.set) for (const auto& [k, v] : *from.set) {
    Slides s{k, v};
    eachField(s, out);
    if (!s.found) throw Refused("a look has no slider \"" + k + "\"");
    if (!s.why.empty()) throw Refused("the slider \"" + k + "\" " + s.why);
  }
  return out;
}

}  // namespace env
