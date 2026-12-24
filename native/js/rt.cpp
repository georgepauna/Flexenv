#include "gen_help.h"

#include <algorithm>
#include <charconv>
#include <chrono>
#include <csetjmp>
#include <cstdio>
#include <cstdlib>
#include <deque>
#include <unordered_map>

#if defined(_WIN32)
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#else
#include <pthread.h>
#include <sys/mman.h>
#endif

JS_BEGIN

// ---- memory ---------------------------------------------------------------------------------------------------------
constexpr int SIZES[] = {32, 48, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384, 512, 640, 768, 1024};
static_assert(sizeof(SIZES) / sizeof(SIZES[0]) == CLASSES);
constexpr size_t BLOCK = 65536, HEAD = 64;
// (which class so many sixteens of bytes go in)
const uint8_t sizeClass[65] = {0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 11, 11, 12, 12, 12, 12, 13, 13, 13, 13, 13, 13, 13, 13, 14, 14, 14, 14, 14, 14, 14, 14, 15, 15, 15, 15, 15, 15, 15, 15, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16};

struct Block { uint32_t size; int32_t cls; size_t bytes; };
/** The names the code here asks for itself. */
struct Names {
#define WORD(x) Str* x = intern(#x);
  WORD(length) WORD(size) WORD(buffer) WORD(byteLength) WORD(byteOffset) WORD(hasOwnProperty) WORD(message)
  WORD(push) WORD(pop) WORD(shift) WORD(slice) WORD(splice) WORD(reverse) WORD(includes) WORD(indexOf) WORD(join) WORD(concat) WORD(sort) WORD(map) WORD(filter) WORD(forEach) WORD(some) WORD(every)
  WORD(get) WORD(set) WORD(has) WORD(add) WORD(toFixed) WORD(toString) WORD(split) WORD(startsWith) WORD(endsWith) WORD(replace) WORD(trim) WORD(toLowerCase)
  WORD(number) WORD(string) WORD(boolean) WORD(undefined) WORD(function) WORD(object)
#undef WORD
  Str* remove = intern("delete");
};
/** What only this file asks for. */
struct Inside {
  std::vector<Block*> blocks, spare;
  std::unordered_map<uintptr_t, Block*> pages;
  uintptr_t lowest = ~(uintptr_t)0, highest = 0;
  std::vector<V*> roots;
  std::deque<V> kept;
  std::vector<Cell*> todo;
  std::vector<Map*> weak;
  V thrown = U;
  std::vector<Str*> interned = std::vector<Str*>(4096, nullptr);
  uint32_t internedN = 0;
  std::vector<Shape*> shapes;
  std::unordered_map<uint64_t, Shape*> kids, ofErrors;
  std::unordered_map<std::string, V> errors;
  std::vector<std::pair<void*, void (*)(void*)>> ends;
  Names* names = nullptr;
};
#if defined(FLEX_THREADS)
constinit thread_local Rt* rtNow = nullptr;
#else
Rt rtOne;
#endif
static JS_INLINE Names& names() { return *rt().in->names; }
static Shape* newShape() { Shape* s = new Shape(); rt().in->shapes.push_back(s); return s; }
namespace {

void* reserve(size_t bytes) {
#if defined(_WIN32)
  void* p = VirtualAlloc(nullptr, bytes, MEM_RESERVE | MEM_COMMIT, PAGE_READWRITE);
  if (!p) throw std::bad_alloc();
  return p;
#else
  // (more than is asked, and what is over given back, for a block begins at a whole number of blocks)
  uint8_t* p = (uint8_t*)mmap(nullptr, bytes + BLOCK, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
  if (p == MAP_FAILED) throw std::bad_alloc();
  uint8_t* at = (uint8_t*)(((uintptr_t)p + BLOCK - 1) & ~(uintptr_t)(BLOCK - 1));
  if (at > p) munmap(p, at - p);
  if (at + bytes < p + bytes + BLOCK) munmap(at + bytes, (p + bytes + BLOCK) - (at + bytes));
  return at;
#endif
}
void giveBack(void* p, size_t bytes) {
#if defined(_WIN32)
  (void)bytes;
  VirtualFree(p, 0, MEM_RELEASE);
#else
  munmap(p, bytes);
#endif
}
Block* blockOf(size_t bytes, uint32_t size, int cls) {
  Inside& in = *rt().in;
  Block* b;
  if (cls >= 0 && !in.spare.empty()) b = in.spare.back(), in.spare.pop_back();
  else b = (Block*)reserve(bytes);
  b->size = size, b->cls = cls, b->bytes = bytes;
  in.blocks.push_back(b);
  for (uintptr_t p = (uintptr_t)b; p < (uintptr_t)b + bytes; p += BLOCK) in.pages[p >> 16] = b;
  in.lowest = std::min(in.lowest, (uintptr_t)b), in.highest = std::max(in.highest, (uintptr_t)b + bytes);
  return b;
}
Cell* cellAt(const Inside& in, uintptr_t p) {
  if (p < in.lowest || p >= in.highest) return nullptr;
  const auto it = in.pages.find(p >> 16);
  if (it == in.pages.end()) return nullptr;
  Block* b = it->second;
  const uintptr_t first = (uintptr_t)b + HEAD;
  if (p < first) return nullptr;
  Cell* c = b->cls < 0 ? (Cell*)first : (Cell*)(first + (p - first) / b->size * b->size);
  if (b->cls >= 0 && (uintptr_t)c + b->size > (uintptr_t)b + BLOCK) return nullptr;
  return c->kind == FREE ? nullptr : c;
}
inline void markCell(Inside& in, Cell* c) { if (!c->mark) c->mark = 1, in.todo.push_back(c); }
inline void markV(Inside& in, V v) { if (isPtr(v)) markCell(in, cell(v)); }
void drain(Inside& in) {
  while (!in.todo.empty()) {
    Cell* c = in.todo.back();
    in.todo.pop_back();
    switch (c->kind) {
      case FN: {
        Fn* f = (Fn*)c;
        for (uint32_t i = 0; i < f->held; i++) markV(in, f->caps()[i]);
      }
        [[fallthrough]];
      case OBJ: {
        Obj* o = (Obj*)c;
        if (o->shape) {
          if (o->shape->proto) markCell(in, o->shape->proto);
          for (uint32_t i = 0; i < o->shape->n; i++) markV(in, o->slots[i]);
        }
        break;
      }
      case ARR: {
        Arr* a = (Arr*)c;
        for (uint32_t i = 0; i < a->len; i++) markV(in, a->d[i]);
        break;
      }
      case BOX: markV(in, ((Box*)c)->v); break;
      case TYPED: if (((Typed*)c)->of) markCell(in, ((Typed*)c)->of); break;
      case MAP: {
        Map* m = (Map*)c;
        if (m->flags & 2) { in.weak.push_back(m); break; }
        for (uint32_t i = 0; i < m->used; i++) if (m->e[i].k.b != HOLE) markV(in, m->e[i].k), markV(in, m->e[i].v);
        break;
      }
      default: break;
    }
  }
}
void letGo(Cell* c) {
  switch (c->kind) {
    case FN: case OBJ: {
      Obj* o = (Obj*)c;
      if (o->flags & 1) std::free(o->slots);
      if (o->shape && o->shape->own) delete o->shape;
      break;
    }
    case ARR: if (c->flags & 1) std::free(((Arr*)c)->d); break;
    case BUFFER: std::free(((Buffer*)c)->d); break;
    case MAP: std::free(((Map*)c)->e), std::free(((Map*)c)->table); break;
    default: break;
  }
}
JS_COLD void scanStack(Inside& in) {
  std::jmp_buf regs;
#if defined(__GNUC__) || defined(__clang__)
  // (setjmp of some systems hides what it keeps; this has every register that a caller may hold something in put on the stack)
  __builtin_unwind_init();
#endif
  setjmp(regs);
  volatile uintptr_t here = 0;
  const uintptr_t from = std::min((uintptr_t)&regs, (uintptr_t)&here) & ~(uintptr_t)7, to = (uintptr_t)rt().stackBase;
  for (uintptr_t p = from; p < to; p += 8) {
    const uint64_t w = *(const uint64_t*)p;
    if (Cell* c = cellAt(in, (uintptr_t)(w >= TAG_PTR ? w & PTR_MASK : w))) markCell(in, c);
  }
}
}  // namespace

static uintptr_t stackEnd() {
#ifdef _WIN32
  ULONG_PTR lo = 0, hi = 0;
  GetCurrentThreadStackLimits(&lo, &hi);
  return (uintptr_t)lo;
#else
  pthread_attr_t a;
  void* lo = nullptr;
  size_t n = 0;
  if (pthread_getattr_np(pthread_self(), &a) == 0) pthread_attr_getstack(&a, &lo, &n), pthread_attr_destroy(&a);
  return (uintptr_t)lo;
#endif
}
void tooDeep() {
  const uintptr_t floor = rt().stackFloor;
  rt().stackFloor = 0;  // (saying so takes some of what is left)
  const V why = newError(rt().errorProto, str("Maximum call stack size exceeded"));
  rt().stackFloor = floor;
  throwV(why);
}
void root(V* v) { rt().in->roots.push_back(v); }
void atLeave(void* what, void (*then)(void*)) { rt().in->ends.push_back({what, then}); }
#if defined(FLEX_THREADS)
namespace { struct Last { bool on = false; ~Last() { if (on) leave(); } }; thread_local Last last; }
#endif
static void begin() {
#if defined(FLEX_THREADS)
  rtNow = new Rt();
  last.on = true;
#endif
  rt().in = new Inside();
  rt().plain = newShape();
  rt().in->names = new Names();
  root(&rt().errorProto);
  rt().errorProto = newObject();
  define(rt().errorProto, intern("name"), lit("Error"));
}
void leave() {
#if defined(FLEX_THREADS)
  if (!rtNow) return;
#endif
  if (!rt().in || rt().stackBase) return;
  Inside& in = *rt().in;
  for (size_t i = in.ends.size(); i-- > 0;) in.ends[i].second(in.ends[i].first);
  for (Block* b : in.blocks) {
    const uint32_t n = b->cls < 0 ? 1 : (uint32_t)((BLOCK - HEAD) / b->size);
    for (uint32_t i = 0; i < n; i++) { Cell* c = (Cell*)((uint8_t*)b + HEAD + (size_t)i * b->size); if (c->kind != FREE) letGo(c); }
    giveBack(b, b->bytes);
  }
  for (Block* b : in.spare) giveBack(b, BLOCK);
  for (Shape* s : in.shapes) delete s;
  delete in.names;
  delete &in;
#if defined(FLEX_THREADS)
  delete rtNow;
  rtNow = nullptr;
#else
  const size_t floor = rtOne.heap.floor;
  rtOne = Rt();
  rtOne.heap.floor = floor;
#endif
}
static void* baseNow() {
#if defined(FLEX_THREADS)
  if (!rtNow) begin();
#else
  if (!rtOne.in) begin();
#endif
  return rt().stackBase;
}
Enter::Enter() : had(baseNow()) {
  if (had) return;
  rt().stackBase = (void*)(this + 1);
  const uintptr_t end = stackEnd() + 96 * 1024, most = (uintptr_t)this - 16 * 1024 * 1024;
  rt().stackFloor = end > most ? end : most;
}
Enter::~Enter() { rt().stackBase = had; }

void collect() {
  Rt& r0 = rt();
  if (!r0.stackBase) return;
  Inside& in = *r0.in;
  Heap& heap = r0.heap;
  const auto t0 = std::chrono::steady_clock::now();
  in.todo.clear(), in.weak.clear();
  for (V* r : in.roots) markV(in, *r);
  for (V v : in.kept) markV(in, v);
  markV(in, in.thrown);
  scanStack(in);
  drain(in);
  for (bool more = true; more;) {
    more = false;
    const std::vector<Map*> ws = in.weak;
    for (Map* m : ws)
      for (uint32_t i = 0; i < m->used; i++)
        if (m->e[i].k.b != HOLE && (!isPtr(m->e[i].k) || cell(m->e[i].k)->mark) && isPtr(m->e[i].v) && !cell(m->e[i].v)->mark) markV(in, m->e[i].v), more = true;
    drain(in);
  }
  {
    std::vector<Map*> ws;
    ws.swap(in.weak);
    std::sort(ws.begin(), ws.end());
    ws.erase(std::unique(ws.begin(), ws.end()), ws.end());
    for (Map* m : ws)
      for (uint32_t i = 0; i < m->used; i++)
        if (m->e[i].k.b != HOLE && isPtr(m->e[i].k) && !cell(m->e[i].k)->mark) mapDelete(ptr(m), m->e[i].k);
  }
  size_t live = 0;
  for (auto& f : r0.freeCells) f = nullptr;
  size_t kept = 0;
  for (Block* b : in.blocks) {
    uint8_t* first = (uint8_t*)b + HEAD;
    if (b->cls < 0) {
      Cell* c = (Cell*)first;
      if (c->mark) { if (c->mark == 1) c->mark = 0; live += b->bytes; in.blocks[kept++] = b; continue; }
      letGo(c);
      for (uintptr_t p = (uintptr_t)b; p < (uintptr_t)b + b->bytes; p += BLOCK) in.pages.erase(p >> 16);
      giveBack(b, b->bytes);
      continue;
    }
    const uint32_t n = (uint32_t)((BLOCK - HEAD) / b->size);
    FreeCell* list = r0.freeCells[b->cls];
    uint32_t used = 0;
    for (uint32_t i = n; i-- > 0;) {
      Cell* c = (Cell*)(first + (size_t)i * b->size);
      if (c->mark) {
        if (c->mark == 1) c->mark = 0;
        used++, live += b->size;
        if (c->kind == ARR && (c->flags & 1)) live += c->aux * sizeof(V);
        else if (c->kind == BUFFER) live += ((Buffer*)c)->bytes;
        else if (c->kind == MAP) live += ((Map*)c)->room * (sizeof(Entry) + 8);
        continue;
      }
      if (c->kind != FREE) letGo(c);
      FreeCell* f = (FreeCell*)c;
      f->head = 0, f->next = list, list = f;
    }
    if (used) { r0.freeCells[b->cls] = list; in.blocks[kept++] = b; }
    else in.pages.erase((uintptr_t)b >> 16), in.spare.push_back(b);
  }
  in.blocks.resize(kept);
  // (what is free for good is given back, but for as much as is likely to be asked for again)
  while (in.spare.size() * BLOCK > heap.floor) giveBack(in.spare.back(), BLOCK), in.spare.pop_back();
  heap.live = live, heap.since = 0, heap.limit = std::max(heap.floor, live);
  heap.runs++;
  heap.spent += std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
}

JS_COLD void* allocSlow(size_t bytes, int s) {
  Heap& heap = rt().heap;
  FreeCell** freeCells = rt().freeCells;
  if (heap.since > heap.limit) collect();
  if (s < 0) {
    const size_t all = (HEAD + bytes + BLOCK - 1) & ~(BLOCK - 1);
    Block* b = blockOf(all, 0, -1);
    heap.since += all;
    return (uint8_t*)b + HEAD;
  }
  if (!freeCells[s]) {
    Block* b = blockOf(BLOCK, SIZES[s], s);
    uint8_t* first = (uint8_t*)b + HEAD;
    FreeCell* list = nullptr;
    for (uint32_t i = (uint32_t)((BLOCK - HEAD) / SIZES[s]); i-- > 0;) {
      FreeCell* f = (FreeCell*)(first + (size_t)i * SIZES[s]);
      f->head = 0, f->next = list, list = f;
    }
    freeCells[s] = list;
    heap.since += BLOCK;
  }
  FreeCell* f = freeCells[s];
  freeCells[s] = f->next;
  return f;
}
static void* room(size_t bytes) {
  void* p = std::malloc(bytes ? bytes : 1);
  if (!p) throw std::bad_alloc();
  rt().heap.since += bytes;
  return p;
}

// ---- strings --------------------------------------------------------------------------------------------------------
static uint32_t hashOf(const Str* s) {
  uint32_t h = 2166136261u;
  for (uint32_t i = 0; i < s->aux; i++) h = (h ^ s->at(i)) * 16777619u;
  return h ? h : 1;
}
static Str* strRoom(uint32_t n, bool wide) {
  Str* s = (Str*)alloc(sizeof(Str) + (size_t)n * (wide ? 2 : 1), STR);
  s->flags = wide ? 1 : 0, s->aux = n, s->hash = 0, s->index = 0;
  return s;
}
static uint32_t hashS(Str* s) { return s->hash ? s->hash : (s->hash = hashOf(s)); }
static bool eq(const Str* a, const Str* b) {
  if (a->aux != b->aux || a->wide() != b->wide()) return false;
  return !std::memcmp(a->c8(), b->c8(), (size_t)a->aux * (a->wide() ? 2 : 1));
}
static Str* ofUnits(const uint16_t* u, uint32_t n) {
  bool wide = false;
  for (uint32_t i = 0; i < n; i++) if (u[i] > 255) { wide = true; break; }
  Str* s = strRoom(n, wide);
  if (wide) std::memcpy((void*)s->c16(), u, n * 2);
  else for (uint32_t i = 0; i < n; i++) ((uint8_t*)s->c8())[i] = (uint8_t)u[i];
  return s;
}
static Str* ofUtf8(const char* p, size_t n) {
  bool plainText = true;
  for (size_t i = 0; i < n; i++) if ((uint8_t)p[i] > 127) { plainText = false; break; }
  if (plainText) { Str* s = strRoom((uint32_t)n, false); std::memcpy((void*)s->c8(), p, n); return s; }
  std::vector<uint16_t> u;
  for (size_t i = 0; i < n;) {
    const uint8_t c = p[i];
    uint32_t v; int more;
    if (c < 0x80) v = c, more = 0; else if (c < 0xE0) v = c & 31, more = 1; else if (c < 0xF0) v = c & 15, more = 2; else v = c & 7, more = 3;
    for (i++; more-- && i < n; i++) v = (v << 6) | (p[i] & 63);
    if (v > 0xFFFF) v -= 0x10000, u.push_back((uint16_t)(0xD800 + (v >> 10))), u.push_back((uint16_t)(0xDC00 + (v & 1023)));
    else u.push_back((uint16_t)v);
  }
  return ofUnits(u.data(), (uint32_t)u.size());
}
namespace {
Str* internStr(Str* s) {
  if (s->flags & 2) return s;
  std::vector<Str*>& all = rt().in->interned;
  const uint32_t h = hashS(s);
  uint32_t m = (uint32_t)all.size() - 1, i = h & m;
  for (; all[i]; i = (i + 1) & m) if (all[i]->hash == h && eq(all[i], s)) return all[i];
  Str* k = strRoom(s->aux, s->wide());
  std::memcpy((void*)k->c8(), s->c8(), (size_t)s->aux * (s->wide() ? 2 : 1));
  k->flags |= 2, k->mark = 2, k->hash = h;
  // (written as a place in an array is: digits, with no nought before them)
  if (k->aux && k->aux < 10 && !k->wide()) {
    uint32_t v = 0; bool digits = k->aux == 1 || k->c8()[0] != '0';
    for (uint32_t q = 0; digits && q < k->aux; q++) { if (k->c8()[q] < '0' || k->c8()[q] > '9') digits = false; else v = v * 10 + (k->c8()[q] - '0'); }
    if (digits) k->index = v + 1;
  }
  all[i] = k;
  if (++rt().in->internedN * 2 > all.size()) {
    std::vector<Str*> t(all.size() * 2, nullptr);
    m = (uint32_t)t.size() - 1;
    for (Str* x : all) if (x) { uint32_t q = x->hash & m; while (t[q]) q = (q + 1) & m; t[q] = x; }
    all.swap(t);
  }
  return k;
}
}  // namespace
Str* intern(const char* p, size_t n) { return internStr(ofUtf8(p, n)); }
V str(const std::string& s) { return ptr(ofUtf8(s.data(), s.size())); }
std::string utf8(V v) {
  const Str* s = toStr(v);
  std::string o;
  o.reserve(s->aux);
  for (uint32_t i = 0; i < s->aux; i++) {
    uint32_t c = s->at(i);
    if (c >= 0xD800 && c < 0xDC00 && i + 1 < s->aux && s->at(i + 1) >= 0xDC00 && s->at(i + 1) < 0xE000) c = 0x10000 + ((c - 0xD800) << 10) + (s->at(++i) - 0xDC00);
    if (c < 0x80) o += (char)c;
    else if (c < 0x800) o += (char)(0xC0 | (c >> 6)), o += (char)(0x80 | (c & 63));
    else if (c < 0x10000) o += (char)(0xE0 | (c >> 12)), o += (char)(0x80 | ((c >> 6) & 63)), o += (char)(0x80 | (c & 63));
    else o += (char)(0xF0 | (c >> 18)), o += (char)(0x80 | ((c >> 12) & 63)), o += (char)(0x80 | ((c >> 6) & 63)), o += (char)(0x80 | (c & 63));
  }
  return o;
}
static Str* ofAscii(const char* p, size_t n) { Str* s = strRoom((uint32_t)n, false); std::memcpy((void*)s->c8(), p, n); return s; }

static int numText(double d, char* out) {
  if (d != d) return std::memcpy(out, "NaN", 3), 3;
  if (d == 0) return out[0] = '0', 1;
  int n = 0;
  if (d < 0) out[n++] = '-', d = -d;
  if (std::isinf(d)) return std::memcpy(out + n, "Infinity", 8), n + 8;
  if (d < 1e15 && d == std::floor(d)) {
    const auto r = std::to_chars(out + n, out + 32, (long long)d);
    return (int)(r.ptr - out);
  }
  char b[40];
  const auto r = std::to_chars(b, b + 40, d, std::chars_format::scientific);
  // digits, and where the point goes
  char dig[24]; int k = 0; const char* p = b;
  for (; p < r.ptr && *p != 'e'; p++) if (*p != '.') dig[k++] = *p;
  int e = 0; bool neg = false;
  for (p++; p < r.ptr; p++) { if (*p == '-') neg = true; else if (*p != '+') e = e * 10 + (*p - '0'); }
  while (k > 1 && dig[k - 1] == '0') k--;
  const int at = (neg ? -e : e) + 1;
  if (k <= at && at <= 21) { std::memcpy(out + n, dig, k), n += k; for (int i = k; i < at; i++) out[n++] = '0'; return n; }
  if (0 < at && at <= 21) { std::memcpy(out + n, dig, at), n += at, out[n++] = '.', std::memcpy(out + n, dig + at, k - at); return n + k - at; }
  if (-6 < at && at <= 0) { out[n++] = '0', out[n++] = '.'; for (int i = at; i < 0; i++) out[n++] = '0'; std::memcpy(out + n, dig, k); return n + k; }
  out[n++] = dig[0];
  if (k > 1) out[n++] = '.', std::memcpy(out + n, dig + 1, k - 1), n += k - 1;
  out[n++] = 'e', out[n++] = at - 1 < 0 ? '-' : '+';
  return (int)(std::to_chars(out + n, out + n + 8, std::abs(at - 1)).ptr - out);
}
V numStr(double d) { char b[64]; return ptr(ofAscii(b, numText(d, b))); }
JS_COLD double toNumSlow(V v) {
  if (isBool(v)) return v.b == T.b ? 1 : 0;
  if (isNull(v)) return 0;
  if (isStr(v)) {
    const std::string s = utf8(strTrim(v));
    if (s.empty()) return 0;
    if (s.size() > 2 && s[0] == '0' && (s[1] == 'x' || s[1] == 'X')) return (double)std::strtoull(s.c_str() + 2, nullptr, 16);
    char* e;
    const double d = std::strtod(s.c_str(), &e);
    return *e ? std::nan("") : d;
  }
  return std::nan("");
}
JS_COLD double numOdd(V v) { return isBool(v) ? (v.b == T.b ? 1 : 0) : rawNum(v); }
JS_COLD bool truthySlow(V v) {
  if (isNum(v)) { const double d = rawNum(v); return d == d && d != 0; }
  if (isPtr(v)) return cell(v)->aux != 0;
  return v.b == T.b;
}
int32_t toInt32Slow(double d) {
  if (!std::isfinite(d)) return 0;
  double m = std::fmod(std::trunc(d), 4294967296.0);
  if (m < 0) m += 4294967296.0;
  return (int32_t)(uint32_t)m;
}
bool sameSlow(V a, V b) {
  const Str *x = (Str*)cell(a), *y = (Str*)cell(b);
  if ((x->flags & 2) && (y->flags & 2)) return x == y;
  if (x->hash && y->hash && x->hash != y->hash) return false;
  return eq(x, y);
}
Str* toStr(V v) {
  if (isStr(v)) return (Str*)cell(v);
  if (isNum(v)) { char b[64]; return ofAscii(b, numText(rawNum(v), b)); }
  if (isU(v)) return ofAscii("undefined", 9);
  if (isNull(v)) return ofAscii("null", 4);
  if (isBool(v)) return v.b == T.b ? ofAscii("true", 4) : ofAscii("false", 5);
  if (isArr(v)) return (Str*)cell(arrJoin(v, U));
  if (is(v, OBJ)) {
    const V m = getName(v, intern("message"));
    if (!isU(m)) return (Str*)cell(cat({getName(v, intern("name")), lit(": "), m}));
  }
  return ofAscii("[object Object]", 15);
}
Str* toKey(V v) { return internStr(toStr(v)); }
V cat(std::initializer_list<V> parts) {
  Str* few[16];
  std::vector<Str*> many;
  Str** s = few;
  if (parts.size() > 16) many.resize(parts.size()), s = many.data();
  // (the pieces are kept by an array, which the memory's keeper knows, for a vector it does not look into)
  const V keep = ptr(newArr((uint32_t)parts.size()));
  size_t n = 0, i = 0; bool wide = false;
  for (V v : parts) { s[i] = toStr(v); n += s[i]->aux, wide |= s[i]->wide(); pushOne((Arr*)cell(keep), ptr(s[i])); i++; }
  Str* o = strRoom((uint32_t)n, wide);
  size_t at = 0;
  for (size_t k = 0; k < i; k++) {
    if (!wide) std::memcpy((uint8_t*)o->c8() + at, s[k]->c8(), s[k]->aux);
    else for (uint32_t q = 0; q < s[k]->aux; q++) ((uint16_t*)o->c16())[at + q] = s[k]->at(q);
    at += s[k]->aux;
  }
  if (((Arr*)cell(keep))->len > 1u << 30) return U;
  return ptr(o);
}
V add(V a, V b) {
  if (isNum(a) && isNum(b)) return num(rawNum(a) + rawNum(b));
  if (isPtr(a) || isPtr(b)) return cat({a, b});
  return num(toNum(a) + toNum(b));
}
V typeOf(V v) {
  const Names& n = names();
  return ptr(isNum(v) ? n.number : isU(v) ? n.undefined : isBool(v) ? n.boolean : isStr(v) ? n.string : isFn(v) ? n.function : n.object);
}
static double clampAt(V v, double other, double n) {
  double d = isU(v) ? other : toNum(v);
  if (d != d) d = 0;
  d = std::trunc(d);
  return d < 0 ? std::max(0.0, n + d) : std::min(d, n);
}
static Str* sub(Str* s, uint32_t a, uint32_t b) {
  if (a >= b) return intern("", 0);
  if (!s->wide()) { Str* o = strRoom(b - a, false); std::memcpy((void*)o->c8(), s->c8() + a, b - a); return o; }
  const std::vector<uint16_t> u(s->c16() + a, s->c16() + b);
  return ofUnits(u.data(), b - a);
}
V strSlice(V v, double from, V to) { Str* s = toStr(v); const double n = s->aux; return ptr(sub(s, (uint32_t)clampAt(num(from), 0, n), (uint32_t)clampAt(to, n, n))); }
static int64_t findIn(const Str* s, const Str* t, uint32_t from) {
  if (t->aux > s->aux) return -1;
  for (uint32_t i = from; i + t->aux <= s->aux; i++) { uint32_t k = 0; while (k < t->aux && s->at(i + k) == t->at(k)) k++; if (k == t->aux) return i; }
  return -1;
}
bool strStarts(V a, V b, V from) { const Str *s = toStr(a), *t = toStr(b); const double at = isU(from) ? 0 : std::fmax(0, std::trunc(toNum(from))); if (at + t->aux > s->aux) return false; for (uint32_t i = 0; i < t->aux; i++) if (s->at((uint32_t)at + i) != t->at(i)) return false; return true; }
bool strEnds(V a, V b) { const Str *s = toStr(a), *t = toStr(b); if (t->aux > s->aux) return false; for (uint32_t i = 0; i < t->aux; i++) if (s->at(s->aux - t->aux + i) != t->at(i)) return false; return true; }
double strIndexOf(V a, V b, V from) { const Str *s = toStr(a), *t = toStr(b); return (double)findIn(s, t, isU(from) ? 0 : (uint32_t)std::fmin(std::fmax(0, std::trunc(toNum(from))), s->aux)); }
double strLastIndexOf(V a, V b, V from) {
  const Str *s = toStr(a), *t = toStr(b);
  if (t->aux > s->aux) return -1;
  const double most = s->aux - t->aux, at = isU(from) ? most : toNum(from);
  for (int64_t i = at != at ? (int64_t)most : (int64_t)std::fmin(std::fmax(0, std::trunc(at)), most); i >= 0; i--) { uint32_t k = 0; while (k < t->aux && s->at((uint32_t)i + k) == t->at(k)) k++; if (k == t->aux) return (double)i; }
  return -1;
}
V strOfCodes(std::initializer_list<double> codes) { std::vector<uint16_t> u; for (double c : codes) u.push_back((uint16_t)toInt32(c)); return ptr(ofUnits(u.data(), (uint32_t)u.size())); }
static bool blank(uint16_t c) { return c == ' ' || (c >= 9 && c <= 13) || c == 0xA0 || c == 0xFEFF || c == 0x2028 || c == 0x2029; }
V strTrim(V v) { Str* s = toStr(v); uint32_t a = 0, b = s->aux; while (a < b && blank(s->at(a))) a++; while (b > a && blank(s->at(b - 1))) b--; return a == 0 && b == s->aux ? ptr(s) : ptr(sub(s, a, b)); }
V strPad(V v, double n, V with) {
  Str *s = toStr(v), *w = isU(with) ? intern(" ") : toStr(with);
  if (!(n > s->aux) || !w->aux) return ptr(s);
  std::vector<uint16_t> u;
  for (uint32_t i = 0; u.size() + s->aux < (size_t)n; i++) u.push_back(w->at(i % w->aux));
  for (uint32_t i = 0; i < s->aux; i++) u.push_back(s->at(i));
  return ptr(ofUnits(u.data(), (uint32_t)u.size()));
}
double strCode(V v, double i) { const Str* s = toStr(v); return i >= 0 && i < s->aux ? s->at((uint32_t)i) : std::nan(""); }
V strAt(V v, double i) { Str* s = toStr(v); return i >= 0 && i < s->aux && i == std::floor(i) ? ptr(sub(s, (uint32_t)i, (uint32_t)i + 1)) : U; }
V strLower(V v) { std::string s = utf8(v); for (char& c : s) if (c >= 'A' && c <= 'Z') c += 32; return str(s); }
int strCompare(Str* a, Str* b) {
  for (uint32_t i = 0; i < a->aux && i < b->aux; i++) if (a->at(i) != b->at(i)) return a->at(i) < b->at(i) ? -1 : 1;
  return a->aux < b->aux ? -1 : a->aux > b->aux ? 1 : 0;
}
V toFixed(double d, double digits) {
  const int f = (int)digits;
  if (d != d || std::fabs(d) >= 1e21) return numStr(d);
  char b[512];
  int n = std::snprintf(b, sizeof b, "%.*f", f, d);
  // half way between two is written as the greater by JavaScript, and as the even one by C: only what a double holds exactly is half way
  char w[512];
  const int m = std::snprintf(w, sizeof w, "%.*f", f + 80 > 400 ? 400 : f + 80, std::fabs(d));
  const char* point = std::strchr(w, '.');
  if (point && point[f + 1] == '5') {
    bool tie = true;
    for (const char* p = point + f + 2; p < w + m; p++) if (*p != '0') { tie = false; break; }
    if (tie) {
      std::string s((const char*)w, (size_t)(point + 1 + f - w));
      int i = (int)s.size() - 1;
      for (; i >= 0; i--) { if (s[i] == '.') continue; if (s[i] == '9') s[i] = '0'; else { s[i]++; break; } }
      if (i < 0) s = "1" + s;
      if (f == 0) s.pop_back();
      return str((d < 0 ? "-" : "") + s);
    }
  }
  // (nought below nought keeps its sign, where something was there: -0.001 is "-0.00"; -0 itself is "0")
  if (d == 0 && b[0] == '-') return ptr(ofAscii(b + 1, n - 1));
  return ptr(ofAscii(b, n));
}
V numToString(double d, V radix) {
  const int r = isU(radix) ? 10 : (int)toNum(radix);
  if (r == 10) return numStr(d);
  char b[80];
  if (d != std::floor(d) || std::fabs(d) > 9007199254740992.0) fail("a fraction in another base");
  const auto e = std::to_chars(b, b + 80, (long long)d, r);
  return ptr(ofAscii(b, e.ptr - b));
}
double parseFloat_(V v) {
  if (isNum(v)) return rawNum(v);
  const std::string s = utf8(strTrim(v));
  const char* p = s.c_str(); const char* q = p;
  if (*q == '+' || *q == '-') q++;
  if (!std::strncmp(q, "Infinity", 8)) return *p == '-' ? -HUGE_VAL : HUGE_VAL;
  if (!((*q >= '0' && *q <= '9') || (*q == '.' && q[1] >= '0' && q[1] <= '9'))) return std::nan("");
  std::string t(p, q - p);
  while (*q >= '0' && *q <= '9') t += *q++;
  if (*q == '.') { t += *q++; while (*q >= '0' && *q <= '9') t += *q++; }
  if ((*q == 'e' || *q == 'E') && ((q[1] >= '0' && q[1] <= '9') || ((q[1] == '-' || q[1] == '+') && q[2] >= '0' && q[2] <= '9'))) { t += *q++; t += *q++; while (*q >= '0' && *q <= '9') t += *q++; }
  return std::strtod(t.c_str(), nullptr);
}
double parseInt_(V v, V radix) {
  const std::string s = utf8(strTrim(v));
  int r = isU(radix) ? 10 : (int)toNum(radix);
  const char* p = s.c_str(); bool neg = false;
  if (*p == '+' || *p == '-') neg = *p++ == '-';
  if (*p == '0' && (p[1] == 'x' || p[1] == 'X') && (isU(radix) || r == 16)) r = 16, p += 2;
  double o = 0; bool any = false;
  for (;; p++) { const int c = *p, k = c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'z' ? c - 'a' + 10 : c >= 'A' && c <= 'Z' ? c - 'A' + 10 : 99; if (k >= r) break; o = o * r + k, any = true; }
  return any ? (neg ? -o : o) : std::nan("");
}
V strSplit(V v, V by) {
  Str* s = toStr(v);
  const V out = ptr(newArr(8));
  if (isU(by)) { pushOne(arr(out), ptr(s)); return out; }
  if (is(by, REGEX)) {
    // (what stands between two finds; what the finds themselves hold is not asked for here)
    uint32_t from = 0;
    V rest = ptr(s);
    for (;;) {
      const V m = regexExec(by, rest);
      if (isNull(m)) break;
      const uint32_t at = (uint32_t)toNum(getName(m, intern("index"))), l = toStr(idx(m, 0))->aux;
      if (!l) fail("a split at nothing");
      pushOne(arr(out), ptr(sub(s, from, from + at)));
      from += at + l;
      rest = ptr(sub(s, from, s->aux));
    }
    pushOne(arr(out), ptr(sub(s, from, s->aux)));
    return out;
  }
  Str* t = toStr(by);
  if (!t->aux) { for (uint32_t i = 0; i < s->aux; i++) pushOne(arr(out), ptr(sub(s, i, i + 1))); return out; }
  uint32_t from = 0;
  for (int64_t at; (at = findIn(s, t, from)) >= 0; from = (uint32_t)at + t->aux) pushOne(arr(out), ptr(sub(s, from, (uint32_t)at)));
  pushOne(arr(out), ptr(sub(s, from, s->aux)));
  return out;
}

// ---- shapes and objects ---------------------------------------------------------------------------------------------
int Shape::find(Str* k) {
  if (n <= 8) { for (uint32_t i = 0; i < n; i++) if (keys[i] == k) return (int)i; return -1; }
  if (table.empty() || table.size() < n * 2) {
    size_t m = 32;
    while (m < n * 3) m *= 2;
    table.assign(m, 0);
    for (uint32_t i = 0; i < n; i++) { uint32_t q = keys[i]->hash & (m - 1); while (table[q]) q = (q + 1) & (m - 1); table[q] = i + 1; }
  }
  const uint32_t m = (uint32_t)table.size() - 1;
  for (uint32_t q = k->hash & m; table[q]; q = (q + 1) & m) if (keys[table[q] - 1] == k) return (int)table[q] - 1;
  return -1;
}
Shape* rootShape(Obj* proto) { Shape* s = newShape(); s->proto = proto; if (proto) rt().in->kept.push_back(ptr(proto)); return s; }
Shape nothing;
constexpr uint32_t MANY = 96;
Shape* shapeWith(Shape* s, Str* k) {
  if (s->own || s->n >= MANY) {
    Shape* o = s;
    if (!s->own) o = new Shape(), o->proto = s->proto, o->own = true, o->keys = s->keys, o->n = s->n;
    o->keys.push_back(k), o->n++;
    if (!o->table.empty()) { if (o->table.size() < o->n * 2) o->table.clear(); else { const uint32_t m = (uint32_t)o->table.size() - 1; uint32_t q = k->hash & m; while (o->table[q]) q = (q + 1) & m; o->table[q] = o->n; } }
    return o;
  }
  for (Shape* c : s->kids) if (c->key == k) return c;
  const uint64_t id = ((uint64_t)(uintptr_t)s * 0x9E3779B97F4A7C15ull) ^ (uint64_t)(uintptr_t)k;
  if (s->kids.size() >= 12) { const auto& more = rt().in->kids; const auto it = more.find(id); if (it != more.end() && it->second->parent == s && it->second->key == k) return it->second; }
  Shape* c = newShape();
  c->parent = s, c->key = k, c->proto = s->proto, c->keys = s->keys, c->n = s->n + 1;
  c->keys.push_back(k);
  if (s->kids.size() < 12) s->kids.push_back(c); else rt().in->kids[id] = c;
  return c;
}
Shape* shapeOf(Obj* proto, std::initializer_list<Str*> keys) {
  Shape* s = proto ? rootShape(proto) : rt().plain;
  for (Str* k : keys) s = shapeWith(s, k);
  return s;
}
V newObject() { return ptr(objOf(rt().plain, 4)); }
static void grow(Obj* o, uint32_t least) {
  const uint32_t n = std::max(least, o->aux * 2 < 6 ? 6 : o->aux * 2);
  V* s = (V*)room(n * sizeof(V));
  if (o->shape && o->slots) std::memcpy((void*)s, o->slots, std::min(o->aux, o->shape->n) * sizeof(V));
  if (o->flags & 1) std::free(o->slots);
  o->slots = s, o->aux = n, o->flags |= 1;
}
/** Only an object or a function has names of its own here: a list, a map or a text is something else, and stays whole. */
static Obj* namesOf(V v, const char* what) {
  if (!is(v, OBJ) && !isFn(v)) fail((std::string("cannot set '") + what + "' here").c_str());
  return (Obj*)cell(v);
}
void define(V v, Str* k, V x) {
  Obj* o = is(v, OBJ) || isFn(v) ? (Obj*)cell(v) : namesOf(v, utf8(ptr(k)).c_str());
  if (!o->shape) o->shape = rt().plain;
  const int i = o->shape->find(k);
  if (i >= 0) { o->slots[i] = x; return; }
  const uint32_t n = o->shape->n;
  if (n + 1 > o->aux) grow(o, n + 1);
  o->slots[n] = x;
  o->shape = shapeWith(o->shape, k);
}
static std::string named(Str* k) { return utf8(ptr(k)); }
JS_COLD void fail(const char* why) { throwV(newError(rt().errorProto, str(why))); }
JS_COLD void throwV(V v) { rt().in->thrown = v; throw Thrown{v}; }
JS_COLD void notCallable(V f) { fail(isU(f) ? "undefined is not a function" : "not a function"); }
JS_COLD void notArr(V a) { fail(("not an array: " + utf8(typeOf(a))).c_str()); }
static V builtIn(V o, Str* k) {
  const Names& n = names();
  if (k == n.length) return num(length(o));
  if (is(o, MAP) && k == n.size) return num(mapSize(o));
  if (is(o, TYPED)) {
    Typed* t = (Typed*)cell(o);
    if (k == n.buffer) return ptr(t->of);
    if (k == n.byteOffset) return num((double)(t->d - t->of->d));
    static const int w[] = {1, 1, 2, 2, 4, 4, 4, 8};
    if (k == n.byteLength) return num((double)t->aux * w[t->flags]);
  }
  if (is(o, BUFFER) && k == n.byteLength) return num((double)((Buffer*)cell(o))->bytes);
  if (k->index && isArr(o)) return idx(o, k->index - 1);
  if (k->index && isStr(o)) return strAt(o, k->index - 1);
  return U;
}
// what every function can do
static V callFn(Fn*, V me, const V* a, int n) { return callv(me, arg(a, n, 0), a + 1, n > 1 ? n - 1 : 0); }
static V applyFn(Fn*, V me, const V* a, int n) { return nullish(arg(a, n, 1)) ? callv(me, arg(a, n, 0), nullptr, 0) : callArr(me, arg(a, n, 0), a[1]); }
static V boundFn(Fn* self, V, const V* a, int n) {
  const V* c = self->caps();
  const Arr* first = arr(c[2]);
  if (!first->len) return callv(c[0], c[1], a, n);
  std::vector<V> all(first->d, first->d + first->len);
  all.insert(all.end(), a, a + n);
  return callv(c[0], c[1], all.data(), (int)all.size());
}
static V bindFn(Fn*, V me, const V* a, int n) { return fnv(boundFn, 0, {me, arg(a, n, 0), restOf(a, n, 1)}); }
static V ofFn(Str* k) { const std::string n = utf8(ptr(k)); return n == "call" ? fnv(callFn, 1, {}) : n == "apply" ? fnv(applyFn, 2, {}) : n == "bind" ? fnv(bindFn, 1, {}) : U; }
JS_COLD V getSlow(V o, Str* k, IC& ic) {
  if (nullish(o)) fail(("cannot read '" + named(k) + "' of " + (isU(o) ? "undefined" : "null")).c_str());
  if (!isPtr(o)) return U;
  Cell* c = cell(o);
  if (c->kind != OBJ && c->kind != FN) return builtIn(o, k);
  Obj* p = (Obj*)c;
  if (c->kind == FN && (!p->shape || p->shape->find(k) < 0)) { const V f = ofFn(k); if (!isU(f)) return f; }
  if (!p->shape) return U;
  int i = p->shape->find(k);
  if (i >= 0) { if (!p->shape->own) ic.s = p->shape, ic.i = (uint32_t)i; return p->slots[i]; }
  V found = U;
  for (Obj* q = p->shape->proto; q; q = q->shape->proto) if ((i = q->shape->find(k)) >= 0) { found = q->slots[i]; break; }
  // (what a class has of its own does not change once it is made, so it may be remembered; it is kept by its class)
  if (!p->shape->own) ic.s = p->shape, ic.i = 0xFFFFFFFEu, ic.v = found;
  return found;
}
V getName(V o, Str* k) { IC ic; return getSlow(o, k, ic); }
JS_COLD void setSlow(V o, Str* k, V v, IC& ic) {
  if (nullish(o)) fail(("cannot set '" + named(k) + "' of " + (isU(o) ? "undefined" : "null")).c_str());
  Cell* c = cell(o);
  if (!isPtr(o) || (c->kind != OBJ && c->kind != FN)) {
    if (isArr(o) && k == names().length) { setLength(o, toNum(v)); return; }
    if (isArr(o) && k->index) { setIdx(o, k->index - 1, v); return; }
    fail(("cannot set '" + named(k) + "' here").c_str());
  }
  Obj* p = (Obj*)c;
  Shape* had = p->shape;
  define(o, k, v);
  if (p->shape->own || !had || had->own) return;
  ic.s = had, ic.i = (uint32_t)p->shape->find(k), ic.to = p->shape == had ? nullptr : p->shape;
}
V without(V o, std::initializer_list<Str*> names) {
  const V out = newObject();
  spreadInto(out, o);
  for (Str* k : names) removeKey(out, ptr(k));
  return out;
}
int order(V a, V b) {
  if (isStr(a) && isStr(b)) return strCompare((Str*)cell(a), (Str*)cell(b));
  const double x = toNum(a), y = toNum(b);
  return x < y ? -1 : x > y ? 1 : x == y ? 0 : 2;
}
V getKey(V o, V k) {
  if (isNum(k) && !is(o, OBJ)) return is(o, TYPED) ? typedAt(o, rawNum(k)) : idx(o, rawNum(k));
  IC ic;
  return getSlow(o, toKey(k), ic);
}
void setKey(V o, V k, V v) {
  if (isNum(k) && !is(o, OBJ)) { if (is(o, TYPED)) typedSet(o, rawNum(k), toNum(v)); else setIdx(o, rawNum(k), v); return; }
  IC ic;
  setSlow(o, toKey(k), v, ic);
}
bool hasOwn(V o, V k) {
  if (isArr(o)) return isNum(k) ? toNum(k) >= 0 && toNum(k) < length(o) : toKey(k)->index && toKey(k)->index <= length(o);
  Obj* p = (Obj*)cell(o);
  return p->shape && p->shape->find(toKey(k)) >= 0;
}
bool hasKey(V o, V k) {
  if (!isPtr(o)) fail("'in' of what is no object");
  if (hasOwn(o, k)) return true;
  if (isArr(o)) return false;
  Str* s = toKey(k);
  for (Obj* q = ((Obj*)cell(o))->shape->proto; q; q = q->shape->proto) if (q->shape->find(s) >= 0) return true;
  return false;
}
void removeKey(V o, V k) {
  if (nullish(o)) fail("delete of nothing");
  Obj* p = (Obj*)cell(o);
  Str* s = toKey(k);
  const int i = p->shape ? p->shape->find(s) : -1;
  if (i < 0) return;
  Shape* had = p->shape;
  for (uint32_t q = (uint32_t)i; q + 1 < had->n; q++) p->slots[q] = p->slots[q + 1];
  if (had->own) { had->keys.erase(had->keys.begin() + i), had->n--, had->table.clear(); return; }
  Shape* now = had;
  while (now->parent) now = now->parent;
  for (uint32_t q = 0; q < had->n; q++) if (q != (uint32_t)i) now = shapeWith(now, had->keys[q]);
  p->shape = now;
}
void spreadInto(V v, V from) {
  if (nullish(from) || !isPtr(from)) return;
  if (isArr(from)) { for (uint32_t i = 0; i < arr(from)->len; i++) define(v, toKey(num(i)), arr(from)->d[i]); return; }
  Obj* f = (Obj*)cell(from);
  if ((f->kind != OBJ && f->kind != FN) || !f->shape || !f->shape->n) return;
  Obj* o = namesOf(v, utf8(ptr(f->shape->keys[0])).c_str());
  if (o->shape == rt().plain && !f->shape->own && !f->shape->proto) {
    if (f->shape->n + 1 > o->aux) grow(o, f->shape->n + 4);
    std::memcpy((void*)o->slots, f->slots, f->shape->n * sizeof(V));
    o->shape = f->shape;
    return;
  }
  for (uint32_t i = 0; i < f->shape->n; i++) define(v, f->shape->keys[i], f->slots[i]);
}
/** The names of an object in JavaScript's order: what is a place in an array first, by size, then the rest as they came. */
static std::vector<uint32_t> orderOf(Shape* s) {
  std::vector<uint32_t> at;
  bool any = false;
  for (uint32_t i = 0; i < s->n; i++) at.push_back(i), any |= s->keys[i]->index != 0;
  if (any) std::stable_sort(at.begin(), at.end(), [&](uint32_t a, uint32_t b) { const uint32_t x = s->keys[a]->index, y = s->keys[b]->index; return x && y ? x < y : x && !y; });
  return at;
}
template <class Fx> static V eachOwn(V o, Fx f) {
  const V out = ptr(newArr(8));
  if (isArr(o)) { for (uint32_t i = 0; i < arr(o)->len; i++) pushOne(arr(out), f(toKey(num(i)), arr(o)->d[i])); return out; }
  if (nullish(o)) fail("the names of nothing");
  if (!is(o, OBJ) && !isFn(o)) return out;
  Obj* p = (Obj*)cell(o);
  if (p->shape) for (uint32_t i : orderOf(p->shape)) { const V v = f(p->shape->keys[i], p->slots[i]); pushOne(arr(out), v); }
  return out;
}
V keysOf(V o) { return eachOwn(o, [](Str* k, V) { return ptr(k); }); }
V valuesOf(V o) { return eachOwn(o, [](Str*, V v) { return v; }); }
V entriesOf(V o) { return eachOwn(o, [](Str* k, V v) { return array({ptr(k), v}); }); }
V create(V proto, V described) {
  Shape* s = new Shape();
  s->own = true, s->proto = nullish(proto) ? nullptr : (Obj*)cell(proto);
  const V o = ptr(objOf(s, 4));
  if (nullish(described)) return o;
  Obj* d = (Obj*)cell(described);
  for (uint32_t i = 0; i < d->shape->n; i++) define(o, d->shape->keys[i], getName(d->slots[i], intern("value")));
  return o;
}
V fromEntries(V list) {
  const V l = asList(list), o = newObject();
  for (uint32_t i = 0; i < arr(l)->len; i++) { const V e = arr(l)->d[i]; define(o, toKey(idx(e, 0)), idx(e, 1)); }
  return o;
}
bool instanceOf(V v, V proto) {
  if (!is(v, OBJ)) return false;
  for (Obj* q = ((Obj*)cell(v))->shape->proto; q; q = q->shape->proto) if (q == (Obj*)cell(proto)) return true;
  return false;
}
V errorNamed(const char* name) {
  const auto it = rt().in->errors.find(name);
  if (it != rt().in->errors.end()) return it->second;
  const V p = ptr(objOf(rootShape((Obj*)cell(rt().errorProto)), 2));
  define(p, intern("name"), lit(name));
  rt().in->kept.push_back(p);
  return rt().in->errors[name] = p;
}
V newError(V proto, V message) {
  Shape*& s = rt().in->ofErrors[proto.b];
  if (!s) s = rootShape((Obj*)cell(proto));
  const V o = ptr(objOf(s, 4));
  define(o, names().message, message);
  return o;
}

// ---- functions ------------------------------------------------------------------------------------------------------
V fnv(Code code, uint32_t arity, std::initializer_list<V> caps) {
  Fn* f = (Fn*)alloc(sizeof(Fn) + caps.size() * sizeof(V), FN);
  f->slots = nullptr, f->code = code, f->arity = arity, f->held = (uint32_t)caps.size();
  std::memcpy((void*)f->caps(), caps.begin(), caps.size() * sizeof(V));
  f->shape = rt().plain;
  return ptr(f);
}
V callArr(V f, V me, V list) {
  const V l = asList(list);
  // (a copy: the array may grow, and its values move, while the function works)
  const V keep = arrSlice(l, U, U);
  const V r = callv(f, me, arr(keep)->d, (int)arr(keep)->len);
  return arr(keep)->len > 1u << 30 ? U : r;
}
V callDyn(V o, Str* k, std::initializer_list<V> l) {
  const V* a = l.begin();
  const int n = (int)l.size();
  if (nullish(o)) fail(("'" + utf8(ptr(k)) + "' of nothing is called").c_str());
  if (is(o, OBJ) || isFn(o)) {
    if (k == names().hasOwnProperty) return boolean(hasOwn(o, arg(a, n, 0)));
    return callv(getName(o, k), o, a, n);
  }
  const Names& w = names();
  const V x = arg(a, n, 0), y = arg(a, n, 1);
  if (isArr(o)) {
    if (k == w.push) return num(push(o, l));
    if (k == w.pop) return arrPop(o);
    if (k == w.shift) return arrShift(o);
    if (k == w.slice) return arrSlice(o, x, y);
    if (k == w.splice) return arrSplice(o, x, y, restOf(a, n, 2));
    if (k == w.reverse) return arrReverse(o);
    if (k == w.includes) return boolean(arrIncludes(o, x));
    if (k == w.indexOf) return num(arrIndexOf(o, x));
    if (k == w.join) return arrJoin(o, x);
    if (k == w.concat) return arrConcat(o, restOf(a, n, 0));
    if (k == w.sort) return isU(x) ? arrSortText(o) : arrSort(o, [&](V p, V q) { return toNum(call(x, U, {p, q})); });
    if (k == w.map) return arrMap(o, [&](V v, double i, V all) { return call(x, U, {v, num(i), all}); });
    if (k == w.filter) return arrFilter(o, [&](V v, double i, V all) { return truthy(call(x, U, {v, num(i), all})); });
    if (k == w.forEach) return arrEach(o, [&](V v, double i, V all) { call(x, U, {v, num(i), all}); }), U;
    if (k == w.some) return boolean(arrSome(o, [&](V v, double i, V all) { return truthy(call(x, U, {v, num(i), all})); }));
    if (k == w.every) return boolean(arrEvery(o, [&](V v, double i, V all) { return truthy(call(x, U, {v, num(i), all})); }));
  } else if (isStr(o)) {
    if (k == w.slice) return strSlice(o, isU(x) ? 0 : toNum(x), y);
    if (k == w.includes) return boolean(strIndexOf(o, x) >= 0);
    if (k == w.indexOf) return num(strIndexOf(o, x));
    if (k == w.split) return strSplit(o, x);
    if (k == w.startsWith) return boolean(strStarts(o, x));
    if (k == w.endsWith) return boolean(strEnds(o, x));
    if (k == w.replace) return strReplace(o, x, y);
    if (k == w.trim) return strTrim(o);
    if (k == w.toLowerCase) return strLower(o);
    if (k == w.toString) return o;
  } else if (is(o, MAP)) {
    if (k == w.get) return mapGet(o, x);
    if (k == w.set) return mapSet(o, x, y);
    if (k == w.has) return boolean(mapHas(o, x));
    if (k == w.add) return setAdd(o, x);
    if (k == w.remove) return boolean(mapDelete(o, x));
  } else if (is(o, TYPED)) {
    if (k == w.slice) return typedSlice(o, x, y);
    if (k == w.set) return typedPut(o, x, y), U;
  } else if (isNum(o)) {
    if (k == w.toFixed) return toFixed(rawNum(o), isU(x) ? 0 : toNum(x));
    if (k == w.toString) return numToString(rawNum(o), x);
  }
  fail(("nothing here can do '" + utf8(ptr(k)) + "'").c_str());
}
V restOf(const V* a, int n, int from) {
  Arr* r = newArr(n > from ? (uint32_t)(n - from) : 0);
  for (int i = from; i < n; i++) r->d[r->len++] = a[i];
  return ptr(r);
}

// ---- arrays ---------------------------------------------------------------------------------------------------------
Arr* newArr(uint32_t n) {
  Arr* a;
  if (n <= 120) {
    a = (Arr*)alloc(sizeof(Arr) + n * sizeof(V), ARR);
    a->d = (V*)(a + 1);
  } else {
    a = (Arr*)alloc(sizeof(Arr), ARR);
    a->d = nullptr, a->len = 0;
    a->d = (V*)room(n * sizeof(V)), a->flags = 1;
  }
  a->aux = n, a->len = 0;
  return a;
}
void growArr(Arr* a, uint32_t least) {
  const uint32_t n = std::max(least, a->aux < 6 ? 12 : a->aux < 100000 ? a->aux * 2 : a->aux + a->aux / 2);
  if (a->flags & 1) {
    V* d = (V*)std::realloc((void*)a->d, n * sizeof(V));
    if (!d) throw std::bad_alloc();
    rt().heap.since += (n - a->aux) * sizeof(V);
    a->d = d;
  } else {
    V* d = (V*)room(n * sizeof(V));
    std::memcpy((void*)d, a->d, a->len * sizeof(V));
    a->d = d, a->flags |= 1;
  }
  a->aux = n;
}
JS_COLD V idxSlow(V a, double i) {
  if (nullish(a)) fail("a place in nothing");
  if (isArr(a)) return U;
  if (isStr(a)) return strAt(a, i);
  if (is(a, TYPED)) return typedAt(a, i);
  return getKey(a, numStr(i));
}
JS_COLD void setIdxSlow(V a, double i, V v) {
  if (is(a, TYPED)) { typedSet(a, i, toNum(v)); return; }
  if (!isArr(a)) { if (nullish(a)) fail("a place in nothing is set"); setKey(a, numStr(i), v); return; }
  if (i < 0 || i != std::floor(i) || i > 1e8) fail("a place that no array has is set");
  Arr* r = arr(a);
  const uint32_t k = (uint32_t)i;
  if (k >= r->aux) growArr(r, k + 1);
  while (r->len <= k) r->d[r->len++] = U;
  r->d[k] = v;
}
double pushAll(V a, V more) {
  const V l = asList(more);
  const uint32_t n = arr(l)->len;
  Arr* r = arr(a);
  if (r->len + n > r->aux) growArr(r, r->len + n);
  std::memcpy((void*)(r->d + r->len), arr(l)->d, n * sizeof(V));
  return r->len += n;
}
JS_COLD double lengthSlow(V a) {
  if (isStr(a) || is(a, TYPED)) return cell(a)->aux;
  if (nullish(a)) fail("the length of nothing");
  if (isFn(a)) return ((Fn*)cell(a))->arity;
  return is(a, OBJ) ? numOf(getName(a, intern("length"))) : rawNum(U);
}
void setLength(V a, double n) { Arr* r = arr(a); const uint32_t k = (uint32_t)n; if (k > r->aux) growArr(r, k); while (r->len < k) r->d[r->len++] = U; r->len = k; }
V arrPop(V a) { Arr* r = arr(a); return r->len ? r->d[--r->len] : U; }
V arrShift(V a) { Arr* r = arr(a); if (!r->len) return U; const V v = r->d[0]; std::memmove((void*)r->d, r->d + 1, --r->len * sizeof(V)); return v; }
double arrUnshift(V a, V more) {
  Arr *r = arr(a), *m = arr(more);
  if (r->len + m->len > r->aux) growArr(r, r->len + m->len);
  std::memmove((void*)(r->d + m->len), r->d, r->len * sizeof(V)), std::memcpy((void*)r->d, m->d, m->len * sizeof(V));
  return r->len += m->len;
}
V arrSlice(V a, V from, V to) {
  const double n = arr(a)->len, x = clampAt(from, 0, n), y = clampAt(to, n, n);
  const uint32_t k = y > x ? (uint32_t)(y - x) : 0;
  Arr* o = newArr(k);
  std::memcpy((void*)o->d, arr(a)->d + (uint32_t)x, k * sizeof(V)), o->len = k;
  return ptr(o);
}
V arrSplice(V a, V from, V count, V put) {
  const double n = arr(a)->len, x = clampAt(from, 0, n);
  const uint32_t at = (uint32_t)x, k = (uint32_t)(isU(count) ? n - x : std::min(std::max(0.0, std::trunc(toNum(count))), n - x)), m = isU(put) ? 0 : arr(put)->len;
  Arr* o = newArr(k);
  Arr* r = arr(a);
  std::memcpy((void*)o->d, r->d + at, k * sizeof(V)), o->len = k;
  if (r->len - k + m > r->aux) growArr(r, r->len - k + m);
  std::memmove((void*)(r->d + at + m), r->d + at + k, (r->len - at - k) * sizeof(V));
  if (m) std::memcpy((void*)(r->d + at), arr(put)->d, m * sizeof(V));
  r->len = r->len - k + m;
  return ptr(o);
}
V arrConcat(V a, V rest) {
  const V o = arrSlice(a, U, U);
  for (uint32_t i = 0; i < arr(rest)->len; i++) { const V v = arr(rest)->d[i]; if (isArr(v)) pushAll(o, v); else pushOne(arr(o), v); }
  return o;
}
V arrReverse(V a) { Arr* r = arr(a); std::reverse((uint64_t*)r->d, (uint64_t*)r->d + r->len); return a; }
V arrJoin(V a, V by) {
  Str* sep = isU(by) ? intern(",") : toStr(by);
  const V keep = ptr(newArr(arr(a)->len));
  size_t n = 0; bool wide = sep->wide();
  for (uint32_t i = 0; i < arr(a)->len; i++) { const V v = arr(a)->d[i]; Str* s = nullish(v) ? intern("") : toStr(v); pushOne(arr(keep), ptr(s)), n += s->aux, wide |= s->wide(); }
  const uint32_t m = arr(keep)->len;
  if (m) n += (size_t)(m - 1) * sep->aux;
  Str* o = strRoom((uint32_t)n, wide);
  size_t at = 0;
  const auto lay = [&](const Str* s) { for (uint32_t q = 0; q < s->aux; q++, at++) { if (wide) ((uint16_t*)o->c16())[at] = s->at(q); else ((uint8_t*)o->c8())[at] = (uint8_t)s->at(q); } };
  for (uint32_t i = 0; i < m; i++) { if (i) lay(sep); lay((Str*)cell(arr(keep)->d[i])); }
  return ptr(o);
}
double arrIndexOf(V a, V v, V from) {
  if (isStr(a)) { return strIndexOf(a, v, from); }
  const double n = length(a);
  if (is(a, TYPED)) { if (isNum(v)) for (uint32_t i = (uint32_t)clampAt(from, 0, n); i < n; i++) if (typedGet(a, i) == rawNum(v)) return i; return -1; }
  const Arr* r = arr(a);
  for (uint32_t i = (uint32_t)clampAt(from, 0, n); i < r->len; i++) if (same(r->d[i], v)) return i;
  return -1;
}
double arrLastIndexOf(V a, V v, V from) {
  if (isStr(a)) return strLastIndexOf(a, v, from);
  const double n = length(a), at = isU(from) ? n - 1 : std::trunc(toNum(from));
  for (int64_t i = (int64_t)(at < 0 ? n + at : std::min(at, n - 1)); i >= 0; i--) if (is(a, TYPED) ? isNum(v) && typedGet(a, (double)i) == rawNum(v) : same(arr(a)->d[i], v)) return (double)i;
  return -1;
}
bool arrIncludes(V a, V v) {
  if (isStr(a)) return strIndexOf(a, v) >= 0;
  if (is(a, TYPED)) return arrIndexOf(a, v) >= 0;
  const Arr* r = arr(a);
  if (isNum(v) && rawNum(v) != rawNum(v)) { for (uint32_t i = 0; i < r->len; i++) if (isNum(r->d[i]) && rawNum(r->d[i]) != rawNum(r->d[i])) return true; return false; }
  for (uint32_t i = 0; i < r->len; i++) if (same(r->d[i], v)) return true;
  return false;
}
V arrFill(V a, V v, V from, V to) { if (is(a, TYPED)) return typedFill(a, toNum(v), from, to); Arr* r = arr(a); const double n = r->len; for (uint32_t i = (uint32_t)clampAt(from, 0, n), e = (uint32_t)clampAt(to, n, n); i < e; i++) r->d[i] = v; return a; }
V arrFlat(V a, double depth) {
  const V o = ptr(newArr(arr(a)->len));
  for (uint32_t i = 0; i < arr(a)->len; i++) { const V v = arr(a)->d[i]; if (isArr(v) && depth >= 1) pushAll(o, depth > 1 ? arrFlat(v, depth - 1) : v); else pushOne(arr(o), v); }
  return o;
}
V arrEntries(V a) { const V o = ptr(newArr(arr(a)->len)); for (uint32_t i = 0; i < arr(a)->len; i++) { const V e = array({num(i), arr(a)->d[i]}); pushOne(arr(o), e); } return o; }
V arrKeys(V a) { const V o = ptr(newArr((uint32_t)length(a))); for (uint32_t i = 0; i < length(a); i++) pushOne(arr(o), num(i)); return o; }
V arrOfLength(double n) { Arr* a = newArr((uint32_t)n); for (uint32_t i = 0; i < (uint32_t)n; i++) a->d[i] = U; a->len = (uint32_t)n; return ptr(a); }
V listOf(V it) {
  if (isArr(it)) return arrSlice(it, U, U);
  if (is(it, MAP)) return (cell(it)->flags & 1) ? mapKeys(it) : mapEntries(it);
  if (isStr(it)) {
    const V o = ptr(newArr(cell(it)->aux));
    Str* s = (Str*)cell(it);
    for (uint32_t i = 0; i < s->aux; i++) { const bool two = s->at(i) >= 0xD800 && s->at(i) < 0xDC00 && i + 1 < s->aux; pushOne(arr(o), ptr(sub(s, i, i + (two ? 2 : 1)))); if (two) i++; }
    return o;
  }
  if (is(it, TYPED)) { const V o = ptr(newArr(cell(it)->aux)); for (uint32_t i = 0; i < cell(it)->aux; i++) pushOne(arr(o), num(typedGet(it, i))); return o; }
  // (what only looks like an array: { length: n })
  if (is(it, OBJ)) { const double n = length(it); if (n == n) { const V o = arrOfLength(n); for (uint32_t i = 0; i < (uint32_t)n; i++) arr(o)->d[i] = getKey(it, num(i)); return o; } }
  fail("what cannot be gone through");
}
V arrSortText(V a) {
  return arrSort(a, [](V x, V y) -> double { return strCompare(toStr(x), toStr(y)); });
}

// ---- maps -----------------------------------------------------------------------------------------------------------
static uint32_t hashV(V v) {
  if (isStr(v)) return hashS((Str*)cell(v));
  uint64_t h = isNum(v) && rawNum(v) == 0 ? 0 : v.b;
  h ^= h >> 32, h *= 0x9E3779B97F4A7C15ull, h ^= h >> 29;
  return (uint32_t)h;
}
static bool sameKey(V a, V b) { return same(a, b) || (isNum(a) && isNum(b) && rawNum(a) != rawNum(a) && rawNum(b) != rawNum(b)); }
constexpr uint32_t GONE = 0xFFFFFFFFu;
static int64_t where(Map* m, V k) {
  if (!m->table) return -1;
  for (uint32_t q = hashV(k) & m->mask;; q = (q + 1) & m->mask) {
    const uint32_t t = m->table[q];
    if (!t) return -1;
    if (t != GONE && sameKey(m->e[t - 1].k, k)) return t - 1;
  }
}
static void makeRoom(Map* m) {
  const uint32_t n = m->live * 2 < m->used && m->room >= 32 ? m->room : m->room ? m->room * 2 : 8;
  Entry* e = (Entry*)room(n * sizeof(Entry));
  uint32_t k = 0;
  // (holes are kept, so that whoever goes through the map meanwhile is still where they were)
  for (uint32_t i = 0; i < m->used; i++) e[k++] = m->e[i];
  std::free(m->e);
  m->e = e, m->used = k, m->room = n;
  if (n == m->used) { m->room = n * 2; m->e = (Entry*)std::realloc((void*)m->e, m->room * sizeof(Entry)); }
  uint32_t size = 16;
  while (size < m->room * 2) size *= 2;
  std::free(m->table);
  m->table = (uint32_t*)std::calloc(size, 4), m->mask = size - 1;
  rt().heap.since += size * 4;
  for (uint32_t i = 0; i < m->used; i++) if (m->e[i].k.b != HOLE) { uint32_t q = hashV(m->e[i].k) & m->mask; while (m->table[q]) q = (q + 1) & m->mask; m->table[q] = i + 1; }
}
V mapSet(V mv, V k, V v) {
  Map* m = map(mv);
  const int64_t at = where(m, k);
  if (at >= 0) { m->e[at].v = v; return mv; }
  if (m->used == m->room) makeRoom(m);
  if (isNum(k) && rawNum(k) == 0) k = num(0);
  m->e[m->used] = {k, v};
  uint32_t q = hashV(k) & m->mask;
  while (m->table[q] && m->table[q] != GONE) q = (q + 1) & m->mask;
  m->table[q] = ++m->used, m->live++;
  return mv;
}
V setAdd(V m, V k) { return mapSet(m, k, k); }
V newMap(bool set, bool weakly, V from) {
  Map* m = (Map*)alloc(sizeof(Map), MAP);
  m->flags = (set ? 1 : 0) | (weakly ? 2 : 0), m->e = nullptr, m->table = nullptr, m->used = m->live = m->room = m->mask = 0;
  const V v = ptr(m);
  if (nullish(from)) return v;
  const V l = asList(from);
  for (uint32_t i = 0; i < arr(l)->len; i++) { const V x = arr(l)->d[i]; if (set) setAdd(v, x); else mapSet(v, idx(x, 0), idx(x, 1)); }
  return v;
}
V mapGet(V mv, V k) { Map* m = map(mv); const int64_t at = where(m, k); return at < 0 ? U : m->e[at].v; }
bool mapHas(V mv, V k) { return where(map(mv), k) >= 0; }
bool mapDelete(V mv, V k) {
  Map* m = map(mv);
  if (!m->table) return false;
  for (uint32_t q = hashV(k) & m->mask;; q = (q + 1) & m->mask) {
    const uint32_t t = m->table[q];
    if (!t) return false;
    if (t != GONE && sameKey(m->e[t - 1].k, k)) { m->table[q] = GONE, m->e[t - 1] = {V{HOLE}, U}, m->live--; return true; }
  }
}
void mapClear(V mv) { Map* m = map(mv); for (uint32_t i = 0; i < m->used; i++) m->e[i] = {V{HOLE}, U}; m->used = m->live = 0; if (m->table) std::memset(m->table, 0, (size_t)(m->mask + 1) * 4); }
V mapKeys(V m) { const V o = ptr(newArr(map(m)->live)); for (uint32_t i = 0; i < map(m)->used; i++) if (map(m)->e[i].k.b != HOLE) pushOne(arr(o), map(m)->e[i].k); return o; }
V mapValues(V m) { const V o = ptr(newArr(map(m)->live)); for (uint32_t i = 0; i < map(m)->used; i++) if (map(m)->e[i].k.b != HOLE) pushOne(arr(o), map(m)->e[i].v); return o; }
V mapEntries(V m) { const V o = ptr(newArr(map(m)->live)); for (uint32_t i = 0; i < map(m)->used; i++) if (map(m)->e[i].k.b != HOLE) { const V e = array({map(m)->e[i].k, map(m)->e[i].v}); pushOne(arr(o), e); } return o; }

// ---- typed arrays ---------------------------------------------------------------------------------------------------
static const int WIDE[] = {1, 1, 2, 2, 4, 4, 4, 8};
V newBuffer(double bytes) {
  Buffer* b = (Buffer*)alloc(sizeof(Buffer), BUFFER);
  b->d = nullptr, b->bytes = 0;
  b->d = (uint8_t*)std::calloc((size_t)bytes + 1, 1);
  if (!b->d) throw std::bad_alloc();
  b->bytes = (uint64_t)bytes, rt().heap.since += (size_t)bytes;
  return ptr(b);
}
static Typed* view(TypedKind k, V buffer, uint64_t off, uint32_t n) {
  Typed* t = (Typed*)alloc(sizeof(Typed), TYPED);
  t->flags = k, t->aux = n, t->of = (Buffer*)cell(buffer), t->d = t->of->d + off;
  return t;
}
V newTyped(TypedKind k, V from, V offset, V length_) {
  if (isNum(from) || isU(from)) { const uint32_t n = isU(from) ? 0 : (uint32_t)rawNum(from); return ptr(view(k, newBuffer((double)n * WIDE[k]), 0, n)); }
  if (is(from, BUFFER)) { const uint64_t o = isU(offset) ? 0 : (uint64_t)toNum(offset); return ptr(view(k, from, o, isU(length_) ? (uint32_t)((((Buffer*)cell(from))->bytes - o) / WIDE[k]) : (uint32_t)toNum(length_))); }
  if (is(from, TYPED)) {
    const uint32_t n = cell(from)->aux;
    const V o = ptr(view(k, newBuffer((double)n * WIDE[k]), 0, n));
    if (cell(from)->flags == k) std::memcpy(typed(o)->d, typed(from)->d, (size_t)n * WIDE[k]);
    else for (uint32_t i = 0; i < n; i++) typedSet(o, i, typedGet(from, i));
    return o;
  }
  const V l = asList(from);
  const uint32_t n = arr(l)->len;
  const V o = ptr(view(k, newBuffer((double)n * WIDE[k]), 0, n));
  if (k == F32) { float* d = (float*)typed(o)->d; const V* s = arr(l)->d; for (uint32_t i = 0; i < n; i++) d[i] = (float)toNum(s[i]); }
  else for (uint32_t i = 0; i < n; i++) typedSet(o, i, toNum(arr(l)->d[i]));
  return o;
}
double typedGet(V a, double i) {
  const Typed* t = typed(a);
  if (!(i >= 0 && i < t->aux) || i != std::floor(i)) return rawNum(U);
  const uint32_t k = (uint32_t)i;
  switch (t->flags) {
    case I8: return ((int8_t*)t->d)[k]; case U8: return t->d[k]; case I16: return ((int16_t*)t->d)[k]; case U16: return ((uint16_t*)t->d)[k];
    case I32: return ((int32_t*)t->d)[k]; case U32: return ((uint32_t*)t->d)[k]; case F32: return ((float*)t->d)[k]; default: return ((double*)t->d)[k];
  }
}
V typedAt(V a, double i) { return i >= 0 && i < typed(a)->aux && i == std::floor(i) ? num(typedGet(a, i)) : U; }
void typedSet(V a, double i, double v) {
  Typed* t = typed(a);
  if (!(i >= 0 && i < t->aux) || i != std::floor(i)) return;
  const uint32_t k = (uint32_t)i;
  switch (t->flags) {
    case I8: ((int8_t*)t->d)[k] = (int8_t)toInt32(v); break; case U8: t->d[k] = (uint8_t)toInt32(v); break;
    case I16: ((int16_t*)t->d)[k] = (int16_t)toInt32(v); break; case U16: ((uint16_t*)t->d)[k] = (uint16_t)toInt32(v); break;
    case I32: ((int32_t*)t->d)[k] = toInt32(v); break; case U32: ((uint32_t*)t->d)[k] = (uint32_t)toInt32(v); break;
    case F32: ((float*)t->d)[k] = (float)v; break; default: ((double*)t->d)[k] = v;
  }
}
void typedPut(V a, V from, V at) {
  const uint32_t o = isU(at) ? 0 : (uint32_t)toNum(at);
  Typed* t = typed(a);
  if (o + length(from) > t->aux) fail("offset is out of bounds");
  if (is(from, TYPED) && cell(from)->flags == t->flags) { std::memmove(t->d + (size_t)o * WIDE[t->flags], typed(from)->d, (size_t)cell(from)->aux * WIDE[t->flags]); return; }
  const uint32_t n = (uint32_t)length(from);
  for (uint32_t i = 0; i < n; i++) typedSet(a, o + i, is(from, TYPED) ? typedGet(from, i) : toNum(arr(from)->d[i]));
}
V typedSub(V a, V from, V to) { Typed* t = typed(a); const double n = t->aux, x = clampAt(from, 0, n), y = std::max(x, clampAt(to, n, n)); return ptr(view((TypedKind)t->flags, ptr(t->of), (t->d - t->of->d) + (uint64_t)x * WIDE[t->flags], (uint32_t)(y - x))); }
V typedSlice(V a, V from, V to) { return newTyped((TypedKind)typed(a)->flags, typedSub(a, from, to), U, U); }
template <class E> static void fillWith(Typed* t, uint32_t i, uint32_t e, double v) { if (i < e) std::fill((E*)t->d + i, (E*)t->d + e, fromNum<E>(v)); }
V typedFill(V a, double v, V from, V to) {
  Typed* t = typed(a);
  const double n = t->aux;
  const uint32_t i = (uint32_t)clampAt(from, 0, n), e = (uint32_t)clampAt(to, n, n);
  switch (t->flags) {
    case I8: fillWith<int8_t>(t, i, e, v); break; case U8: fillWith<uint8_t>(t, i, e, v); break;
    case I16: fillWith<int16_t>(t, i, e, v); break; case U16: fillWith<uint16_t>(t, i, e, v); break;
    case I32: fillWith<int32_t>(t, i, e, v); break; case U32: fillWith<uint32_t>(t, i, e, v); break;
    case F32: fillWith<float>(t, i, e, v); break; default: fillWith<double>(t, i, e, v);
  }
  return a;
}

V typedMove(V a, double to, V from, V end) {
  Typed* t = typed(a);
  const double n = t->aux, at = clampAt(num(to), 0, n), x = clampAt(from, 0, n), y = clampAt(end, n, n), many = std::min(y - x, n - at);
  if (many > 0) std::memmove(t->d + (size_t)at * WIDE[t->flags], t->d + (size_t)x * WIDE[t->flags], (size_t)many * WIDE[t->flags]);
  return a;
}
template <class E> static void sortNumbers(E* d, uint32_t n) {
  std::sort(d, d + n, [](E a, E b) {
    if constexpr (std::is_floating_point_v<E>) { if (a != a) return false; if (b != b) return true; if (a == 0 && b == 0) return std::signbit(a) && !std::signbit(b); }
    return a < b;
  });
}
V typedSort(V a) {
  Typed* t = typed(a);
  const uint32_t n = t->aux;
  switch (t->flags) {
    case I8: sortNumbers((int8_t*)t->d, n); break; case U8: sortNumbers((uint8_t*)t->d, n); break;
    case I16: sortNumbers((int16_t*)t->d, n); break; case U16: sortNumbers((uint16_t*)t->d, n); break;
    case I32: sortNumbers((int32_t*)t->d, n); break; case U32: sortNumbers((uint32_t*)t->d, n); break;
    case F32: sortNumbers((float*)t->d, n); break; default: sortNumbers((double*)t->d, n);
  }
  return a;
}

// ---- what few ask for ------------------------------------------------------------------------------------------------
static V cloneInto(V v, V had) {
  if (!isPtr(v) || isStr(v)) return v;
  if (mapHas(had, v)) return mapGet(had, v);
  mindStack();
  V o;
  if (isArr(v)) { o = ptr(newArr(arr(v)->len)); mapSet(had, v, o); for (uint32_t i = 0; i < arr(v)->len; i++) { const V x = cloneInto(arr(v)->d[i], had); pushOne(arr(o), x); } }
  else if (is(v, TYPED)) { o = newTyped((TypedKind)typed(v)->flags, v, U, U); mapSet(had, v, o); }
  else if (is(v, OBJ)) { o = newObject(); mapSet(had, v, o); const V ks = keysOf(v); for (uint32_t i = 0; i < arr(ks)->len; i++) { const V k = arr(ks)->d[i], x = cloneInto(getKey(v, k), had); define(o, toKey(k), x); } }
  else fail("this cannot be cloned");
  return o;
}
V cloneAll(V v) { return cloneInto(v, newMap(false, false, U)); }
V keysIn(V o) { return nullish(o) ? ptr(newArr(0)) : keysOf(o); }
static V stepOf(V value, bool done) { const V o = newObject(); define(o, intern("value"), value), define(o, intern("done"), boolean(done)); return o; }
V firstOf(V list) { const V l = asList(list); return arr(l)->len ? stepOf(arr(l)->d[0], false) : stepOf(U, true); }
V mapFirst(V m, bool key) {
  for (uint32_t i = 0; i < map(m)->used; i++) if (map(m)->e[i].k.b != HOLE) return stepOf(key ? map(m)->e[i].k : map(m)->e[i].v, false);
  return stepOf(U, true);
}
static V nextOf(Fn* self, V, const V*, int) {
  const V body = self->caps()[0], done = self->caps()[1];
  if (truthy(unbox(done))) return stepOf(U, true);
  unbox(done) = T;
  return stepOf(call(body, U, {}), true);
}
V genOf(V body) { const V done = box(F), o = newObject(); define(o, intern("next"), fnv(nextOf, 0, {body, done})); return o; }
V genRun(V run) { const V next = getKey(run, ptr(intern("next"))); return getKey(call(next, run, {}), ptr(intern("value"))); }
V minFn(Fn*, V, const V* a, int n) { double m = HUGE_VAL; for (int i = 0; i < n; i++) m = min2(m, toNum(a[i])); return num(m); }
V maxFn(Fn*, V, const V* a, int n) { double m = -HUGE_VAL; for (int i = 0; i < n; i++) m = max2(m, toNum(a[i])); return num(m); }

double maxOf(double from, V list) { const V l = asList(list); double m = from; for (uint32_t i = 0; i < arr(l)->len; i++) m = max2(m, toNum(arr(l)->d[i])); return m; }
double minOf(double from, V list) { const V l = asList(list); double m = from; for (uint32_t i = 0; i < arr(l)->len; i++) m = min2(m, toNum(arr(l)->d[i])); return m; }
double hypotOf(V list) { const V l = asList(list); std::vector<double> d; for (uint32_t i = 0; i < arr(l)->len; i++) d.push_back(toNum(arr(l)->d[i])); return hypot(d.data(), (int)d.size()); }

// ---- regular expressions --------------------------------------------------------------------------------------------
struct Node { enum Op { CHAR, ANY, SET, SEQ, ALT, GROUP, REP, START, END, EDGE, NOEDGE, AHEAD, NOTAHEAD, BACK } op; int a = 0, b = 0; bool lazy = false, neg = false; std::vector<Node*> kids; std::vector<std::pair<uint16_t, uint16_t>> set; };
struct Regex : Cell { Node* top; int groups; bool global, nocase; };
namespace {
struct Parse {
  const std::u16string s; size_t i = 0; int groups = 0;
  bool more() const { return i < s.size(); }
  static void cls(char16_t c, Node* n) {
    const auto add = [&](std::initializer_list<std::pair<uint16_t, uint16_t>> l) { n->set.insert(n->set.end(), l); };
    if (c == 'd') add({{'0', '9'}});
    else if (c == 'w') add({{'0', '9'}, {'A', 'Z'}, {'_', '_'}, {'a', 'z'}});
    else if (c == 's') add({{9, 13}, {' ', ' '}, {0xA0, 0xA0}});
    else if (c == 'D') add({{0, '0' - 1}, {'9' + 1, 0xFFFF}});
    else if (c == 'W') add({{0, '0' - 1}, {'9' + 1, 'A' - 1}, {'Z' + 1, '_' - 1}, {'_' + 1, 'a' - 1}, {'z' + 1, 0xFFFF}});
    else if (c == 'S') add({{0, 8}, {14, ' ' - 1}, {' ' + 1, 0x9F}, {0xA1, 0xFFFF}});
  }
  static bool isCls(char16_t c) { return c == 'd' || c == 'w' || c == 's' || c == 'D' || c == 'W' || c == 'S'; }
  static char16_t esc(char16_t c) { return c == 'n' ? '\n' : c == 't' ? '\t' : c == 'r' ? '\r' : c; }
  Node* alt() {
    Node* a = new Node{Node::ALT};
    a->kids.push_back(seq());
    while (more() && s[i] == '|') i++, a->kids.push_back(seq());
    return a->kids.size() == 1 ? a->kids[0] : a;
  }
  Node* seq() {
    Node* q = new Node{Node::SEQ};
    while (more() && s[i] != '|' && s[i] != ')') {
      Node* t = atom();
      if (more() && (s[i] == '*' || s[i] == '+' || s[i] == '?' || (s[i] == '{' && i + 1 < s.size() && s[i + 1] >= '0' && s[i + 1] <= '9'))) {
        Node* r = new Node{Node::REP};
        const char16_t c = s[i++];
        r->a = c == '+' ? 1 : 0, r->b = c == '?' ? 1 : -1;
        if (c == '{') {
          r->a = 0;
          while (s[i] >= '0' && s[i] <= '9') r->a = r->a * 10 + (s[i++] - '0');
          r->b = r->a;
          if (s[i] == ',') { i++, r->b = -1; if (s[i] != '}') { r->b = 0; while (s[i] >= '0' && s[i] <= '9') r->b = r->b * 10 + (s[i++] - '0'); } }
          i++;
        }
        if (more() && s[i] == '?') i++, r->lazy = true;
        r->kids.push_back(t), t = r;
      }
      q->kids.push_back(t);
    }
    return q;
  }
  Node* atom() {
    const char16_t c = s[i++];
    if (c == '.') return new Node{Node::ANY};
    if (c == '^') return new Node{Node::START};
    if (c == '$') return new Node{Node::END};
    if (c == '(') {
      Node* g = new Node{Node::GROUP};
      g->a = -1;
      if (s[i] == '?' && s[i + 1] == ':') i += 2;
      else if (s[i] == '?' && (s[i + 1] == '=' || s[i + 1] == '!')) g->op = s[i + 1] == '=' ? Node::AHEAD : Node::NOTAHEAD, i += 2;
      else if (s[i] == '?') fail("a regular expression this has no name for");
      else g->a = ++groups;
      g->kids.push_back(alt());
      i++;
      return g;
    }
    if (c == '[') {
      Node* n = new Node{Node::SET};
      if (s[i] == '^') n->neg = true, i++;
      while (s[i] != ']') {
        char16_t a = s[i++];
        if (a == '\\') { a = s[i++]; if (isCls(a)) { cls(a, n); continue; } a = esc(a); }
        char16_t b = a;
        if (s[i] == '-' && s[i + 1] != ']') { i++, b = s[i++]; if (b == '\\') b = esc(s[i++]); }
        n->set.push_back({a, b});
      }
      i++;
      return n;
    }
    if (c == '\\') {
      const char16_t e = s[i++];
      if (e == 'b') return new Node{Node::EDGE};
      if (e == 'B') return new Node{Node::NOEDGE};
      if (e >= '1' && e <= '9') { Node* n = new Node{Node::BACK}; n->a = e - '0'; return n; }
      if (isCls(e)) { Node* n = new Node{Node::SET}; cls(e, n); return n; }
      Node* n = new Node{Node::CHAR}; n->a = esc(e); return n;
    }
    Node* n = new Node{Node::CHAR}; n->a = c; return n;
  }
};
struct Then { virtual bool go(int at) = 0; };
struct Match {
  const Str* s; bool nocase; int got[2 * 16];
  static uint16_t low(uint16_t c) { return c >= 'A' && c <= 'Z' ? c + 32 : c; }
  bool in(const Node* n, uint16_t c) const { for (const auto& r : n->set) if ((c >= r.first && c <= r.second) || (nocase && ((low(c) >= r.first && low(c) <= r.second) || (c >= 'a' && c <= 'z' && (uint16_t)(c - 32) >= r.first && (uint16_t)(c - 32) <= r.second)))) return !n->neg; return n->neg; }
  bool word(int i) const { if (i < 0 || i >= (int)s->aux) return false; const uint16_t c = s->at(i); return (c >= '0' && c <= '9') || (c >= 'A' && c <= 'Z') || c == '_' || (c >= 'a' && c <= 'z'); }
  bool seq(const Node* n, size_t k, int at, Then& t) {
    if (k == n->kids.size()) return t.go(at);
    struct Next : Then { Match& m; const Node* n; size_t k; Then& t; Next(Match& m_, const Node* n_, size_t k_, Then& t_) : m(m_), n(n_), k(k_), t(t_) {} bool go(int a) override { return m.seq(n, k, a, t); } } next(*this, n, k + 1, t);
    return run(n->kids[k], at, next);
  }
  bool rep(const Node* n, int done, int at, Then& t) {
    struct Again : Then { Match& m; const Node* n; int done, from; Then& t; Again(Match& m_, const Node* n_, int d, int f, Then& t_) : m(m_), n(n_), done(d), from(f), t(t_) {} bool go(int a) override { return a == from && done > n->a ? false : m.rep(n, done, a, t); } } again(*this, n, done + 1, at, t);
    if (done < n->a) return run(n->kids[0], at, again);
    if (n->lazy) return t.go(at) || ((n->b < 0 || done < n->b) && run(n->kids[0], at, again));
    return ((n->b < 0 || done < n->b) && run(n->kids[0], at, again)) || t.go(at);
  }
  bool run(const Node* n, int at, Then& t) {
    const int len = (int)s->aux;
    struct Stop : Then { int end = -1; bool go(int a) override { end = a; return true; } } stop;
    switch (n->op) {
      case Node::CHAR: return at < len && (s->at(at) == n->a || (nocase && low(s->at(at)) == low((uint16_t)n->a))) && t.go(at + 1);
      case Node::ANY: return at < len && s->at(at) != '\n' && s->at(at) != '\r' && t.go(at + 1);
      case Node::SET: return at < len && in(n, s->at(at)) && t.go(at + 1);
      case Node::START: return at == 0 && t.go(at);
      case Node::END: return at == len && t.go(at);
      case Node::EDGE: return word(at - 1) != word(at) && t.go(at);
      case Node::NOEDGE: return word(at - 1) == word(at) && t.go(at);
      case Node::SEQ: return seq(n, 0, at, t);
      case Node::ALT: for (const Node* k : n->kids) if (run(k, at, t)) return true; return false;
      case Node::REP: return rep(n, 0, at, t);
      case Node::AHEAD: return run(n->kids[0], at, stop) && t.go(at);
      case Node::NOTAHEAD: return !run(n->kids[0], at, stop) && t.go(at);
      case Node::BACK: { const int a = got[2 * n->a], b = got[2 * n->a + 1]; if (a < 0) return t.go(at); for (int i = a; i < b; i++) if (at + i - a >= len || s->at(at + i - a) != s->at(i)) return false; return t.go(at + b - a); }
      case Node::GROUP: {
        if (n->a < 0) return run(n->kids[0], at, t);
        struct Close : Then { Match& m; int g, from; Then& t; Close(Match& m_, int g_, int f, Then& t_) : m(m_), g(g_), from(f), t(t_) {} bool go(int a) override { const int x = m.got[2 * g], y = m.got[2 * g + 1]; m.got[2 * g] = from, m.got[2 * g + 1] = a; if (t.go(a)) return true; m.got[2 * g] = x, m.got[2 * g + 1] = y; return false; } } close(*this, n->a, at, t);
        return run(n->kids[0], at, close);
      }
    }
    return false;
  }
  bool from(const Regex* r, int start) {
    for (int at = start; at <= (int)s->aux; at++) {
      for (int& g : got) g = -1;
      struct Stop : Then { int end = -1; bool go(int a) override { end = a; return true; } } stop;
      if (run(r->top, at, stop)) return got[0] = at, got[1] = stop.end, true;
    }
    return false;
  }
};
}  // namespace
V regex(const char* source, const char* flags) {
  Regex* r = (Regex*)alloc(sizeof(Regex), REGEX);
  const V src = str(source);
  std::u16string u;
  for (uint32_t i = 0; i < cell(src)->aux; i++) u += (char16_t)((Str*)cell(src))->at(i);
  Parse p{u};
  r->top = p.alt(), r->groups = p.groups, r->global = std::strchr(flags, 'g') != nullptr, r->nocase = std::strchr(flags, 'i') != nullptr, r->mark = 2;
  return ptr(r);
}
static Regex* re(V v) { if (!is(v, REGEX)) fail("not a regular expression"); return (Regex*)cell(v); }
bool regexTest(V r, V s) { Match m{toStr(s), re(r)->nocase, {}}; return m.from(re(r), 0); }
static V part(Str* s, const Match& m, int g) { return m.got[2 * g] < 0 ? U : ptr(sub(s, (uint32_t)m.got[2 * g], (uint32_t)m.got[2 * g + 1])); }
V regexExec(V r, V sv) {
  Str* s = toStr(sv);
  Match m{s, re(r)->nocase, {}};
  if (!m.from(re(r), 0)) return N;
  // (an object that answers as the array of its parts does, and has the place of the find)
  const V o = newObject();
  for (int g = 0; g <= re(r)->groups; g++) { const V p = part(s, m, g); define(o, toKey(num(g)), p); }
  define(o, intern("index"), num(m.got[0]));
  define(o, intern("length"), num(re(r)->groups + 1));
  return o;
}
V strReplace(V sv, V what, V with) {
  Str* s = toStr(sv);
  const V out = ptr(newArr(8));
  const auto lay = [&](const Match& m, int groups) {
    const V whole = part(s, m, 0);
    if (isFn(with)) {
      const V a = ptr(newArr(8));
      pushOne(arr(a), whole);
      for (int g = 1; g <= groups; g++) { const V p = part(s, m, g); pushOne(arr(a), p); }
      pushOne(arr(a), num(m.got[0])), pushOne(arr(a), ptr(s));
      const V r = callArr(with, U, a);
      pushOne(arr(out), ptr(toStr(r)));
      return;
    }
    Str* w = toStr(with);
    uint32_t from = 0;
    for (uint32_t i = 0; i + 1 < w->aux; i++) if (w->at(i) == '$') {
      const uint16_t c = w->at(i + 1);
      if (c != '&' && c != '$' && !(c >= '1' && c <= '9' && c - '0' <= groups)) continue;
      pushOne(arr(out), ptr(sub(w, from, i)));
      const V p = c == '$' ? lit("$") : c == '&' ? whole : part(s, m, c - '0');
      if (!isU(p)) pushOne(arr(out), p);
      from = i + 2, i++;
    }
    pushOne(arr(out), ptr(sub(w, from, w->aux)));
  };
  int at = 0;
  if (is(what, REGEX)) {
    Regex* r = re(what);
    Match m{s, r->nocase, {}};
    while (at <= (int)s->aux && m.from(r, at)) {
      pushOne(arr(out), ptr(sub(s, (uint32_t)at, (uint32_t)m.got[0])));
      lay(m, r->groups);
      if (m.got[1] == m.got[0]) { if (m.got[0] < (int)s->aux) pushOne(arr(out), ptr(sub(s, (uint32_t)m.got[0], (uint32_t)m.got[0] + 1))); at = m.got[1] + 1; } else at = m.got[1];
      if (!r->global) break;
    }
  } else {
    const int64_t i = findIn(s, toStr(what), 0);
    if (i < 0) return ptr(s);
    Match m{s, false, {}};
    m.got[0] = (int)i, m.got[1] = (int)i + (int)toStr(what)->aux;
    pushOne(arr(out), ptr(sub(s, 0, (uint32_t)i)));
    lay(m, 0);
    at = m.got[1];
  }
  if (at < (int)s->aux) pushOne(arr(out), ptr(sub(s, (uint32_t)at, s->aux)));
  return arrJoin(out, lit(""));
}

// ---- JSON -----------------------------------------------------------------------------------------------------------
static void quote(std::string& o, V s) {
  o += '"';
  for (const char ch : utf8(s)) {
    const uint8_t c = (uint8_t)ch;
    if (c == '"') o += "\\\""; else if (c == '\\') o += "\\\\"; else if (c == '\n') o += "\\n"; else if (c == '\r') o += "\\r"; else if (c == '\t') o += "\\t"; else if (c == 8) o += "\\b"; else if (c == 12) o += "\\f";
    else if (c < 32) { char b[8]; std::snprintf(b, sizeof b, "\\u%04x", c); o += b; } else o += ch;
  }
  o += '"';
}
static bool write(std::string& o, V v) {
  if (isU(v) || isFn(v)) return false;
  if (isNum(v)) { const double d = rawNum(v); if (!std::isfinite(d)) o += "null"; else { char b[64]; o.append(b, numText(d, b)); } return true; }
  if (isNull(v)) { o += "null"; return true; }
  if (isBool(v)) { o += v.b == T.b ? "true" : "false"; return true; }
  if (isStr(v)) { quote(o, v); return true; }
  if (isArr(v)) { o += '['; for (uint32_t i = 0; i < arr(v)->len; i++) { if (i) o += ','; if (!write(o, arr(v)->d[i])) o += "null"; } o += ']'; return true; }
  o += '{';
  bool first = true;
  const auto one = [&](Str* k, V x) { const size_t at = o.size(); if (!first) o += ','; quote(o, ptr(k)), o += ':'; if (write(o, x)) first = false; else o.resize(at); };
  if (is(v, TYPED)) for (uint32_t i = 0; i < cell(v)->aux; i++) one(toKey(num(i)), num(typedGet(v, i)));
  else if (is(v, OBJ) && ((Obj*)cell(v))->shape) for (uint32_t i : orderOf(((Obj*)cell(v))->shape)) one(((Obj*)cell(v))->shape->keys[i], ((Obj*)cell(v))->slots[i]);
  o += '}';
  return true;
}
V jsonText(V v) { std::string o; return write(o, v) ? str(o) : U; }
namespace {
struct Read {
  const std::string& s; size_t i = 0;
  void skip() { while (i < s.size() && (s[i] == ' ' || s[i] == '\n' || s[i] == '\r' || s[i] == '\t')) i++; }
  [[noreturn]] void bad() { fail(("JSON that cannot be read, at " + std::to_string(i)).c_str()); }
  std::string text() {
    std::string o;
    for (i++; i < s.size() && s[i] != '"'; i++) {
      if (s[i] != '\\') { o += s[i]; continue; }
      const char c = s[++i];
      if (c == 'n') o += '\n'; else if (c == 't') o += '\t'; else if (c == 'r') o += '\r'; else if (c == 'b') o += '\b'; else if (c == 'f') o += '\f';
      else if (c == 'u') { const uint16_t u = (uint16_t)std::strtoul(s.substr(i + 1, 4).c_str(), nullptr, 16); o += utf8(ptr(ofUnits(&u, 1))); i += 4; } else o += c;
    }
    if (i >= s.size()) bad();
    i++;
    return o;
  }
  V value() {
    skip();
    if (i >= s.size()) bad();
    const char c = s[i];
    if (c == '{') {
      const V o = newObject();
      i++, skip();
      if (s[i] == '}') return i++, o;
      for (;;) { skip(); if (s[i] != '"') bad(); const std::string k = text(); skip(); if (s[i++] != ':') bad(); const V v = value(); define(o, intern(k.data(), k.size()), v); skip(); if (s[i] == ',') { i++; continue; } if (s[i] == '}') return i++, o; bad(); }
    }
    if (c == '[') {
      const V a = ptr(newArr(4));
      i++, skip();
      if (s[i] == ']') return i++, a;
      for (;;) { const V v = value(); pushOne(arr(a), v); skip(); if (s[i] == ',') { i++; continue; } if (s[i] == ']') return i++, a; bad(); }
    }
    if (c == '"') return str(text());
    if (!s.compare(i, 4, "true")) return i += 4, T;
    if (!s.compare(i, 5, "false")) return i += 5, F;
    if (!s.compare(i, 4, "null")) return i += 4, N;
    char* e;
    const double d = std::strtod(s.c_str() + i, &e);
    if (e == s.c_str() + i) bad();
    i = e - s.c_str();
    return num(d);
  }
};
}  // namespace
V jsonParse(const std::string& s) { Read r{s}; const V v = r.value(); r.skip(); if (r.i != s.size()) r.bad(); return v; }

JS_END
