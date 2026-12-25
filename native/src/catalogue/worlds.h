// When, where and what kind of story. These words, their spelling and what each world stands for are shared with
// Flexoid (people) and Flexitect (structures) by convention: none of the three reads another, and a game that asks all
// of them for `norse` gets people, houses and country of one time and place. Do not rename one here alone: `tests/words.json`
// is the list all three hold, and `tests/words.test.ts` compares.
#pragma once
#include "../model.h"

namespace env::catalogue {

const List<Str>& AGES();
const List<Str>& CULTURES();
const List<Str>& GENRES();

struct World {
  struct Climate { V2 warmth{}, swing{}, rain{}, latitude{}; };
  struct Use { V2 share{}, parcel{}; Shares crops; /** `hedge`, `wall`, `ditch`, `trees`, `none` */ List<Str> bounds; /** `patch`, `strip`, `square`, `terrace` */ List<Str> lay; };
  Str id;
  Str label;
  /** What its country is like: what this library makes of the world. */
  Str says;
  List<Str> ages;
  List<Str> cultures;
  List<Str> genres;
  /** The kinds of place it is at home in, by id of `PLACES`, and how often each is drawn where none is asked for. */
  Shares places;
  /** The weather it has there, each number a range it is drawn from. */
  Climate climate;
  /** How its people keep the land, where they do. */
  Opt<Use> use;
  /** Country its people made, which a part of a place may have, by share: a park, old orchards; `""` for none. */
  Opt<Shares> patch;
  /** The weather it is first seen in, by share. */
  Shares weather;
};
FIELDS(World::Climate, warmth, swing, rain, latitude)
FIELDS(World::Use, share, parcel, crops, bounds, lay)
FIELDS(World, id, label, says, ages, cultures, genres, places, climate, use, patch, weather)

const List<World>& WORLDS();
/** A world by its id, or null. */
const World* worldOf(std::string_view id);
List<Str> tagsOf(const World& x);
/** Whether something tagged `tags` is at home in a world: the rule the three libraries share. */
bool belongs(const List<Str>& tags, const World& x);

}  // namespace env::catalogue
