// Kinds of place: each says, from a seed and a few numbers a project can pin, the bones of a land. A place says little of
// weather and of what grows; the world and the request do, so a coast is a coast in the north and in the south seas.
// They are laid out in src/catalogue/places/, a file to each sort of country.
#pragma once
#include "../planning/own.h"
#include "../request.h"
#include "../rng.h"

namespace env::catalogue {

struct ParamDef {
  Str says;
  /** What a number is of: `m` metres. Left out, it is a share, or a number of things where it is `whole`. */
  Opt<Str> unit;
  /** A number between two, a yes or no by chance, or one of a few words. */
  Opt<V2> range;
  Opt<double> chance;
  Opt<List<Str>> of;
  /** What a number may be pinned to; left out, half of the least to twice the greatest. In a place smaller than usual that goes down with what is drawn there (`endsOf`). */
  Opt<V2> pin;
  /** A number of things: only whole ones. */
  bool whole = false;
  /** With the size of the place: `range` is for its usual size, and at another goes with the size to this power. 0 where it is left out. */
  double grows = 0;
};
struct PlaceContext {
  /** Metres along x and along z, and the lesser of the two. */
  V2 size{};
  double least = 0;
  double seed = 0;
  /** The weather it will have: which way sand lies, how high a glacier must begin. */
  const Climate& climate;
  /** Whether it is in a world that has no water to run. */
  bool dry = false;
  /** Its parameters as they were pinned, picked or drawn. */
  const Named<Param>& params;
  /** A stream of its own to each group of decisions. */
  Rng rng(std::string_view name) const { return stream(seed, "place/" + Str(name)); }
  double num(std::string_view name) const { return std::get<double>(params.at(name)); }
  bool yes(std::string_view name) const { return std::get<bool>(params.at(name)); }
  const Str& word(std::string_view name) const { return std::get<Str>(params.at(name)); }
};
struct Bones {
  List<Form> forms;
  Age age;
  Waters waters;
  /** Rocks it may be of, by share, where the request does not say. */
  Opt<Shares> stones;
  /** Biomes it has whatever the weather, or never. */
  List<Str> has, never;
  /** What grows otherwise there than in the same country elsewhere. */
  Opt<SomeStand> stand;
  /** Parts of it that are other country, under those a request asks for. */
  List<Region> zones;
  /** Things that stand there whatever is strewn: the arch, the one great tree. Their `id` is given to them. */
  List<Thing> things;
  /** Nobody keeps fields there, but where the request asks for them. */
  bool wild = false;
  /** What lies past its edge, where the request does not say; left out, more of the same. */
  Opt<Str> beyond;
};
/** Weather as ranges to draw from. */
struct Weathers { Opt<V2> warmth, swing, rain, latitude; };
struct PlaceDef {
  struct Sizes { double usual = 0, least = 0, most = 0; };
  Str id;
  Str label;
  Str says;
  /** Sizes it makes sense at, metres; the first is what it is where none is asked. */
  Sizes size;
  Named<ParamDef> params;
  /** What it has as a world has it, where no world is named: ground that nothing wore lies under no air. */
  Opt<planning::Own> own;
  /** Weather it keeps to whatever the world (a glacier is cold wherever it is): what the two have in common, or its own if they have nothing. */
  Opt<Weathers> climate;
  /** Weather it has where no world is asked for. */
  Opt<Weathers> usual;
  Fn<Bones(const PlaceContext&)> bones;
};
/** All there are, those of the library first. Each stays where it is when more are registered. */
const std::deque<PlaceDef>& PLACES();
const PlaceDef& placeOf(std::string_view id);
/** A project's own, before the first place is planned. */
void registerPlace(PlaceDef p);
/** The kinds of place a world is at home in, with how often each is drawn; without one, every kind there is. */
List<std::pair<const PlaceDef*, double>> placesFor(const Opt<Str>& world = {});

}  // namespace env::catalogue
