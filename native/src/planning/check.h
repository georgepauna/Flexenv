// Whether a request makes sense by itself, before anything is planned: it may come out of a file, off the net or from a
// machine that writes JSON, so nothing about it is taken for granted. Everything wrong with it is said at once, by its path.
#pragma once
#include "../json.h"
#include "../request.h"

namespace env::planning {

/** A value as a sentence shows it, cut short where it is long; `undefined` for one that is not there. */
Str show(const Json* v);
inline Str show(const Json& v) { return show(&v); }
/** Whether there is nothing in a word but room, as `trim` sees it. */
bool blank(std::string_view s);
/** Everything that is wrong with a request, each said in a sentence; none if it can be planned. What the place it asks for makes of its parameters and its size is not looked at here. */
List<Str> wrongWith(const Json& request);
/** Which works, of those that are `asked` about, go so far outside a place that nobody ever comes there: a road may go out over the edge, and is worked out metre by metre as far as it goes. */
List<Str> strayWorks(const Json* works, const V2& size, Call<bool(int)> asked = nullptr);
/** What is wrong with a list of works for a place so large, as far as those go that are `asked` about: each by itself, where it lies, and what two of the list have in common. */
List<Str> wrongWorks(const Json& works, const V2& size, Call<bool(int)> asked = nullptr);
List<Str> wrongWorks(const List<Work>& works, const V2& size, Call<bool(int)> asked = nullptr);

namespace few {
template <class T> void grow(Json& j, const T& x);
struct Grower {
  Json& j;
  template <class T> void operator()(std::string_view name, const T& x) {
    if constexpr (env::few::IsMissing<T>::value) { if (!x) return; }
    j.names.emplace_back(Str(name), Json{}), grow(j.names.back().second, x);
  }
  template <class T> void operator()(Flat, const T& x) {
    if constexpr (env::few::IsVariant<T>::value) std::visit([&](const auto& a) { eachField(*this, a); }, static_cast<const typename env::few::IsVariant<T>::Base&>(x));
    else eachField(*this, x);
  }
};
template <class T> void grow(Json& j, const T& x) {
  using namespace env::few;
  if constexpr (std::is_same_v<T, bool>) j.kind = Json::Truth, j.truth = x;
  else if constexpr (Num<T>) j.kind = Json::Number, j.number = static_cast<double>(x);
  else if constexpr (std::is_convertible_v<const T&, std::string_view>) j.kind = Json::Word, j.word = Str(std::string_view(x));
  else if constexpr (IsOpt<T>::value) { if (x) grow(j, *x); }
  else if constexpr (IsVariant<T>::value) std::visit([&](const auto& a) { grow(j, a); }, static_cast<const typename IsVariant<T>::Base&>(x));
  else if constexpr (IsNamed<T>::value) { j.kind = Json::Object; for (const auto& [k, v] : x) Grower{j}(k, v); }
  else if constexpr (IsPair<T>::value) { j.kind = Json::Array, j.list.resize(2), grow(j.list[0], x.first), grow(j.list[1], x.second); }
  else if constexpr (IsList<T>::value || IsArray<T>::value) { j.kind = Json::Array, j.list.resize(x.size()); std::size_t i = 0; for (const auto& v : x) grow(j.list[i++], v); }
  else j.kind = Json::Object, eachField(Grower{j}, x);
}
}  // namespace few
/** What is already of its kinds as if it had been read, so that both are looked at in one way. What is no number stays so, where JSON itself would have nothing. */
template <class T> Json treeOf(const T& x) { Json j; few::grow(j, x); return j; }

}  // namespace env::planning
