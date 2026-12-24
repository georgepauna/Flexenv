// Small things the made C++ says often.
#pragma once
#include "rt.h"

#define UD (js::rawNum(js::U))

JS_BEGIN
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
/** Where the numbers of a typed array lie and how many there are, read once. What is inside goes straight to memory; all else, and an array of another sort or none, goes the long way. */
template <class E> struct Look {
  E* d = nullptr;
  uint64_t n = 0;
  V v;
  JS_INLINE explicit Look(V a) : v(a) { if (is(a, TYPED)) { const Typed* t = (const Typed*)cell(a); if (t->flags == TypedOf<E>::k) d = (E*)t->d, n = t->aux; } }
};
/**
 * Keeps a value on the stack, or where scanStack looks as well, until the end of the block. It stands beside every Look: with
 * the address of the numbers at hand a compiler may forget the array itself, and collect() would then free what is still read.
 */
struct Held {
#if defined(__GNUC__) || defined(__clang__)
  uint64_t b;
  JS_INLINE explicit Held(V v) : b(v.b) {}
  JS_INLINE ~Held() { __asm__ volatile("" : : "rm"(b)); }
#else
  // (read at the end as well: without that its place on the stack could be given to something else before)
  volatile uint64_t b;
  JS_INLINE explicit Held(V v) : b(v.b) {}
  JS_INLINE ~Held() { (void)b; }
#endif
};
template <class E> JS_COLD double tgetFar(V a, double i) { return tget<E>(a, i); }
template <class E> JS_COLD double tsetFar(V a, double i, double v) { return tset<E>(a, i, v); }
template <class E> JS_INLINE double tgeti(const Look<E>& l, int64_t i) { return (uint64_t)i < l.n ? (double)l.d[i] : tgetFar<E>(l.v, (double)i); }
template <class E> JS_INLINE double tget(const Look<E>& l, double i) { const int64_t k = (int64_t)i; return (uint64_t)k < l.n && (double)k == i ? (double)l.d[k] : tgetFar<E>(l.v, i); }
template <class E> JS_INLINE double tseti(const Look<E>& l, int64_t i, double v) { if ((uint64_t)i < l.n) l.d[i] = fromNum<E>(v); else tsetFar<E>(l.v, (double)i, v); return v; }
template <class E> JS_INLINE double tset(const Look<E>& l, double i, double v) { const int64_t k = (int64_t)i; if ((uint64_t)k < l.n && (double)k == i) l.d[k] = fromNum<E>(v); else tsetFar<E>(l.v, i, v); return v; }
template <class E> JS_INLINE int64_t lengthi(const Look<E>& l) { return l.n ? (int64_t)l.n : lengthi(l.v); }
JS_END
