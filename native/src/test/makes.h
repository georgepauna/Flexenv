// What answers each kind of ask in tests/prints.json: `MAKES` of tests/support/prints.ts, one file to a kind (test/makes/<kind>.cpp, and
// for a table test/makes/table_<NAME>.cpp), so that a part of the library can be held to its prints before the rest is there.
#pragma once
#include "../land/types.h"
#include "../request.h"
#include "../rng.h"
#include "walk.h"

namespace env::test {

struct Asked {
  const Json& ask;
  /** The land it is asked of; none where it is asked of none. */
  const Land* on;
  const Land& land() const { return *on; }
  const Json& at(std::string_view name) const { if (const Json* j = ask.find(name)) return *j; throw Refused("the ask has no " + Str(name)); }
  /** What stands under a name, as the type it is meant to be: `q.get<int>("lod")`. */
  template <class T> T get(std::string_view name) const { return fromJson<T>(at(name)); }
  template <class T> T get(std::string_view name, T other) const { const Json* j = ask.find(name); return j ? fromJson<T>(*j) : other; }
};
/** What an ask gives: one thing, or several `apart`, each with a print of its own. */
struct Given {
  bool apart = false;
  List<std::pair<Str, std::function<void(Eater&)>>> fields;
  template <class T> Given& add(Str name, T x) {
    if constexpr (few::IsMissing<T>::value) { if (!x) return *this; }
    fields.emplace_back(std::move(name), [x = std::make_shared<const T>(std::move(x))](Eater& e) { see(e, *x); });
    return *this;
  }
};
/** One thing: `return given(plants);` */
template <class T> Given given(T x) { Given g; g.fields.emplace_back("", [x = std::make_shared<const T>(std::move(x))](Eater& e) { see(e, *x); }); return g; }
/** What may be nothing (`T | null`) as a field that says so, and is not left out. */
template <class T> OrNull<T> orNull(Opt<T> x) { return x ? OrNull<T>(std::move(*x)) : OrNull<T>(); }
/** Each field of a thing apart; more can be added to it. `Given{true}` begins with none. */
template <class T> Given apart(T x) {
  const auto all = std::make_shared<const T>(std::move(x));
  Given g{true, {}};
  List<Entry> fields;
  eachField(Collect{fields}, *all);
  for (const Entry& f : fields) g.fields.emplace_back(f.name, [all, f](Eater& e) { f.see(e, f.x); });
  return g;
}
/** The same of what may be nothing (`T | null`): then nothing is one thing. */
template <class T> Given apart(Opt<T> x) { return x ? apart(std::move(*x)) : given(nullptr); }

using Make = Given (*)(const Asked&);
struct Named_ { const char* kind; Make make; };
/** Those that this program has: the tool writes the list, or CMake the whole of it. */
extern const List<Named_> MAKES;

/** Numbers drawn for the arguments of a function: so many sets, each argument within its own range, set after set from `rng(seed)`. */
List<List<double>> drawn(double seed, int count, const List<V2>& within);
/** Places in a land, and some past its edge (`spots`): of an ask with `seed` and `count`. */
List<V2> spots(const Land& l, double seed, int count);
/** The model of a request; and the land of an ask (`LandAsk`), made once. Without the plan they are read from what Node wrote (test/told.cpp). */
std::shared_ptr<const Model> modelOf(const Json& request);
LandPtr landOf(const Json& ask);

}  // namespace env::test
