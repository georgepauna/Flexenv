// Small things the made C++ says often.
#pragma once
#include "rt.h"

#define UD (js::rawNum(js::U))

namespace js {
[[noreturn]] void throwV(V v);
JS_INLINE V at(V list, uint32_t i) { return ((Arr*)cell(list))->d[i]; }
JS_INLINE uint32_t count(V list) { return ((Arr*)cell(list))->len; }
JS_INLINE V setKeyV(V o, V k, V v) { setKey(o, k, v); return v; }
JS_INLINE bool isTyped(V v, TypedKind k) { return is(v, TYPED) && cell(v)->flags == k; }
JS_INLINE bool isFiniteV(V v) { return isNum(v) && std::isfinite(rawNum(v)); }
JS_INLINE bool isIntV(V v) { return isFiniteV(v) && std::floor(rawNum(v)) == rawNum(v); }
JS_INLINE bool isNaNV(V v) { return isNum(v) && std::isnan(rawNum(v)); }
/** `Object.is`: no number is itself, and a minus nought is no nought. */
inline bool isSame(V a, V b) { return isNum(a) && isNum(b) ? (rawNum(a) != rawNum(a) ? rawNum(b) != rawNum(b) : rawNum(a) == rawNum(b) && std::signbit(rawNum(a)) == std::signbit(rawNum(b))) : same(a, b); }
// (the address of one of C++'s own is not to be taken: there are several by one name)
inline double plain_floor(double x) { return js::floor(x); }
inline double plain_ceil(double x) { return js::ceil(x); }
inline double plain_trunc(double x) { return js::trunc(x); }
inline double plain_sqrt(double x) { return std::sqrt(x); }
inline double plain_fabs(double x) { return std::fabs(x); }
}  // namespace js
