// JSON: a model as a game keeps it, a request as one is sent. `toJson(x)` and `fromJson<T>(text)` of whatever has its fields listed (fields.h).
#pragma once
#include "fields.h"

namespace env {

/** JSON as it was read, before it is known what it is meant to be. */
struct Json {
  enum Kind : uint8_t { Null, Truth, Number, Word, Array, Object } kind = Null;
  bool truth = false;
  double number = 0;
  Str word;
  List<Json> list;
  Named<Json> names;
  const Json* find(std::string_view name) const { return names.find(name); }
};
Json parseJson(std::string_view text);
void quoted(Str& out, std::string_view s);
Str toJson(const Json& j);

namespace few {
template <class T> struct IsOpt : std::false_type {};
template <class T> struct IsOpt<std::optional<T>> : std::true_type {};
template <class T> struct IsOpt<OrNull<T>> : std::true_type {};
/** What is not told at all where there is nothing in it. */
template <class T> struct IsMissing : std::false_type {};
template <class T> struct IsMissing<std::optional<T>> : std::true_type {};
template <class T> struct IsVariant : std::false_type {};
template <class... T> struct IsVariant<std::variant<T...>> : std::true_type { using Base = std::variant<T...>; };
template <class... T> struct IsVariant<OneOf<T...>> : std::true_type { using Base = std::variant<T...>; };
template <class T> struct IsArray : std::false_type {};
template <class T, std::size_t N> struct IsArray<std::array<T, N>> : std::true_type {};
template <class T> struct IsList : std::false_type {};
template <class T> struct IsList<std::vector<T>> : std::true_type {};
template <class T> struct IsNamed : std::false_type {};
template <class T> struct IsNamed<Named<T>> : std::true_type {};
template <class T> struct IsPair : std::false_type {};
template <class A, class B> struct IsPair<std::pair<A, B>> : std::true_type {};

template <class T> void write(Str& out, const T& x);
struct Writer {
  Str& out;
  bool first = true;
  template <class T> void operator()(std::string_view name, const T& x) {
    if constexpr (IsMissing<T>::value) { if (!x) return; }
    if (!first) out += ',';
    first = false;
    quoted(out, name), out += ':', write(out, x);
  }
  template <class T> void operator()(Flat, const T& x) {
    if constexpr (IsVariant<T>::value) std::visit([&](const auto& a) { eachField(*this, a); }, static_cast<const typename IsVariant<T>::Base&>(x));
    else eachField(*this, x);
  }
};
template <class T> void write(Str& out, const T& x) {
  if constexpr (std::is_same_v<T, bool>) out += x ? "true" : "false";
  else if constexpr (Num<T>) { const double d = static_cast<double>(x); out += std::isfinite(d) ? text(d) : "null"; }
  else if constexpr (std::is_convertible_v<const T&, std::string_view>) quoted(out, x);
  else if constexpr (std::is_same_v<T, Json>) out += toJson(x);
  else if constexpr (IsOpt<T>::value) { if (x) write(out, *x); else out += "null"; }
  else if constexpr (IsVariant<T>::value) std::visit([&](const auto& a) { write(out, a); }, static_cast<const typename IsVariant<T>::Base&>(x));
  else if constexpr (IsNamed<T>::value) { Writer w{out}; out += '{'; for (const auto& [k, v] : x) w(k, v); out += '}'; }
  else if constexpr (IsPair<T>::value) { out += '[', write(out, x.first), out += ',', write(out, x.second), out += ']'; }
  else if constexpr (IsList<T>::value || IsArray<T>::value) { bool first = true; out += '['; for (const auto& v : x) { if (!first) out += ','; first = false; write(out, v); } out += ']'; }
  else { static_assert(HasFields<T>, "no FIELDS for this"); out += '{'; eachField(Writer{out}, x); out += '}'; }
}

template <class T> void read(const Json& j, T& x);
/** Whether what was read can be a thing of this kind: its words that are always the same (`kind: "range"`) are there. */
struct Fits {
  const Json& j;
  bool fits = true;
  void operator()(std::string_view name, const std::string_view& tag) { const Json* f = j.find(name); fits = fits && f && f->kind == Json::Word && f->word == tag; }
  template <class T> void operator()(std::string_view, const T&) {}
  template <class T> void operator()(Flat, const T&) {}
};
template <class T> bool suits(const Json& j) {
  if constexpr (std::is_same_v<T, bool>) return j.kind == Json::Truth;
  else if constexpr (Num<T>) return j.kind == Json::Number;
  else if constexpr (std::is_same_v<T, Str>) return j.kind == Json::Word;
  else if constexpr (IsList<T>::value || IsArray<T>::value || IsPair<T>::value) return j.kind == Json::Array;
  else {
    if (j.kind != Json::Object) return false;
    Fits f{j};
    const T some{};
    eachField(f, some);
    return f.fits;
  }
}
struct Reader {
  const Json& j;
  void operator()(std::string_view, const std::string_view&) {}
  template <class T> void operator()(std::string_view name, T& x) { if (const Json* f = j.find(name)) read(*f, x); }
  template <class T> void operator()(Flat, T& x) { read(j, x); }
};
template <std::size_t I = 0, class V> void readOne(const Json& j, V& x) {
  if constexpr (I < std::variant_size_v<V>) {
    if (suits<std::variant_alternative_t<I, V>>(j)) read(j, x.template emplace<I>());
    else readOne<I + 1>(j, x);
  } else throw Refused("this is none of the things it can be: " + toJson(j).substr(0, 200));
}
template <class T> void read(const Json& j, T& x) {
  if constexpr (IsOpt<T>::value) { if (j.kind == Json::Null) x.reset(); else read(j, x.emplace()); }
  else if constexpr (std::is_same_v<T, Json>) x = j;
  else if constexpr (IsVariant<T>::value) readOne(j, static_cast<typename IsVariant<T>::Base&>(x));
  else {
    const auto must = [&](Json::Kind k, const char* what) { if (j.kind != k) throw Refused(Str("JSON has something else where ") + what + " should be: " + toJson(j).substr(0, 200)); };
    if constexpr (std::is_same_v<T, bool>) must(Json::Truth, "true or false"), x = j.truth;
    else if constexpr (Num<T>) must(Json::Number, "a number"), x = static_cast<T>(j.number);
    else if constexpr (std::is_same_v<T, Str>) must(Json::Word, "a word"), x = j.word;
    else if constexpr (IsNamed<T>::value) { must(Json::Object, "names"); x.clear(); for (const auto& [k, v] : j.names) read(v, x[k]); }
    else if constexpr (IsPair<T>::value) { must(Json::Array, "a list"); if (j.list.size() != 2) throw Refused("JSON has a list of another length where a pair should be"); read(j.list[0], x.first), read(j.list[1], x.second); }
    else if constexpr (IsArray<T>::value) { must(Json::Array, "a list"); if (j.list.size() != x.size()) throw Refused("JSON has a list of " + std::to_string(j.list.size()) + " where one of " + std::to_string(x.size()) + " should be"); for (std::size_t i = 0; i < x.size(); i++) read(j.list[i], x[i]); }
    else if constexpr (IsList<T>::value) { must(Json::Array, "a list"); x.clear(), x.resize(j.list.size()); for (std::size_t i = 0; i < x.size(); i++) read(j.list[i], x[i]); }
    else { must(Json::Object, "names"); eachField(Reader{j}, x); }
  }
}
}  // namespace few

template <class T> Str toJson(const T& x) { Str out; few::write(out, x); return out; }
template <class T> T fromJson(const Json& j) { T x{}; few::read(j, x); return x; }
template <class T> T fromJson(std::string_view text) { return fromJson<T>(parseJson(text)); }

}  // namespace env
