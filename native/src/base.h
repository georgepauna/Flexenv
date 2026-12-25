// What every file of the core stands on: numbers as JavaScript reckons them, so that both versions make the same bits, and the
// few shapes of data the rest is written in. It is compiled once, ahead of everything (a precompiled header).
#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <deque>
#include <functional>
#include <initializer_list>
#include <limits>
#include <map>
#include <memory>
#include <mutex>
#include <optional>
#include <set>
#include <stdexcept>
#include <string>
#include <string_view>
#include <tuple>
#include <type_traits>
#include <unordered_map>
#include <unordered_set>
#include <utility>
#include <variant>
#include <vector>

namespace env {

// ---- numbers --------------------------------------------------------------------------------------------
/**
 * What a `Float32Array` holds: stored through a float, read back as a double. So a sum of two of them is reckoned in
 * doubles, as JavaScript does it, and cannot be reckoned in floats by mistake.
 */
struct F32 {
  float v;
  F32() = default;
  constexpr F32(double x) : v(static_cast<float>(x)) {}
  constexpr operator double() const { return v; }
  F32& operator+=(double x) { return *this = F32(v + x); }
  F32& operator-=(double x) { return *this = F32(v - x); }
  F32& operator*=(double x) { return *this = F32(v * x); }
  F32& operator/=(double x) { return *this = F32(v / x); }
};
static_assert(sizeof(F32) == 4);
template <class T> concept Num = std::is_arithmetic_v<std::remove_cvref_t<T>> || std::is_same_v<std::remove_cvref_t<T>, F32>;
template <class T> concept Whole = std::is_integral_v<std::remove_cvref_t<T>>;

inline constexpr double INF = std::numeric_limits<double>::infinity(), NaN = std::numeric_limits<double>::quiet_NaN();

// The library's own exact sine, exponent and the rest are in maths.h; what is here is exact on every machine. Never `std::` for either.
inline double sqrt(double x) { return std::sqrt(x); }
inline double floor(double x) { return std::floor(x); }
inline double ceil(double x) { return std::ceil(x); }
inline double trunc(double x) { return std::trunc(x); }
inline double abs(double x) { return std::fabs(x); }
inline int abs(int x) { return x < 0 ? -x : x; }
/** `Math.round`: a half goes up, also under zero. */
inline double round(double x) { const double r = std::floor(x); return std::copysign(x - r >= 0.5 ? r + 1 : r, x); }
/** `Math.sign`. */
inline double sign(double x) { return x > 0 ? 1 : x < 0 ? -1 : x; }
/** `a % b` of numbers that are not whole. */
inline double mod(double a, double b) { return std::fmod(a, b); }
/** `Math.fround`. */
inline double fround(double x) { return static_cast<float>(x); }

namespace few {
/** `Math.max` and `Math.min`: what is no number wins, and -0 is less than 0. */
inline double most(double a, double b) { return a > b ? a : b > a ? b : a == b ? (std::signbit(a) ? b : a) : NaN; }
inline double least(double a, double b) { return a < b ? a : b < a ? b : a == b ? (std::signbit(a) ? a : b) : NaN; }
template <class A, class B> using Both = std::conditional_t<std::is_same_v<A, B>, A, std::conditional_t<(sizeof(A) <= 4 && sizeof(B) <= 4 && std::is_signed_v<A> == std::is_signed_v<B>), std::common_type_t<A, B>, int64_t>>;
}  // namespace few
/** Two whole numbers give a whole one, anything else a double. */
template <Num A, Num B> constexpr auto max(A a, B b) {
  if constexpr (Whole<A> && Whole<B>) { using W = few::Both<A, B>; return W(a) > W(b) ? W(a) : W(b); }
  else return few::most(static_cast<double>(a), static_cast<double>(b));
}
template <Num A, Num B> constexpr auto min(A a, B b) {
  if constexpr (Whole<A> && Whole<B>) { using W = few::Both<A, B>; return W(a) < W(b) ? W(a) : W(b); }
  else return few::least(static_cast<double>(a), static_cast<double>(b));
}
template <Num A, Num B, Num C, Num... R> constexpr auto max(A a, B b, C c, R... r) { return max(max(a, b), c, r...); }
template <Num A, Num B, Num C, Num... R> constexpr auto min(A a, B b, C c, R... r) { return min(min(a, b), c, r...); }
/** `Math.max(...list)`. */
template <class L> double maxOf(const L& l) { double m = -INF; for (const auto& v : l) m = few::most(m, static_cast<double>(v)); return m; }
template <class L> double minOf(const L& l) { double m = INF; for (const auto& v : l) m = few::least(m, static_cast<double>(v)); return m; }

/** `x || other`: nought and what is no number give the other. */
inline double either(double x, double other) { return x != 0 && x == x ? x : other; }
/** `x | 0`, and of numbers beyond 32 bits what JavaScript keeps of them. */
inline int32_t toInt(double x) {
  if (x >= -2147483648.0 && x <= 2147483647.0) return static_cast<int32_t>(x);
  if (!std::isfinite(x)) return 0;
  const double m = std::fmod(std::trunc(x), 4294967296.0);
  return static_cast<int32_t>(static_cast<uint32_t>(static_cast<int64_t>(m)));
}
/** `x >>> 0`. */
inline uint32_t toUint(double x) { return static_cast<uint32_t>(toInt(x)); }
/** What a `Uint8Array` keeps of a number that may lie outside it. */
inline uint8_t toByte(double x) { return static_cast<uint8_t>(toInt(x)); }
/** `Math.imul`. */
constexpr uint32_t imul(uint32_t a, uint32_t b) { return a * b; }
/** A seed or a place on a lattice as the 32 bits that are stirred: from any kind of number, as `^` and `Math.imul` take it. */
template <Num N> uint32_t word(N x) { if constexpr (Whole<N>) return static_cast<uint32_t>(x); else return toUint(static_cast<double>(x)); }
/** `Number.isInteger`. */
inline bool isInteger(double x) { return std::isfinite(x) && std::floor(x) == x; }

// ---- lists ----------------------------------------------------------------------------------------------
using Str = std::string;
template <class T> using List = std::vector<T>;
/** Something that may be missing (`undefined`, or a `null` inside a list). */
template <class T> using Opt = std::optional<T>;
/** A field that is there and may say "nothing" (`T | null`): it has its place in a fingerprint, where one that is missing has none. */
template <class T> struct OrNull : std::optional<T> { using std::optional<T>::optional; };
/** A `Float32Array`; `Doubles` a `Float64Array`, `Bytes` a `Uint8Array`, `Ints` an `Int32Array`. A `number[]` is a `List<double>` or a `List<int>`, never one of `uint8_t`, `uint16_t`, `int16_t` or `uint32_t`: those have a fingerprint of their own. */
using Floats = std::vector<F32>;
using Doubles = std::vector<double>;
using Bytes = std::vector<uint8_t>;
using Ints = std::vector<int32_t>;

/** `value ?? other`. */
template <class T, class U> T orElse(const std::optional<T>& v, U&& other) { return v ? *v : static_cast<T>(std::forward<U>(other)); }

/** `list.sort((a, b) => …)`: `by` gives a difference, as in JavaScript, and what is alike stays in its order. */
template <class L, class F> void sort(L& l, F by) { std::stable_sort(l.begin(), l.end(), [&](const auto& a, const auto& b) { return by(a, b) < 0; }); }
template <class L, class F> auto map(const L& l, F f) { std::vector<std::decay_t<decltype(f(*std::begin(l)))>> out; out.reserve(std::size(l)); for (const auto& x : l) out.push_back(f(x)); return out; }
template <class L, class F> auto filter(const L& l, F f) { std::vector<std::decay_t<decltype(*std::begin(l))>> out; for (const auto& x : l) if (f(x)) out.push_back(x); return out; }
template <class L, class F> bool some(const L& l, F f) { for (const auto& x : l) if (f(x)) return true; return false; }
template <class L, class F> bool every(const L& l, F f) { for (const auto& x : l) if (!f(x)) return false; return true; }
/** The first that answers, or null. */
template <class L, class F> auto find(const L& l, F f) -> decltype(&*std::begin(l)) { for (const auto& x : l) if (f(x)) return &x; return nullptr; }
template <class L, class F> int findIndex(const L& l, F f) { int i = 0; for (const auto& x : l) { if (f(x)) return i; i++; } return -1; }
template <class L, class T> int indexOf(const L& l, const T& one) { int i = 0; for (const auto& x : l) { if (x == one) return i; i++; } return -1; }
template <class L, class T> bool includes(const L& l, const T& one) { return indexOf(l, one) >= 0; }
template <class T> bool includes(std::initializer_list<T> l, const std::type_identity_t<T>& one) { return std::find(l.begin(), l.end(), one) != l.end(); }
/** Whether a word is one of these. */
inline bool includes(std::initializer_list<std::string_view> l, std::string_view one) { return std::find(l.begin(), l.end(), one) != l.end(); }
/** `list.push(...more)`. */
template <class T, class L> void append(std::vector<T>& to, const L& more) { to.insert(to.end(), std::begin(more), std::end(more)); }
/** `list.slice(from, to)`, counted from the end where below 0. */
template <class T> std::vector<T> slice(const std::vector<T>& l, int from, int to = std::numeric_limits<int>::max()) {
  const int n = static_cast<int>(l.size()), a = from < 0 ? max(0, n + from) : min(from, n), b = to < 0 ? max(0, n + to) : min(to, n);
  return a < b ? std::vector<T>(l.begin() + a, l.begin() + b) : std::vector<T>();
}
template <class T> std::vector<T> reversed(std::vector<T> l) { std::reverse(l.begin(), l.end()); return l; }

/** Names and what stands under them, in the order they were given: a `Record<string, T>`, and a `Map` of few. */
template <class T> struct Named : std::vector<std::pair<Str, T>> {
  using Base = std::vector<std::pair<Str, T>>;
  using Base::Base;
  T* find(std::string_view name) { for (auto& e : *this) if (e.first == name) return &e.second; return nullptr; }
  const T* find(std::string_view name) const { for (const auto& e : *this) if (e.first == name) return &e.second; return nullptr; }
  bool has(std::string_view name) const { return find(name) != nullptr; }
  /** What stands under a name, made if nothing does. */
  T& operator[](std::string_view name) { if (T* t = find(name)) return *t; this->emplace_back(Str(name), T{}); return this->back().second; }
  const T& at(std::string_view name) const { if (const T* t = find(name)) return *t; throw std::out_of_range("nothing by the name " + Str(name)); }
  T get(std::string_view name, T other) const { const T* t = find(name); return t ? *t : other; }
  /** Takes everything of the other over its own: `{ ...this, ...other }`. */
  Named& take(const Named& other) { for (const auto& [k, v] : other) (*this)[k] = v; return *this; }
};

/** One of several kinds of thing: `x.as<form::Range>()` gives it if it is that, else null. */
template <class... T> struct OneOf : std::variant<T...> {
  using Base = std::variant<T...>;
  using Base::Base;
  const Base& base() const { return *this; }
  Base& base() { return *this; }
  template <class K> const K* as() const { return std::get_if<K>(&base()); }
  template <class K> K* as() { return std::get_if<K>(&base()); }
  template <class K> bool is() const { return std::holds_alternative<K>(base()); }
  /** `x.visit([](const auto& f) { … })`, for what they all have. */
  template <class F> decltype(auto) visit(F&& f) const { return std::visit(std::forward<F>(f), base()); }
  template <class F> decltype(auto) visit(F&& f) { return std::visit(std::forward<F>(f), base()); }
};

// ---- functions ------------------------------------------------------------------------------------------
namespace few {
/** How many of the arguments `A...` a callable takes, counted from the first; -1 where it takes none of these ways. */
template <class R, class F, class T, std::size_t... I> constexpr bool takes(std::index_sequence<I...>) { return std::is_invocable_r_v<R, F&, std::tuple_element_t<I, T>...>; }
template <class R, class F, class T, std::size_t N> constexpr int count() {
  if constexpr (takes<R, F, T>(std::make_index_sequence<N>{})) return static_cast<int>(N);
  else if constexpr (N > 0) return count<R, F, T, N - 1>();
  else return -1;
}
template <class R, class F, class T, std::size_t... I> R call(F& f, T&& t, std::index_sequence<I...>) {
  if constexpr (std::is_void_v<R>) f(std::forward<std::tuple_element_t<I, T>>(std::get<I>(t))...);
  else return static_cast<R>(f(std::forward<std::tuple_element_t<I, T>>(std::get<I>(t))...));
}
}  // namespace few

/** A function that is kept. As in JavaScript it may be given one that leaves the last arguments out. */
template <class S> struct Fn;
template <class R, class... A> struct Fn<R(A...)> : std::function<R(A...)> {
  using Base = std::function<R(A...)>;
  using Args = std::tuple<A...>;
  Fn() = default;
  Fn(std::nullptr_t) {}
  Fn(std::nullopt_t) {}
  template <class F> requires(!std::is_base_of_v<Base, std::decay_t<F>> && few::count<R, std::decay_t<F>, Args, sizeof...(A)>() >= 0)
  Fn(F&& f) : Base(wrap(std::forward<F>(f))) {}
 private:
  template <class F> static Base wrap(F&& f) {
    using D = std::decay_t<F>;
    constexpr int n = few::count<R, D, Args, sizeof...(A)>();
    if constexpr (n == static_cast<int>(sizeof...(A))) return Base(std::forward<F>(f));
    else return Base([f = D(std::forward<F>(f))](A... a) mutable -> R { return few::call<R>(f, std::tuple<A&&...>(std::forward<A>(a)...), std::make_index_sequence<static_cast<std::size_t>(n)>{}); });
  }
};
/** A function that is only asked while the call lasts: passing one costs nothing. Never kept, never given back. */
template <class S> class Call;
template <class R, class... A> class Call<R(A...)> {
  void* of = nullptr;
  R (*ask)(void*, A...) = nullptr;
 public:
  Call() = default;
  Call(std::nullptr_t) {}
  template <class F> requires(!std::is_same_v<std::remove_cvref_t<F>, Call> && few::count<R, std::remove_reference_t<F>, std::tuple<A...>, sizeof...(A)>() >= 0)
  Call(F&& f) : of(const_cast<void*>(static_cast<const void*>(std::addressof(f)))), ask([](void* of, A... a) -> R {
    using D = std::remove_reference_t<F>;
    return few::call<R>(*static_cast<D*>(of), std::tuple<A&&...>(std::forward<A>(a)...), std::make_index_sequence<static_cast<std::size_t>(few::count<R, D, std::tuple<A...>, sizeof...(A)>())>{});
  }) {}
  explicit operator bool() const { return ask != nullptr; }
  R operator()(A... a) const { return ask(of, std::forward<A>(a)...); }
};

// ---- what is kept beside a thing --------------------------------------------------------------------------
/**
 * What was worked out from a thing and is kept with it, gone when it is gone (a `WeakMap` by that thing). Each has a type of its own, by which it
 * is found. A copy of the thing begins with nothing. A thing with a side belongs to one thread at a time.
 */
class Side {
  mutable std::vector<std::pair<const void*, std::shared_ptr<void>>> kept;
  template <class T> static const void* tag() { static const char here = 0; return &here; }
 public:
  Side() = default;
  Side(const Side&) {}
  Side(Side&&) noexcept {}
  Side& operator=(const Side&) { kept.clear(); return *this; }
  Side& operator=(Side&&) noexcept { kept.clear(); return *this; }
  template <class T> T* find() const { for (auto& k : kept) if (k.first == tag<T>()) return static_cast<T*>(k.second.get()); return nullptr; }
  template <class T> T& put(T t) const {
    auto p = std::make_shared<T>(std::move(t));
    for (auto& k : kept) if (k.first == tag<T>()) return k.second = p, *p;
    kept.emplace_back(tag<T>(), p);
    return *p;
  }
  template <class T> void drop() const { std::erase_if(kept, [](const auto& k) { return k.first == tag<T>(); }); }
  /** What there is of the kind `T`, made now if there is none. */
  template <class T, class F> T& keep(F&& make) const { if (T* t = find<T>()) return *t; return put<T>(make()); }
};
/**
 * A list that is finished: several things share it and none changes it, as a land and the same land with other works have one raster of heights.
 * Any thread may read it. What is kept beside it belongs to one thread, so another takes the list `apart`.
 */
template <class T> class Shared {
  std::shared_ptr<const std::vector<T>> p;
  std::shared_ptr<const Side> beside;
  static const std::vector<T>& none() { static const std::vector<T> l; return l; }
 public:
  Shared() = default;
  Shared(std::vector<T> l) : p(std::make_shared<const std::vector<T>>(std::move(l))), beside(std::make_shared<const Side>()) {}
  const std::vector<T>& list() const { return p ? *p : none(); }
  operator const std::vector<T>&() const { return list(); }
  decltype(auto) operator[](std::size_t i) const { return (*p)[i]; }
  std::size_t size() const { return p ? p->size() : 0; }
  bool empty() const { return size() == 0; }
  const T* data() const { return p ? p->data() : nullptr; }
  auto begin() const { return list().begin(); }
  auto end() const { return list().end(); }
  const T& back() const { return p->back(); }
  const T& front() const { return p->front(); }
  /** What is kept beside it. Only of one that was made. */
  const Side& side() const { return *beside; }
  /** Whether it is the same list, not only one like it. */
  bool same(const Shared& o) const { return p == o.p; }
  /** The same list, without keeping it: for what is kept beside the list and holds it too, or neither would ever go. */
  Shared unowned() const { Shared s; s.p = {std::shared_ptr<const void>(), p.get()}, s.beside = {std::shared_ptr<const void>(), beside.get()}; return s; }
  /** The same list with nothing beside it yet: for another thread. */
  Shared apart() const { Shared s; s.p = p; if (p) s.beside = std::make_shared<const Side>(); return s; }
};
/** What is worked out once for the whole program, by a key, and never changed: any thread may ask. What it gives stays where it is. */
template <class K, class V> class Once {
  std::mutex shut;
  std::map<K, std::unique_ptr<const V>> kept;
 public:
  template <class F> const V& of(const K& k, F&& make) {
    {
      const std::lock_guard in(shut);
      if (const auto it = kept.find(k); it != kept.end()) return *it->second;
    }
    // (made with the door open: the making may ask for another; where two threads made the same, the first stays)
    auto v = std::make_unique<const V>(make());
    const std::lock_guard in(shut);
    return *kept.try_emplace(k, std::move(v)).first->second;
  }
};

// ---- words ----------------------------------------------------------------------------------------------
/** What the library refuses says why: `throw new Error(...)`. */
struct Refused : std::runtime_error { using std::runtime_error::runtime_error; };

inline bool startsWith(std::string_view s, std::string_view with) { return s.substr(0, with.size()) == with; }
inline bool endsWith(std::string_view s, std::string_view with) { return s.size() >= with.size() && s.substr(s.size() - with.size()) == with; }
template <class C> Str join(const C& all, std::string_view by = ",") { Str s; bool first = true; for (const auto& a : all) { if (!first) s += by; s += a; first = false; } return s; }
inline List<Str> split(std::string_view s, std::string_view by) { List<Str> out; for (;;) { const auto at = s.find(by); out.emplace_back(s.substr(0, at)); if (at == s.npos) return out; s.remove_prefix(at + by.size()); } }
/** A number as JavaScript writes it (`String(x)`, `${x}`). */
Str text(double x);
/** `n.toString(16).padStart(wide, '0')`. */
Str hex(uint32_t n, int wide = 0);
/** `parseInt(s, 16)` of hexadecimal digits. */
int parseHex(std::string_view s);
/** The units of 16 bits that JavaScript counts a word's letters in (`charCodeAt`). */
template <class F> void units(std::string_view s, F&& f) {
  for (std::size_t i = 0; i < s.size();) {
    const auto c = static_cast<unsigned char>(s[i]);
    const int more = c < 0x80 ? 0 : c < 0xe0 ? 1 : c < 0xf0 ? 2 : 3;
    uint32_t u = more == 0 ? c : more == 1 ? c & 31u : more == 2 ? c & 15u : c & 7u;
    for (int k = 1; k <= more && i + k < s.size(); k++) u = u << 6 | (static_cast<unsigned char>(s[i + k]) & 63u);
    i += static_cast<std::size_t>(more) + 1;
    if (u >= 0x10000) u -= 0x10000, f(0xd800u + (u >> 10)), f(0xdc00u + (u & 1023u));
    else f(u);
  }
}

}  // namespace env
