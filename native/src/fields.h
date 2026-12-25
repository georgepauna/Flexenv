// What a struct has, by name: `FIELDS(Lake, id, level, …)` below it in its own namespace. From that one list come its JSON, there and
// back, and its fingerprint. A trailing `_` (`long_`, `int_`) is only there because C++ has the word for itself, and is not told.
#pragma once
#include "base.h"

namespace env {

constexpr std::string_view fieldName(std::string_view s) { return s.ends_with('_') ? s.substr(0, s.size() - 1) : s; }
/** Said in place of a name for something whose own fields count as the struct's (`{ ...solid, role }`). */
struct Flat {};
inline constexpr Flat FLAT{};

namespace few { struct Nobody { template <class N, class T> void operator()(N, T&) {} }; }
template <class T> concept HasFields = requires(const T& t) { eachField(few::Nobody{}, t); };

}  // namespace env

#define ENV_NONE ()
#define ENV_1(...) __VA_ARGS__
#define ENV_4(...) ENV_1(ENV_1(ENV_1(ENV_1(__VA_ARGS__))))
#define ENV_16(...) ENV_4(ENV_4(ENV_4(ENV_4(__VA_ARGS__))))
#define ENV_64(...) ENV_16(ENV_16(ENV_16(ENV_16(__VA_ARGS__))))
#define ENV_EACH(...) __VA_OPT__(ENV_64(ENV_STEP(__VA_ARGS__)))
#define ENV_STEP(f, ...) v(::env::fieldName(#f), x.f); __VA_OPT__(ENV_AGAIN ENV_NONE (__VA_ARGS__))
#define ENV_AGAIN() ENV_STEP
/** `eachField(v, x)` calls `v("name", x.name)` for each, of one that may be written to and of one that may not. */
#define FIELDS(T, ...) \
  template <class V> void eachField(V&& v, const T& x) { ENV_EACH(__VA_ARGS__) } \
  template <class V> void eachField(V&& v, T& x) { ENV_EACH(__VA_ARGS__) }
/** The same with something flat in it first: `FIELDS_WITH(Collider, solid, role, of)`. */
#define FIELDS_WITH(T, INNER, ...) \
  template <class V> void eachField(V&& v, const T& x) { v(::env::FLAT, x.INNER); ENV_EACH(__VA_ARGS__) } \
  template <class V> void eachField(V&& v, T& x) { v(::env::FLAT, x.INNER); ENV_EACH(__VA_ARGS__) }
