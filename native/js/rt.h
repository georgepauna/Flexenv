// What the C++ made from the TypeScript stands on: JavaScript's values, objects, arrays, maps and strings, and the memory
// they live in. It is no interpreter: every function is compiled C++, and this is what it works on.
//
// A value is eight bytes: a double as it is, or, among the bit patterns that are no number, a tag and a pointer. Objects have
// a shape (which name is in which slot), and every place that reads a property remembers the shape it saw last. Memory is
// marked and swept; the stack is looked through for whatever may be a pointer, so compiled code keeps no lists of its own.
//
// Everything that changes is kept in one place, `rt()`. Built plainly there is one of it, and one thread at a time may be in
// the library. Built with FLEX_THREADS every thread has its own: its own heap, strings and tables, nothing shared and nothing
// locked, so as many buildings are made at once as there are threads. What passes between threads is plain data.
#pragma once
#include <cmath>
#include <cstdint>
#include <cstring>
#include <initializer_list>
#include <string>
#include <vector>

#include "jsmath.h"

#if defined(_MSC_VER)
#define JS_INLINE __forceinline
#define JS_COLD __declspec(noinline)
#else
#define JS_INLINE inline __attribute__((always_inline))
#define JS_COLD __attribute__((noinline))
#endif

JS_BEGIN

/**
 * A value is a double, or one of the numbers that are none and that no arithmetic gives. `undefined` is one of those that
 * processors make a quiet one of whenever they reckon with it: it goes through a `double` as it is, and `undefined + 1` is NaN.
 */
struct V { uint64_t b; };
constexpr uint64_t TAG_UNDEF = 0xFFF1ull << 48, TAG_NULL = 0xFFFAull << 48, TAG_BOOL = 0xFFFBull << 48, TAG_PTR = 0xFFFCull << 48, PTR_MASK = 0x0000FFFFFFFFFFFFull;
constexpr V U{TAG_UNDEF}, N{TAG_NULL}, T{TAG_BOOL | 1}, F{TAG_BOOL};

enum Kind : uint8_t { FREE = 0, OBJ, FN, ARR, STR, TYPED, BUFFER, MAP, REGEX, BOX };
struct Shape;
struct Cell {
  uint8_t kind, mark;
  uint16_t flags;
  uint32_t aux;
  Shape* shape;
};
struct Str : Cell {  // aux: the length; flags: 1 of two bytes a letter, 2 the one string of its letters
  uint32_t hash;
  uint32_t index;  // (what number it is written as, plus one, where it is a place in an array)
  JS_INLINE bool wide() const { return flags & 1; }
  const uint8_t* c8() const { return (const uint8_t*)(this + 1); }
  const uint16_t* c16() const { return (const uint16_t*)(this + 1); }
  uint16_t at(uint32_t i) const { return wide() ? c16()[i] : c8()[i]; }
};
struct Obj : Cell {  // aux: how many slots there is room for
  V* slots;
};
struct Fn;
using Code = V (*)(Fn* self, V me, const V* args, int n);
struct Fn : Obj {
  Code code;
  uint32_t held, arity;
  V* caps() { return (V*)(this + 1); }
};
struct Arr : Cell {  // aux: the room; flags: 1 the values are beside it, not in it
  V* d;
  uint32_t len, pad;
};
struct Box : Cell { V v; };
enum TypedKind : uint8_t { I8, U8, I16, U16, I32, U32, F32, F64 };
struct Buffer : Cell { uint8_t* d; uint64_t bytes; };
struct Typed : Cell {  // flags: its TypedKind; aux: the length
  uint8_t* d;
  Buffer* of;
};
struct Entry { V k, v; };
struct Map : Cell {  // flags: 1 a set, 2 weak; entries in the order they came, a hole where one was taken out
  Entry* e;
  uint32_t* table;
  uint32_t used, live, room, mask;
};
struct Regex;

struct Shape {
  Shape* parent;
  Str* key;
  uint32_t n;
  Obj* proto;
  bool own;  // (one object's alone, which changes under it: not to be remembered)
  std::vector<Str*> keys;
  std::vector<uint32_t> table;
  std::vector<Shape*> kids;
  int find(Str* k);
};
extern Shape nothing;
/** What a place that reads or sets a property saw last: the shape, and the slot; and, where the name was new, the shape it became. */
struct IC {
  Shape* s = &nothing;
  uint32_t i = 0;
  Shape* to = nullptr;
  V v{TAG_UNDEF};
};
struct Thrown { V v; };

// ---- values
JS_INLINE V num(double d) { V v; std::memcpy(&v.b, &d, 8); return v; }
JS_INLINE V boolean(bool b) { return b ? T : F; }
JS_INLINE V ptr(const void* p) { return V{TAG_PTR | (uint64_t)(uintptr_t)p}; }
JS_INLINE bool isNum(V v) { return v.b < TAG_NULL && v.b != TAG_UNDEF; }
JS_INLINE bool isPtr(V v) { return v.b >= TAG_PTR; }
JS_INLINE bool isU(V v) { return v.b == TAG_UNDEF; }
JS_INLINE bool isNull(V v) { return v.b == TAG_NULL; }
JS_INLINE bool nullish(V v) { return v.b == TAG_UNDEF || v.b == TAG_NULL; }
JS_INLINE bool isBool(V v) { return (v.b & ~1ull) == TAG_BOOL; }
JS_INLINE Cell* cell(V v) { return (Cell*)(uintptr_t)(v.b & PTR_MASK); }
JS_INLINE bool is(V v, Kind k) { return isPtr(v) && cell(v)->kind == k; }
JS_INLINE bool isStr(V v) { return is(v, STR); }
JS_INLINE bool isFn(V v) { return is(v, FN); }
JS_INLINE bool isArr(V v) { return is(v, ARR); }
JS_INLINE double rawNum(V v) { double d; std::memcpy(&d, &v.b, 8); return d; }
JS_COLD double toNumSlow(V v);
JS_INLINE double toNum(V v) { return isNum(v) ? rawNum(v) : toNumSlow(v); }
JS_COLD double numOdd(V v);
/** What the types say is a number. What is not there stays so, as a number that is none; and a truth that was said to be a number counts as one. */
JS_INLINE double numOf(V v) { return v.b < TAG_NULL ? rawNum(v) : numOdd(v); }
JS_COLD bool truthySlow(V v);
JS_INLINE bool truthy(V v) { return isPtr(v) && cell(v)->kind != STR ? true : truthySlow(v); }
JS_INLINE bool truthy(double d) { return d == d && d != 0; }
JS_INLINE bool truthy(bool b) { return b; }
int32_t toInt32Slow(double d);
/** The low 32 bits of the whole part. All that goes into 64 bits is cut off there; a processor answers what does not with the least or the greatest there is, or, for what is no number, with nought. */
JS_INLINE int32_t toInt32(double d) { const int64_t i = (int64_t)d; return i != INT64_MIN && i != INT64_MAX ? (int32_t)(uint32_t)(uint64_t)i : toInt32Slow(d); }
bool sameSlow(V a, V b);
/** `a < b` of what may be text or numbers: -1, 0, 1, or 2 where they cannot be compared. */
int order(V a, V b);
JS_INLINE V orElse(V a, V b) { return isU(a) || isNull(a) ? b : a; }
JS_INLINE double postAdd(double& x, double by) { const double had = x; x += by; return had; }
template <class I> JS_INLINE I postAddi(I& x, int by) { const I had = x; x += by; return had; }
/** `===` */
JS_INLINE bool same(V a, V b) {
  if (isNum(a) && isNum(b)) return rawNum(a) == rawNum(b);
  return a.b == b.b || (isPtr(a) && isPtr(b) && cell(a)->kind == STR && cell(b)->kind == STR && sameSlow(a, b));
}
[[noreturn]] JS_COLD void fail(const char* why);

// ---- strings
Str* intern(const char* utf8, size_t n);
inline Str* intern(const char* s) { return intern(s, std::strlen(s)); }
inline V lit(const char* s) { return ptr(intern(s)); }
template <size_t N> V litn(const char (&s)[N]) { return ptr(intern(s, N - 1)); }
V str(const std::string& utf8);
std::string utf8(V s);
Str* toStr(V v);
Str* toKey(V v);
V numStr(double d);
V cat(std::initializer_list<V> parts);
V add(V a, V b);
V typeOf(V v);
V strSlice(V s, double from, V to);
V strSplit(V s, V by);
V strReplace(V s, V what, V with);
bool strStarts(V s, V t, V from = U);
bool strEnds(V s, V t);
double strIndexOf(V s, V t, V from = U);
double strLastIndexOf(V s, V t, V from = U);
V strOfCodes(std::initializer_list<double> codes);
V strTrim(V s);
V strPad(V s, double n, V with);
double strCode(V s, double i);
V strAt(V s, double i);
V strLower(V s);
int strCompare(Str* a, Str* b);
V toFixed(double d, double digits);
V numToString(double d, V radix);
double parseFloat_(V v);
double parseInt_(V v, V radix);
V regex(const char* source, const char* flags);
bool regexTest(V re, V s);
V regexExec(V re, V s);

// ---- memory
struct Heap {
  // (so much is made before what is still wanted is looked for; it grows with what is kept. More of it is not faster: it only leaves the processor's own memory)
  size_t since = 0, limit = 16u << 20, live = 0, floor = 16u << 20;
  uint64_t runs = 0;
  double spent = 0;
};
void* allocSlow(size_t bytes, int size);
struct FreeCell { uint64_t head; FreeCell* next; };
extern const uint8_t sizeClass[];
constexpr size_t SMALL = 1024;
constexpr int CLASSES = 17;
struct Inside;
/** All there is that changes. */
struct Rt {
  FreeCell* freeCells[CLASSES] = {};
  /** Below this the stack is nearly spent. A call that goes round in circles is then an error that can be caught, as it is in JavaScript, and not the end of the game. */
  uintptr_t stackFloor = 0;
  /** The shape with no names, and what every Error has. */
  Shape* plain = nullptr;
  V errorProto{TAG_UNDEF};
  void* stackBase = nullptr;
  Heap heap;
  Inside* in = nullptr;
};
#if defined(FLEX_THREADS)
extern constinit thread_local Rt* rtNow;
JS_INLINE Rt& rt() { return *rtNow; }
#else
extern Rt rtOne;
JS_INLINE Rt& rt() { return rtOne; }
#endif
JS_INLINE Cell* alloc(size_t bytes, Kind kind) {
  Cell* c;
  if (bytes <= SMALL) {
    const int s = sizeClass[(bytes + 15) >> 4];
    FreeCell** at = &rt().freeCells[s], *f = *at;
    if (f) *at = f->next, c = (Cell*)f;
    else c = (Cell*)allocSlow(bytes, s);
  } else c = (Cell*)allocSlow(bytes, -1);
  c->kind = kind, c->mark = 0, c->flags = 0, c->aux = 0, c->shape = nullptr;
  return c;
}
/** A place outside the heap that holds a value for good. */
void root(V* v);
void collect();
/** Where the stack of the thread that works begins. Made by whatever enters the library, on every thread that does. */
struct Enter { Enter(); ~Enter(); void* had; };
/** Gives back all the memory of the library on this thread, with everything that was made in it. Not from inside an Enter. A thread that ends does it by itself. */
void leave();
/** What is to be done when that happens. */
void atLeave(void* what, void (*then)(void*));

// ---- objects
Shape* shapeWith(Shape* s, Str* k);
Shape* shapeOf(Obj* proto, std::initializer_list<Str*> keys);
Shape* rootShape(Obj* proto);
JS_INLINE Obj* objOf(Shape* s, uint32_t room) {
  Obj* o = (Obj*)alloc(sizeof(Obj) + room * sizeof(V), OBJ);
  o->shape = s, o->aux = room, o->slots = (V*)(o + 1);
  return o;
}
/** An object with the names of a shape, and what is in them. */
JS_INLINE V object(Shape* s, std::initializer_list<V> vs) {
  const uint32_t n = (uint32_t)vs.size();
  Obj* o = objOf(s, n < 2 ? 2 : n);
  std::memcpy((void*)o->slots, vs.begin(), n * sizeof(V));
  return ptr(o);
}
JS_COLD V getSlow(V o, Str* k, IC& ic);
JS_COLD void setSlow(V o, Str* k, V v, IC& ic);
JS_INLINE V get(V o, Str* k, IC& ic) {
  if (isPtr(o) && cell(o)->shape == ic.s) return ic.i < 0xFFFFFFFEu ? ((Obj*)cell(o))->slots[ic.i] : ic.v;
  return getSlow(o, k, ic);
}
/** The same, of what may not be there. */
JS_INLINE V getq(V o, Str* k, IC& ic) { return nullish(o) ? U : get(o, k, ic); }
JS_INLINE void put(V o, Str* k, V v, IC& ic) {
  if (isPtr(o) && cell(o)->shape == ic.s) {
    Obj* p = (Obj*)cell(o);
    if (!ic.to) { p->slots[ic.i] = v; return; }
    if (ic.i < p->aux) { p->slots[ic.i] = v, p->shape = ic.to; return; }
  }
  setSlow(o, k, v, ic);
}
JS_INLINE V setv(V o, Str* k, V v, IC& ic) { put(o, k, v, ic); return v; }
JS_INLINE double setd(V o, Str* k, double v, IC& ic) { put(o, k, num(v), ic); return v; }
JS_INLINE bool setb(V o, Str* k, bool v, IC& ic) { put(o, k, boolean(v), ic); return v; }
V getKey(V o, V k);
void setKey(V o, V k, V v);
V getName(V o, Str* k);
void define(V o, Str* k, V v);
bool hasKey(V o, V k);
bool hasOwn(V o, V k);
void removeKey(V o, V k);
void spreadInto(V o, V from);
V keysOf(V o);
V valuesOf(V o);
V entriesOf(V o);
V fromEntries(V list);
bool instanceOf(V v, V proto);
/** A copy of an object without some of its names. */
V without(V o, std::initializer_list<Str*> names);
V newObject();
/** `Object.create(proto, { name: { value } })`: an object that has what another has, and some things of its own over it. */
V create(V proto, V described);
V newError(V proto, V message);
/** What every RangeError, TypeError and the like has. */
V errorNamed(const char* name);

// ---- functions
V fnv(Code code, uint32_t arity, std::initializer_list<V> caps);
[[noreturn]] JS_COLD void notCallable(V f);
[[noreturn]] JS_COLD void tooDeep();
JS_INLINE void mindStack() { volatile char here; if ((uintptr_t)&here < rt().stackFloor) tooDeep(); }
JS_INLINE V callv(V f, V me, const V* a, int n) { mindStack();
  if (!isFn(f)) notCallable(f);
  Fn* g = (Fn*)cell(f);
  return g->code(g, me, a, n);
}
JS_INLINE V call(V f, V me, std::initializer_list<V> a) { return callv(f, me, a.begin(), (int)a.size()); }
V callArr(V f, V me, V list);
JS_INLINE V callProp(V o, Str* k, IC& ic, std::initializer_list<V> a) { return callv(get(o, k, ic), o, a.begin(), (int)a.size()); }
/** `o.k(…)` where nothing is known of o: what it has of its own, or what every array, text or map can do. */
V callDyn(V o, Str* k, std::initializer_list<V> a);
JS_INLINE V arg(const V* a, int n, int i) { return i < n ? a[i] : U; }
V restOf(const V* a, int n, int from);
JS_INLINE V box(V v) { Box* b = (Box*)alloc(sizeof(Box), BOX); b->v = v; return ptr(b); }
JS_INLINE V& unbox(V b) { return ((Box*)cell(b))->v; }

// ---- arrays
Arr* newArr(uint32_t room);
void growArr(Arr* a, uint32_t least);
JS_INLINE V array(std::initializer_list<V> vs) {
  const uint32_t n = (uint32_t)vs.size();
  Arr* a = newArr(n);
  std::memcpy((void*)a->d, vs.begin(), n * sizeof(V));
  a->len = n;
  return ptr(a);
}
[[noreturn]] JS_COLD void notArr(V a);
JS_INLINE Arr* arr(V a) { if (!isArr(a)) notArr(a); return (Arr*)cell(a); }
JS_COLD V idxSlow(V a, double i);
JS_INLINE V idx(V a, double i) {
  if (isArr(a)) {
    const Arr* r = (const Arr*)cell(a);
    const uint32_t k = (uint32_t)(int64_t)i;
    if ((double)k == i && k < r->len) return r->d[k];
    if ((double)k == i) return U;
  }
  return idxSlow(a, i);
}
/** The same with a whole number. */
JS_INLINE V idxi(V a, int64_t i) {
  if (isArr(a)) { const Arr* r = (const Arr*)cell(a); return (uint64_t)i < r->len ? r->d[i] : U; }
  return idxSlow(a, (double)i);
}
JS_INLINE V idxq(V a, double i) { return nullish(a) ? U : idx(a, i); }
JS_COLD void setIdxSlow(V a, double i, V v);
JS_INLINE V setIdx(V a, double i, V v) {
  if (isArr(a)) {
    Arr* r = (Arr*)cell(a);
    const uint32_t k = (uint32_t)(int64_t)i;
    if ((double)k == i && k < r->len) return r->d[k] = v;
  }
  setIdxSlow(a, i, v);
  return v;
}
JS_INLINE V setIdxi(V a, int64_t i, V v) {
  if (isArr(a) && (uint64_t)i < ((Arr*)cell(a))->len) return ((Arr*)cell(a))->d[i] = v;
  setIdxSlow(a, (double)i, v);
  return v;
}
JS_INLINE void pushOne(Arr* a, V v) { if (a->len == a->aux) growArr(a, a->len + 1); a->d[a->len++] = v; }
JS_INLINE double push(V a, std::initializer_list<V> vs) {
  Arr* r = arr(a);
  const uint32_t n = (uint32_t)vs.size();
  if (r->len + n > r->aux) growArr(r, r->len + n);
  for (const V& v : vs) r->d[r->len++] = v;
  return r->len;
}
double pushAll(V a, V more);
double lengthSlow(V a);
JS_INLINE double length(V a) { return isArr(a) ? ((Arr*)cell(a))->len : lengthSlow(a); }
JS_INLINE int64_t lengthi(V a) { return isArr(a) ? (int64_t)((Arr*)cell(a))->len : (int64_t)lengthSlow(a); }
void setLength(V a, double n);
V arrPop(V a);
V arrShift(V a);
double arrUnshift(V a, V more);
V arrSlice(V a, V from, V to);
V arrSplice(V a, V from, V count, V put);
V arrConcat(V a, V rest);
V arrReverse(V a);
V arrJoin(V a, V by);
double arrIndexOf(V a, V v, V from = U);
double arrLastIndexOf(V a, V v, V from = U);
bool arrIncludes(V a, V v);
V arrFill(V a, V v, V from, V to);
V arrFlat(V a, double depth);
V arrEntries(V a);
V arrKeys(V a);
V arrOfLength(double n);
/** Whatever can be gone through, as an array of its own. */
V listOf(V it);
/** The same, or the array itself where it is one: to be read only. */
JS_INLINE V asList(V it) { return isArr(it) ? it : listOf(it); }

template <class Fx> V arrMap(V a, Fx f) {
  const V l = asList(a);
  const uint32_t n = arr(l)->len;
  Arr* out = newArr(n);
  const V keep = ptr(out);
  for (uint32_t i = 0; i < n && i < arr(l)->len; i++) { const V v = f(arr(l)->d[i], (int64_t)i, l); arr(keep)->d[i] = v; arr(keep)->len = i + 1; }
  return keep;
}
template <class Fx> V arrFlatMap(V a, Fx f) {
  const V out = ptr(newArr(8));
  for (uint32_t i = 0, n = arr(a)->len; i < n && i < arr(a)->len; i++) { const V v = f(arr(a)->d[i], (int64_t)i, a); if (isArr(v)) pushAll(out, v); else pushOne(arr(out), v); }
  return out;
}
template <class Fx> V arrFilter(V a, Fx f) {
  const V out = ptr(newArr(4));
  for (uint32_t i = 0, n = arr(a)->len; i < n && i < arr(a)->len; i++) { const V v = arr(a)->d[i]; if (f(v, (int64_t)i, a)) pushOne(arr(out), v); }
  return out;
}
template <class Fx> bool arrSome(V a, Fx f) { for (uint32_t i = 0, n = arr(a)->len; i < n && i < arr(a)->len; i++) if (f(arr(a)->d[i], (int64_t)i, a)) return true; return false; }
template <class Fx> bool arrEvery(V a, Fx f) { for (uint32_t i = 0, n = arr(a)->len; i < n && i < arr(a)->len; i++) if (!f(arr(a)->d[i], (int64_t)i, a)) return false; return true; }
template <class Fx> V arrFind(V a, Fx f) { for (uint32_t i = 0; i < arr(a)->len; i++) { const V v = arr(a)->d[i]; if (f(v, (int64_t)i, a)) return v; } return U; }
template <class Fx> double arrFindIndex(V a, Fx f) { for (uint32_t i = 0; i < arr(a)->len; i++) if (f(arr(a)->d[i], (int64_t)i, a)) return i; return -1; }
template <class Fx> void arrEach(V a, Fx f) { for (uint32_t i = 0, n = arr(a)->len; i < n && i < arr(a)->len; i++) f(arr(a)->d[i], (int64_t)i, a); }
template <class Fx> V arrReduce(V a, Fx f, V from) { V t = from; for (uint32_t i = 0, n = arr(a)->len; i < n && i < arr(a)->len; i++) t = f(t, arr(a)->d[i], (int64_t)i, a); return t; }
template <class Fx> V arrReduce1(V a, Fx f) {
  if (!arr(a)->len) fail("Reduce of empty array with no initial value");
  V t = arr(a)->d[0];
  for (uint32_t i = 1, n = arr(a)->len; i < n && i < arr(a)->len; i++) t = f(t, arr(a)->d[i], (int64_t)i, a);
  return t;
}
/** `Array.from({ length: n }, f)` */
template <class Fx> V arrMake(double n, Fx f) {
  const uint32_t m = n > 0 ? (uint32_t)n : 0;
  const V out = ptr(newArr(m));
  for (uint32_t i = 0; i < m; i++) { const V v = f(U, (int64_t)i, U); arr(out)->d[i] = v; arr(out)->len = i + 1; }
  return out;
}
#include "timsort.h"
/** Sorts as JavaScript does: what is equal keeps its order, and what is undefined goes last. */
template <class Fx> V arrSort(V a, Fx cmp) {
  uint32_t n = 0;
  const uint32_t all = arr(a)->len;
  const V work = ptr(newArr(all)), spare = ptr(newArr(all > 63 ? all : 0));
  Arr *w = arr(work), *r = arr(a);
  for (uint32_t i = 0; i < all; i++) if (!isU(r->d[i])) w->d[n++] = r->d[i];
  w->len = n;
  if (arr(spare)->aux) { for (uint32_t i = 0; i < all; i++) arr(spare)->d[i] = U; arr(spare)->len = all; }
  TimSort<Fx> s{work, spare, cmp};
  s.sort((int)n);
  r = arr(a);
  for (uint32_t i = 0; i < n && i < r->len; i++) r->d[i] = arr(work)->d[i];
  for (uint32_t i = n; i < all && i < r->len; i++) r->d[i] = U;
  return a;
}
V arrSortText(V a);

// ---- maps and sets
V newMap(bool set, bool weak, V from);
V mapGet(V m, V k);
bool mapHas(V m, V k);
V mapSet(V m, V k, V v);
V setAdd(V m, V k);
bool mapDelete(V m, V k);
void mapClear(V m);
JS_INLINE Map* map(V m) { if (!is(m, MAP)) fail("not a map"); return (Map*)cell(m); }
JS_INLINE double mapSize(V m) { return map(m)->live; }
constexpr uint64_t HOLE = TAG_NULL | 7;
V mapKeys(V m);
V mapValues(V m);
V mapEntries(V m);
template <class Fx> void mapEach(V m, Fx f) { for (uint32_t i = 0; i < map(m)->used; i++) { const Entry e = map(m)->e[i]; if (e.k.b != HOLE) f((map(m)->flags & 1) ? e.k : e.v, e.k, m); } }

// ---- typed arrays
template <class E> struct TypedOf;
template <> struct TypedOf<int8_t> { static constexpr TypedKind k = I8; };
template <> struct TypedOf<uint8_t> { static constexpr TypedKind k = U8; };
template <> struct TypedOf<int16_t> { static constexpr TypedKind k = I16; };
template <> struct TypedOf<uint16_t> { static constexpr TypedKind k = U16; };
template <> struct TypedOf<int32_t> { static constexpr TypedKind k = I32; };
template <> struct TypedOf<uint32_t> { static constexpr TypedKind k = U32; };
template <> struct TypedOf<float> { static constexpr TypedKind k = F32; };
template <> struct TypedOf<double> { static constexpr TypedKind k = F64; };
template <class E> JS_INLINE E fromNum(double v) { return (E)toInt32(v); }
template <> JS_INLINE float fromNum<float>(double v) { return (float)v; }
template <> JS_INLINE double fromNum<double>(double v) { return v; }
V newTyped(TypedKind k, V from, V offset, V length);
V newBuffer(double bytes);
double typedGet(V a, double i);
V typedAt(V a, double i);
void typedSet(V a, double i, double v);
JS_INLINE Typed* typed(V a) { if (!is(a, TYPED)) fail("not a typed array"); return (Typed*)cell(a); }
/** A number of a typed array of a known sort; what is outside it is no number. */
template <class E> JS_INLINE double tget(V a, double i) {
  const Typed* t = typed(a);
  const uint32_t k = (uint32_t)(int64_t)i;
  if (t->flags != TypedOf<E>::k) return typedGet(a, i);
  return (double)k == i && k < t->aux ? (double)((const E*)t->d)[k] : rawNum(U);
}
template <class E> JS_INLINE double tset(V a, double i, double v) {
  Typed* t = typed(a);
  const uint32_t k = (uint32_t)(int64_t)i;
  if (t->flags != TypedOf<E>::k) typedSet(a, i, v);
  else if ((double)k == i && k < t->aux) ((E*)t->d)[k] = fromNum<E>(v);
  return v;
}
template <class E> JS_INLINE double tgeti(V a, int64_t i) {
  const Typed* t = typed(a);
  if (t->flags != TypedOf<E>::k) return typedGet(a, (double)i);
  return (uint64_t)i < t->aux ? (double)((const E*)t->d)[i] : rawNum(U);
}
template <class E> JS_INLINE double tseti(V a, int64_t i, double v) {
  Typed* t = typed(a);
  if (t->flags != TypedOf<E>::k) typedSet(a, (double)i, v);
  else if ((uint64_t)i < t->aux) ((E*)t->d)[i] = fromNum<E>(v);
  return v;
}
void typedPut(V a, V from, V at);
V typedSlice(V a, V from, V to);
V typedSub(V a, V from, V to);
V typedFill(V a, double v, V from, V to);
V typedMove(V a, double to, V from, V end);
/** By number, as JavaScript sorts numbers in an array of numbers: a minus nought first, and what is no number last. */
V typedSort(V a);
JS_INLINE uint32_t typedLen(V a) { return typed(a)->aux; }
JS_INLINE V typedLike(V a, uint32_t n) { return newTyped((TypedKind)typed(a)->flags, num(n), U, U); }
template <class E, class Fx> V typedMake(double n, Fx f) {
  const uint32_t m = n > 0 ? (uint32_t)n : 0;
  const V out = newTyped(TypedOf<E>::k, num(m), U, U);
  for (uint32_t i = 0; i < m; i++) tseti<E>(out, i, f(U, (int64_t)i, U));
  return out;
}
template <class E, class Fx> V typedFrom(V from, Fx f) {
  const V l = asList(from);
  const uint32_t n = arr(l)->len;
  const V out = newTyped(TypedOf<E>::k, num(n), U, U);
  for (uint32_t i = 0; i < n && i < arr(l)->len; i++) tseti<E>(out, i, f(arr(l)->d[i], (int64_t)i, U));
  return out;
}
template <class E, class Fx> V typedMap(V a, Fx f) { const uint32_t n = typedLen(a); const V out = typedLike(a, n); for (uint32_t i = 0; i < n; i++) tseti<E>(out, i, f(tgeti<E>(a, i), (int64_t)i, a)); return out; }
template <class E, class Fx> V typedFilter(V a, Fx f) {
  const V some = ptr(newArr(8));
  for (uint32_t i = 0, n = typedLen(a); i < n; i++) { const double v = tgeti<E>(a, i); if (f(v, (int64_t)i, a)) pushOne(arr(some), num(v)); }
  return newTyped((TypedKind)typed(a)->flags, some, U, U);
}
template <class E, class Fx> bool typedSome(V a, Fx f) { for (uint32_t i = 0, n = typedLen(a); i < n; i++) if (f(tgeti<E>(a, i), (int64_t)i, a)) return true; return false; }
template <class E, class Fx> bool typedEvery(V a, Fx f) { for (uint32_t i = 0, n = typedLen(a); i < n; i++) if (!f(tgeti<E>(a, i), (int64_t)i, a)) return false; return true; }
template <class E, class Fx> V typedFind(V a, Fx f) { for (uint32_t i = 0, n = typedLen(a); i < n; i++) { const double v = tgeti<E>(a, i); if (f(v, (int64_t)i, a)) return num(v); } return U; }
template <class E, class Fx> double typedFindIndex(V a, Fx f) { for (uint32_t i = 0, n = typedLen(a); i < n; i++) if (f(tgeti<E>(a, i), (int64_t)i, a)) return i; return -1; }
template <class E, class Fx> void typedEach(V a, Fx f) { for (uint32_t i = 0, n = typedLen(a); i < n; i++) f(tgeti<E>(a, i), (int64_t)i, a); }
template <class E, class Fx> V typedReduce(V a, Fx f, V from) { V t = from; for (uint32_t i = 0, n = typedLen(a); i < n; i++) t = f(t, tgeti<E>(a, i), (int64_t)i, a); return t; }
template <class E, class Fx> V typedReduce1(V a, Fx f) { const uint32_t n = typedLen(a); if (!n) fail("Reduce of empty array with no initial value"); V t = num(tgeti<E>(a, 0)); for (uint32_t i = 1; i < n; i++) t = f(t, tgeti<E>(a, i), (int64_t)i, a); return t; }
template <class E, class Fx> V typedSortBy(V a, Fx f) { const V l = listOf(a); arrSort(l, [&](V x, V y) { return f(rawNum(x), rawNum(y)); }); for (uint32_t i = 0; i < arr(l)->len; i++) typedSet(a, i, rawNum(arr(l)->d[i])); return a; }

// ---- what few ask for
/** `structuredClone`: what is there twice in it is there twice, and the same, in the copy. */
V cloneAll(V v);
/** What `for (const k in o)` goes through. */
V keysIn(V o);
/** `{ value, done }` of the first thing in a list, or of a map's oldest key or value. */
V firstOf(V list);
V mapFirst(V m, bool key);
/** The run of a `function*` that yields nothing: an object whose first `next()` does all of it. */
V genOf(V body);
V genRun(V run);
/** `Math.sin` and its like handed on as functions. */
template <double (*F)(double)> V mathFn(Fn*, V, const V* a, int n) { return num(F(n > 0 ? toNum(a[0]) : std::nan(""))); }
template <double (*F)(double, double)> V mathFn2(Fn*, V, const V* a, int n) { return num(F(n > 0 ? toNum(a[0]) : std::nan(""), n > 1 ? toNum(a[1]) : std::nan(""))); }
V minFn(Fn*, V, const V* a, int n);
V maxFn(Fn*, V, const V* a, int n);
/** Does something on the way out, however one leaves: a `finally`. */
template <class Fx> struct AtEnd { Fx f; ~AtEnd() { f(); } };
template <class Fx> AtEnd<Fx> atEnd(Fx f) { return {f}; }

// ---- Math that C++ does not have as JavaScript does
JS_INLINE double max2(double a, double b) { return a > b ? a : b > a ? b : a == b ? (std::signbit(a) ? b : a) : std::nan(""); }
JS_INLINE double min2(double a, double b) { return a < b ? a : b < a ? b : a == b ? (std::signbit(a) ? a : b) : std::nan(""); }
template <class... R> JS_INLINE double max2(double a, double b, R... r) { return max2(max2(a, b), r...); }
template <class... R> JS_INLINE double min2(double a, double b, R... r) { return min2(min2(a, b), r...); }
double maxOf(double from, V list);
double minOf(double from, V list);
// (one instruction where the processor surely has it, a few where it may not, and never a call)
#if defined(__SSE4_1__) || defined(__aarch64__) || defined(_M_ARM64)
JS_INLINE double floor(double x) { return std::floor(x); }
JS_INLINE double ceil(double x) { return std::ceil(x); }
JS_INLINE double trunc(double x) { return std::trunc(x); }
#else
constexpr double ALL_WHOLE = 4503599627370496.0;  // (from here on every double is a whole number)
JS_INLINE double floor(double x) { const double t = (double)(int64_t)x; return t == x ? x : std::fabs(x) < ALL_WHOLE ? (t > x ? t - 1 : t) : x != x ? std::nan("") : x; }
JS_INLINE double ceil(double x) { const double t = (double)(int64_t)x; return t == x ? x : std::fabs(x) < ALL_WHOLE ? std::copysign(t < x ? t + 1 : t, x) : x != x ? std::nan("") : x; }
JS_INLINE double trunc(double x) { const double t = (double)(int64_t)x; return t == x ? x : std::fabs(x) < ALL_WHOLE ? std::copysign(t, x) : x != x ? std::nan("") : x; }
#endif
JS_INLINE double round(double x) { const double f = js::floor(x), r = x - f >= 0.5 ? f + 1 : f; return r == 0 ? std::copysign(0.0, x) : r; }
JS_INLINE double sign(double x) { return x > 0 ? 1 : x < 0 ? -1 : x != x ? std::nan("") : x; }
JS_INLINE double mod(double a, double b) {
  const uint32_t x = (uint32_t)(int64_t)a, y = (uint32_t)(int64_t)b;
  return (double)x == a && (double)y == b && y && !(x == 0 && std::signbit(a)) ? (double)(x % y) : a != a || b != b ? std::nan("") : std::fmod(a, b);
}
/** A rest as a place in a list: -1, where nothing is, for a rest of nothing. */
JS_INLINE int64_t irem(int64_t a, int64_t b) { return b ? a % b : -1; }
JS_INLINE double imul(double a, double b) { return (double)(int32_t)((uint32_t)toInt32(a) * (uint32_t)toInt32(b)); }
JS_INLINE double clz32(double a) { uint32_t u = (uint32_t)toInt32(a); int n = 32; while (u) u >>= 1, n--; return n; }
double hypotOf(V list);

// ---- JSON
V jsonText(V v);
V jsonParse(const std::string& s);

JS_END
