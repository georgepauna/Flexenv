// Goes through anything whose fields are listed as `print` of tests/support/prints.ts does, and tells an `Eater` what it finds: one
// makes its fingerprint of it, another writes it all out to be laid beside what Node has.
#pragma once
#include "../json.h"

namespace env::test {

struct Eater {
  virtual ~Eater() = default;
  virtual void nothing() = 0;
  virtual void truth(bool v) = 0;
  virtual void number(double v) = 0;
  virtual void word(std::string_view v) = 0;
  /** A number of a typed array: a whole one, or one of 32 bits. */
  virtual void whole(int64_t v) = 0;
  virtual void single(F32 v) = 0;
  virtual void list(std::size_t n) = 0;
  virtual void item(std::size_t) {}
  virtual void object(std::size_t n) = 0;
  virtual void key(std::string_view name) = 0;
  virtual void end() {}
};
struct Print : Eater {
  uint32_t a = 0x811c9dc5u, b = 0x9e3779b9u;
  void eat(uint32_t n) { a = imul(a ^ n, 0x01000193u), a ^= a >> 15, b = imul(b ^ n, 0x85ebca6bu), b ^= b >> 13; }
  void nothing() override { eat(0); }
  void truth(bool v) override { eat(v ? 1 : 2); }
  void number(double v) override {
    if (v != v) return eat(0), eat(0x7ff80000u);
    uint64_t bits;
    v += 0.0, std::memcpy(&bits, &v, 8), eat(static_cast<uint32_t>(bits)), eat(static_cast<uint32_t>(bits >> 32));
  }
  void word(std::string_view v) override { uint32_t n = 0; units(v, [&](uint32_t) { n++; }), eat(n), units(v, [&](uint32_t c) { eat(c); }); }
  void whole(int64_t v) override { eat(static_cast<uint32_t>(v)); }
  void single(F32 v) override { uint32_t w; std::memcpy(&w, &v, 4), eat(w == 0x80000000u ? 0 : (w & 0x7fffffffu) > 0x7f800000u ? 0x7fc00000u : w); }
  void list(std::size_t n) override { eat(static_cast<uint32_t>(n)); }
  void object(std::size_t n) override { eat(static_cast<uint32_t>(n)); }
  void key(std::string_view name) override { word(name); }
  Str said() const { return hex(a, 8) + hex(b, 8); }
};
/** One line for each thing eaten: where it is, and what. */
struct Dump : Eater {
  Str out;
  List<Str> at;
  void say(std::string_view v) { for (const Str& s : at) out += s; out += ' ', out += v, out += '\n'; }
  void nothing() override { say("-"); }
  void truth(bool v) override { say(v ? "true" : "false"); }
  void number(double v) override { say(text(v)); }
  void word(std::string_view v) override { Str q; quoted(q, v), say(q); }
  void whole(int64_t v) override { say(std::to_string(v)); }
  void single(F32 v) override { say(text(v)); }
  void list(std::size_t n) override { say("list " + std::to_string(n)), at.emplace_back(); }
  void item(std::size_t i) override { at.back() = "[" + std::to_string(i) + "]"; }
  void object(std::size_t n) override { say("names " + std::to_string(n)), at.emplace_back(); }
  void key(std::string_view name) override { at.back() = "." + Str(name); }
  void end() override { at.pop_back(); }
};

template <class T> void see(Eater& e, const T& x);
struct Entry { Str name; const void* x; void (*see)(Eater&, const void*); };
struct Collect {
  List<Entry>& all;
  template <class T> void operator()(std::string_view name, const T& x) {
    if constexpr (few::IsMissing<T>::value) { if (!x) return; }
    all.push_back({Str(name), &x, [](Eater& e, const void* p) { see(e, *static_cast<const T*>(p)); }});
  }
  template <class T> void operator()(Flat, const T& x) {
    if constexpr (few::IsVariant<T>::value) std::visit([&](const auto& a) { eachField(*this, a); }, static_cast<const typename few::IsVariant<T>::Base&>(x));
    else eachField(*this, x);
  }
};
inline void seeAll(Eater& e, List<Entry> all) {
  std::sort(all.begin(), all.end(), [](const Entry& a, const Entry& b) { return a.name < b.name; });
  e.object(all.size());
  for (const Entry& f : all) e.key(f.name), f.see(e, f.x);
  e.end();
}
template <class T> struct IsKept : std::false_type {};
template <class T> struct IsKept<Shared<T>> : std::true_type {};
template <class T> struct IsKept<std::deque<T>> : std::true_type {};
template <class T> struct IsPointer : std::false_type {};
template <class T> struct IsPointer<std::shared_ptr<T>> : std::true_type {};
template <class T> struct IsPointer<std::unique_ptr<T>> : std::true_type {};
template <class T> struct IsTuple : std::false_type {};
template <class... T> struct IsTuple<std::tuple<T...>> : std::true_type {};
template <class T> struct IsNumbered : std::false_type {};
template <class T> struct IsNumbered<std::map<int, T>> : std::true_type {};
/** What JavaScript has in a typed array of whole numbers. An `Int32Array` is told from a `number[]` by nothing: say `Typed{x}`. */
template <class T> inline constexpr bool TYPED = std::is_same_v<T, uint8_t> || std::is_same_v<T, int8_t> || std::is_same_v<T, uint16_t> || std::is_same_v<T, int16_t> || std::is_same_v<T, uint32_t>;
struct Typed { const Ints& of; };

template <class T> void see(Eater& e, const T& x) {
  if constexpr (std::is_same_v<T, bool>) e.truth(x);
  else if constexpr (std::is_same_v<T, std::nullptr_t> || std::is_same_v<T, std::nullopt_t>) e.nothing();
  else if constexpr (Num<T>) e.number(static_cast<double>(x));
  else if constexpr (std::is_convertible_v<const T&, std::string_view>) e.word(x);
  else if constexpr (std::is_same_v<T, Typed>) { e.list(x.of.size()); for (std::size_t i = 0; i < x.of.size(); i++) e.item(i), e.whole(x.of[i]); e.end(); }
  else if constexpr (few::IsOpt<T>::value || IsPointer<T>::value) { if (x) see(e, *x); else e.nothing(); }
  else if constexpr (few::IsVariant<T>::value) std::visit([&](const auto& a) { see(e, a); }, static_cast<const typename few::IsVariant<T>::Base&>(x));
  else if constexpr (few::IsNamed<T>::value) { List<Entry> all; Collect c{all}; for (const auto& [k, v] : x) c(k, v); seeAll(e, std::move(all)); }
  else if constexpr (IsNumbered<T>::value) { List<Entry> all; Collect c{all}; for (const auto& [k, v] : x) c(std::to_string(k), v); seeAll(e, std::move(all)); }
  else if constexpr (few::IsPair<T>::value) e.list(2), e.item(0), see(e, x.first), e.item(1), see(e, x.second), e.end();
  else if constexpr (IsTuple<T>::value) { e.list(std::tuple_size_v<T>); std::size_t i = 0; std::apply([&](const auto&... v) { ((e.item(i++), see(e, v)), ...); }, x); e.end(); }
  else if constexpr (few::IsList<T>::value || few::IsArray<T>::value || IsKept<T>::value) {
    std::size_t i = 0;
    e.list(x.size());
    for (const auto& v : x) {
      using E = std::remove_cvref_t<decltype(v)>;
      e.item(i++);
      if constexpr (std::is_same_v<E, F32>) e.single(v);
      else if constexpr (TYPED<E>) e.whole(v);
      else if constexpr (std::is_same_v<T, std::vector<bool>>) e.truth(v);
      else see(e, v);
    }
    e.end();
  } else { static_assert(HasFields<T>, "no FIELDS for this"); List<Entry> all; Collect c{all}; eachField(c, x); seeAll(e, std::move(all)); }
}

}  // namespace env::test
