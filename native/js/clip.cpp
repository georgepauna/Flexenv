// See clip.h. Names and order follow the packages' own code, so that the two can be read side by side.
//
// What this is made from keeps its notices:
//
// polygon-clipping 0.15.7 (MIT)
// Copyright (c) 2018 Mike Fogel <mike@fogel.ca> - covers everything not specially attributed to others below.
// Copyright (c) 2016 Alexander Milevski <info@w8r.name> - covers all portions originally part of github:w8r/martinez,
// from which this project was forked on Febuary 2, 2018.
// splaytree 3.2.4 (MIT)
// Copyright (c) 2019 Alexander Milevski <info@w8r.name>
//
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
// documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
// rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to
// permit persons to whom the Software is furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
// Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
// WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS
// OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
// OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
//
// robust-predicates 3.0.3, by Vladimir Agafonkin: given to the public domain (the Unlicense), after the public domain
// code of Jonathan Richard Shewchuk.
#include "clip.h"
#include <cmath>
#include <cstdlib>
#include <cstring>
#include <type_traits>
#include <vector>
JS_BEGIN
namespace {
// ---- memory: all of a run lies in blocks that are used again by the next
struct Arena {
  std::vector<char*> blocks;
  size_t block = 0, at = 0;
  static constexpr size_t SIZE = 1 << 18;
  ~Arena() { for (char* b : blocks) std::free(b); }
  void reset() { while (blocks.size() > 16) std::free(blocks.back()), blocks.pop_back(); block = 0, at = 0; }
  void* take(size_t n) {
    n = (n + 7) & ~(size_t)7;
    if (n > SIZE) { char* b = (char*)std::malloc(n); blocks.insert(blocks.begin() + (block < blocks.size() ? block : blocks.size()), b); block++; return b; }
    if (block < blocks.size() && at + n > SIZE) block++, at = 0;
    if (block >= blocks.size()) blocks.push_back((char*)std::malloc(SIZE)), block = blocks.size() - 1, at = 0;
    void* p = blocks[block] + at;
    at += n;
    return p;
  }
};
#if defined(FLEX_THREADS)
#define EACH_THREAD static thread_local
#else
#define EACH_THREAD static
#endif
EACH_THREAD Arena arena;
template <class T> T* make() { return new (arena.take(sizeof(T))) T(); }
template <class T> struct List {
  T* d = nullptr;
  int n = 0, cap = 0;
  T& operator[](int i) const { return d[i]; }
  void push(T v) {
    if (n == cap) { const int c = cap ? cap * 2 : 4; T* e = (T*)arena.take(sizeof(T) * (size_t)c); if (n) std::memcpy((void*)e, (const void*)d, sizeof(T) * (size_t)n); d = e, cap = c; }
    d[n++] = v;
  }
  int indexOf(T v) const { for (int i = 0; i < n; i++) if (d[i] == v) return i; return -1; }
  void removeAt(int i) { for (n--; i < n; i++) d[i] = d[i + 1]; }
  List copy() const { List l; l.d = n ? (T*)arena.take(sizeof(T) * (size_t)n) : nullptr, l.n = l.cap = n; if (n) std::memcpy((void*)l.d, (const void*)d, sizeof(T) * (size_t)n); return l; }
};

// ---- the splay tree
template <class K> struct Node { K key; Node *left = nullptr, *right = nullptr; };
template <class K, int (*compare)(K, K)> struct Tree {
  using N = Node<K>;
  N* root = nullptr;
  int size = 0;
  static N* node(K k) { N* n = make<N>(); n->key = k; return n; }
  static N* splay(K i, N* t) {
    N top{};
    N *l = &top, *r = &top;
    for (;;) {
      const int c = compare(i, t->key);
      if (c < 0) {
        if (!t->left) break;
        if (compare(i, t->left->key) < 0) { N* y = t->left; t->left = y->right, y->right = t, t = y; if (!t->left) break; }
        r->left = t, r = t, t = t->left;
      } else if (c > 0) {
        if (!t->right) break;
        if (compare(i, t->right->key) > 0) { N* y = t->right; t->right = y->left, y->left = t, t = y; if (!t->right) break; }
        l->right = t, l = t, t = t->right;
      } else break;
    }
    l->right = t->left, r->left = t->right, t->left = top.right, t->right = top.left;
    return t;
  }
  void insert(K i) {
    size++;
    N* n = node(i);
    if (root) {
      N* t = splay(i, root);
      if (compare(i, t->key) < 0) n->left = t->left, n->right = t, t->left = nullptr;
      else n->right = t->right, n->left = t, t->right = nullptr;
    }
    root = n;
  }
  N* add(K i) {
    N* n = node(i);
    if (!root) size++, root = n;
    N* t = splay(i, root);
    const int c = compare(i, t->key);
    if (c == 0) return root = t;
    if (c < 0) n->left = t->left, n->right = t, t->left = nullptr;
    else n->right = t->right, n->left = t, t->right = nullptr;
    size++;
    return root = n;
  }
  N* without(K i, N* t) {
    if (!t) return nullptr;
    t = splay(i, t);
    if (compare(i, t->key) != 0) return t;
    N* x;
    if (!t->left) x = t->right;
    else x = splay(i, t->left), x->right = t->right;
    size--;
    return x;
  }
  void remove(K i) { root = without(i, root); }
  bool pop(K& out) {
    N* n = root;
    if (!n) return false;
    while (n->left) n = n->left;
    const K k = n->key;
    root = splay(k, root), root = without(k, root), out = k;
    return true;
  }
  N* find(K i) {
    if (root) { root = splay(i, root); if (compare(i, root->key) != 0) return nullptr; }
    return root;
  }
  N* next(N* d) const {
    if (d->right) { N* s = d->right; while (s->left) s = s->left; return s; }
    N *r = root, *s = nullptr;
    while (r) { const int c = compare(d->key, r->key); if (c == 0) break; if (c < 0) s = r, r = r->left; else r = r->right; }
    return s;
  }
  N* prev(N* d) const {
    if (d->left) { N* p = d->left; while (p->right) p = p->right; return p; }
    N *r = root, *p = nullptr;
    while (r) { const int c = compare(d->key, r->key); if (c == 0) break; if (c < 0) r = r->left; else p = r, r = r->right; }
    return p;
  }
};

// ---- numbers
constexpr double EPS = 2.220446049250313e-16, EPS2 = EPS * EPS;
int near(double a, double b) {
  if (-EPS < a && a < EPS && -EPS < b && b < EPS) return 0;
  const double ab = a - b;
  if (ab * ab < EPS2 * a * b) return 0;
  return a < b ? -1 : 1;
}
int plain2(double a, double b) { return a > b ? 1 : a < b ? -1 : 0; }
struct Rounder {
  Tree<double, plain2> tree;
  void reset() { tree = {}; round(0); }
  double round(double c) {
    Node<double>*n = tree.add(c), *p = tree.prev(n);
    if (p && near(n->key, p->key) == 0) { tree.remove(c); return p->key; }
    Node<double>* q = tree.next(n);
    if (q && near(n->key, q->key) == 0) { tree.remove(c); return q->key; }
    return c;
  }
};
struct XY { double x, y; };
struct Rect { XY ll, ur; };
double cross(XY a, XY b) { return a.x * b.y - a.y * b.x; }
double dot(XY a, XY b) { return a.x * b.x + a.y * b.y; }
double lengthOf(XY v) { return std::sqrt(dot(v, v)); }

/** Which side of a line a point is on, to the last bit (robust-predicates 3, after Shewchuk). */
constexpr double U_ = 1.1102230246251565e-16, SPLIT = 134217729;
int sumOf(int elen, const double* e, int flen, const double* f, double* h) {
  double Q, Qnew, hh, bv, en = e[0], fn = f[0];
  int ei = 0, fi = 0, hi = 0;
  if ((fn > en) == (fn > -en)) Q = en, en = e[++ei]; else Q = fn, fn = f[++fi];
  if (ei < elen && fi < flen) {
    if ((fn > en) == (fn > -en)) Qnew = en + Q, hh = Q - (Qnew - en), en = e[++ei]; else Qnew = fn + Q, hh = Q - (Qnew - fn), fn = f[++fi];
    Q = Qnew;
    if (hh != 0) h[hi++] = hh;
    while (ei < elen && fi < flen) {
      if ((fn > en) == (fn > -en)) Qnew = Q + en, bv = Qnew - Q, hh = Q - (Qnew - bv) + (en - bv), en = e[++ei];
      else Qnew = Q + fn, bv = Qnew - Q, hh = Q - (Qnew - bv) + (fn - bv), fn = f[++fi];
      Q = Qnew;
      if (hh != 0) h[hi++] = hh;
    }
  }
  while (ei < elen) { Qnew = Q + en, bv = Qnew - Q, hh = Q - (Qnew - bv) + (en - bv), en = e[++ei], Q = Qnew; if (hh != 0) h[hi++] = hh; }
  while (fi < flen) { Qnew = Q + fn, bv = Qnew - Q, hh = Q - (Qnew - bv) + (fn - bv), fn = f[++fi], Q = Qnew; if (hh != 0) h[hi++] = hh; }
  if (Q != 0 || hi == 0) h[hi++] = Q;
  return hi;
}
/** `a * b - c * d` as four numbers that add up to it without a rounding. */
void apart(double a, double b, double c, double d, double* o) {
  double s1 = a * b, k = SPLIT * a, ah = k - (k - a), al = a - ah;
  k = SPLIT * b;
  double bh = k - (k - b), bl = b - bh;
  const double s0 = al * bl - (s1 - ah * bh - al * bh - ah * bl), t1 = c * d;
  k = SPLIT * c, ah = k - (k - c), al = c - ah, k = SPLIT * d, bh = k - (k - d), bl = d - bh;
  const double t0 = al * bl - (t1 - ah * bh - al * bh - ah * bl);
  double i = s0 - t0, bv = s0 - i;
  o[0] = s0 - (i + bv) + (bv - t0);
  const double j = s1 + i;
  bv = j - s1;
  const double z = s1 - (j - bv) + (i - bv);
  i = z - t1, bv = z - i;
  o[1] = z - (i + bv) + (bv - t1);
  const double u3 = j + i;
  bv = u3 - j;
  o[2] = j - (u3 - bv) + (i - bv), o[3] = u3;
}
double orientSlow(double ax, double ay, double bx, double by, double cx, double cy, double detsum) {
  double B[5] = {}, C1[9] = {}, C2[13] = {}, D[17] = {}, u[5] = {};
  const double acx = ax - cx, bcx = bx - cx, acy = ay - cy, bcy = by - cy;
  apart(acx, bcy, acy, bcx, B);
  double det = B[0];
  for (int i = 1; i < 4; i++) det += B[i];
  double err = (2 + 12 * U_) * U_ * detsum;
  if (det >= err || -det >= err) return det;
  double bv = ax - acx;
  const double acxt = ax - (acx + bv) + (bv - cx);
  bv = bx - bcx;
  const double bcxt = bx - (bcx + bv) + (bv - cx);
  bv = ay - acy;
  const double acyt = ay - (acy + bv) + (bv - cy);
  bv = by - bcy;
  const double bcyt = by - (bcy + bv) + (bv - cy);
  if (acxt == 0 && acyt == 0 && bcxt == 0 && bcyt == 0) return det;
  err = (9 + 64 * U_) * U_ * U_ * detsum + (3 + 8 * U_) * U_ * std::fabs(det);
  det += (acx * bcyt + bcy * acxt) - (acy * bcxt + bcx * acyt);
  if (det >= err || -det >= err) return det;
  apart(acxt, bcy, acyt, bcx, u);
  const int n1 = sumOf(4, B, 4, u, C1);
  apart(acx, bcyt, acy, bcxt, u);
  const int n2 = sumOf(n1, C1, 4, u, C2);
  apart(acxt, bcyt, acyt, bcxt, u);
  return D[sumOf(n2, C2, 4, u, D) - 1];
}
double orient(double ax, double ay, double bx, double by, double cx, double cy) {
  const double l = (ay - cy) * (bx - cx), r = (ax - cx) * (by - cy), det = l - r, sum = std::fabs(l + r);
  if (std::fabs(det) >= (3 + 16 * U_) * U_ * sum) return det;
  return -orientSlow(ax, ay, bx, by, cx, cy, sum);
}

// ---- what a run is made of
struct Event; struct Segment; struct RingIn; struct PolyIn; struct MultiIn; struct RingOut; struct PolyOut;
struct Point : XY { List<Event*> events; };
struct Event {
  Point* point;
  Segment* segment = nullptr;
  Event *other = nullptr, *consumedBy = nullptr;
  bool left;
};
struct State { List<RingIn*> rings; List<double> windings; List<MultiIn*> multi; };
struct Segment {
  double id;
  Event *l, *r;
  List<RingIn*> rings;
  List<double> windings;
  bool emptied = false;
  int8_t result = -1, prevKnown = 0;
  Segment *consumedBy = nullptr, *prev = nullptr, *prevIn = nullptr;
  RingOut* ringOut = nullptr;
  State *before = nullptr, *after = nullptr;
};
struct RingIn { PolyIn* poly; bool exterior; List<Segment*> segments; Rect box; };
struct PolyIn { MultiIn* multi; RingIn* exterior; List<RingIn*> interiors; Rect box; };
struct MultiIn { bool subject; List<PolyIn*> polys; Rect box; };
struct RingOut { List<Event*> events; PolyOut* poly = nullptr; int8_t exterior = -1; bool known = false; RingOut* around = nullptr; };
struct PolyOut { RingOut* exterior; List<RingOut*> interiors; };

struct Run {
  Rounder rx, ry;
  Clip type;
  int multis;
  double ids;
};
EACH_THREAD Run run;
[[noreturn]] void broken(const char* why) { fail(why); std::abort(); }

bool inBox(const Rect& b, XY p) { return b.ll.x <= p.x && p.x <= b.ur.x && b.ll.y <= p.y && p.y <= b.ur.y; }
bool overlap(const Rect& a, const Rect& b, Rect& o) {
  if (b.ur.x < a.ll.x || a.ur.x < b.ll.x || b.ur.y < a.ll.y || a.ur.y < b.ll.y) return false;
  o.ll.x = a.ll.x < b.ll.x ? b.ll.x : a.ll.x, o.ur.x = a.ur.x < b.ur.x ? a.ur.x : b.ur.x;
  o.ll.y = a.ll.y < b.ll.y ? b.ll.y : a.ll.y, o.ur.y = a.ur.y < b.ur.y ? a.ur.y : b.ur.y;
  return true;
}
void widen(Rect& a, const Rect& b) {
  if (b.ll.x < a.ll.x) a.ll.x = b.ll.x;
  if (b.ll.y < a.ll.y) a.ll.y = b.ll.y;
  if (b.ur.x > a.ur.x) a.ur.x = b.ur.x;
  if (b.ur.y > a.ur.y) a.ur.y = b.ur.y;
}
Point* pointAt(double x, double y) { Point* p = make<Point>(); p->x = run.rx.round(x), p->y = run.ry.round(y); return p; }
int angles(const Point* base, const Point* a, const Point* b) { const double r = orient(base->x, base->y, a->x, a->y, b->x, b->y); return r > 0 ? -1 : r < 0 ? 1 : 0; }
int comparePoints(const Point* a, const Point* b) { return a->x < b->x ? -1 : a->x > b->x ? 1 : a->y < b->y ? -1 : a->y > b->y ? 1 : 0; }

// ---- segments
Rect boxOf(const Segment* s) { const double a = s->l->point->y, b = s->r->point->y; return {{s->l->point->x, a < b ? a : b}, {s->r->point->x, a > b ? a : b}}; }
XY vectorOf(const Segment* s) { return {s->r->point->x - s->l->point->x, s->r->point->y - s->l->point->y}; }
bool isEnd(const Segment* s, const Point* p) { return (p->x == s->l->point->x && p->y == s->l->point->y) || (p->x == s->r->point->x && p->y == s->r->point->y); }
int comparePoint(const Segment* s, const Point* p) {
  if (isEnd(s, p)) return 0;
  const Point *l = s->l->point, *r = s->r->point;
  const XY v = vectorOf(s);
  if (l->x == r->x) return p->x == l->x ? 0 : p->x < l->x ? 1 : -1;
  const double yd = (p->y - l->y) / v.y;
  if (p->x == l->x + yd * v.x) return 0;
  const double xd = (p->x - l->x) / v.x, y = l->y + xd * v.y;
  return p->y == y ? 0 : p->y < y ? -1 : 1;
}
int compareSegments(Segment* a, Segment* b) {
  const double alx = a->l->point->x, blx = b->l->point->x, arx = a->r->point->x, brx = b->r->point->x;
  if (brx < alx) return 1;
  if (arx < blx) return -1;
  const double aly = a->l->point->y, bly = b->l->point->y, ary = a->r->point->y, bry = b->r->point->y;
  if (alx < blx) {
    if (bly < aly && bly < ary) return 1;
    if (bly > aly && bly > ary) return -1;
    const int c = comparePoint(a, b->l->point);
    if (c) return c < 0 ? 1 : -1;
    const int d = comparePoint(b, a->r->point);
    return d ? d : -1;
  }
  if (alx > blx) {
    if (aly < bly && aly < bry) return -1;
    if (aly > bly && aly > bry) return 1;
    const int c = comparePoint(b, a->l->point);
    if (c) return c;
    const int d = comparePoint(a, b->r->point);
    return d < 0 ? 1 : d > 0 ? -1 : 1;
  }
  if (aly < bly) return -1;
  if (aly > bly) return 1;
  if (arx < brx) { const int c = comparePoint(b, a->r->point); if (c) return c; }
  if (arx > brx) { const int c = comparePoint(a, b->r->point); if (c) return c < 0 ? 1 : -1; }
  if (arx != brx) {
    const double ay = ary - aly, ax = arx - alx, by = bry - bly, bx = brx - blx;
    if (ay > ax && by < bx) return 1;
    if (ay < ax && by > bx) return -1;
  }
  if (arx > brx) return 1;
  if (arx < brx) return -1;
  if (ary < bry) return -1;
  if (ary > bry) return 1;
  return a->id < b->id ? -1 : a->id > b->id ? 1 : 0;
}
void consume(Segment* a, Segment* b) {
  while (a->consumedBy) a = a->consumedBy;
  while (b->consumedBy) b = b->consumedBy;
  const int c = compareSegments(a, b);
  if (c == 0) return;
  if (c > 0) { Segment* t = a; a = b, b = t; }
  if (a->prev == b) { Segment* t = a; a = b, b = t; }
  if (b->emptied) broken("Cannot read properties of null (reading 'length')");
  for (int i = 0; i < b->rings.n; i++) {
    const int at = a->rings.indexOf(b->rings[i]);
    if (at < 0) a->rings.push(b->rings[i]), a->windings.push(b->windings[i]);
    else a->windings[at] += b->windings[i];
  }
  b->emptied = true, b->consumedBy = a, b->l->consumedBy = a->l, b->r->consumedBy = a->r;
}
void checkForConsuming(Event* e) {
  const int n = e->point->events.n;
  for (int i = 0; i < n; i++) {
    Event* a = e->point->events[i];
    if (a->segment->consumedBy) continue;
    for (int j = i + 1; j < n; j++) {
      Event* b = e->point->events[j];
      if (b->consumedBy || a->other->point != b->other->point) continue;
      consume(a->segment, b->segment);
    }
  }
}
int compareEvents(Event* a, Event* b) {
  const int c = comparePoints(a->point, b->point);
  if (c) return c;
  if (a->point != b->point) {  // (the same place, and not yet the same point: they are linked)
    const List<Event*> theirs = b->point->events;
    for (int i = 0; i < theirs.n; i++) a->point->events.push(theirs[i]), theirs[i]->point = a->point;
    checkForConsuming(a);
  }
  if (a->left != b->left) return a->left ? 1 : -1;
  return compareSegments(a->segment, b->segment);
}
Event* event(Point* p, bool left) { Event* e = make<Event>(); e->point = p, e->left = left, p->events.push(e); return e; }
Segment* segment(Event* l, Event* r, List<RingIn*> rings, List<double> windings) {
  Segment* s = make<Segment>();
  s->id = ++run.ids, s->l = l, l->segment = s, l->other = r, s->r = r, r->segment = s, r->other = l, s->rings = rings, s->windings = windings;
  return s;
}
Segment* fromRing(Point* a, Point* b, RingIn* ring) {
  const int c = comparePoints(a, b);
  if (c == 0) broken("Tried to create degenerate segment");
  Event *l = event(c < 0 ? a : b, true), *r = event(c < 0 ? b : a, false);
  List<RingIn*> rings; List<double> windings;
  rings.push(ring), windings.push(c < 0 ? 1 : -1);
  return segment(l, r, rings, windings);
}
void swapEvents(Segment* s) {
  Event* t = s->r;
  s->r = s->l, s->l = t, s->l->left = true, s->r->left = false;
  for (int i = 0; i < s->windings.n; i++) s->windings[i] *= -1;
}
void split(Segment* s, Point* p, List<Event*>& out) {
  const bool linked = p->events.n > 0;
  Event *nl = event(p, true), *nr = event(p, false), *old = s->r;
  s->r = nr, nr->segment = s, nr->other = s->l, s->l->other = nr;
  out.push(nr), out.push(nl);
  if (s->emptied) broken("Cannot read properties of null (reading 'slice')");
  Segment* t = segment(nl, old, s->rings.copy(), s->windings.copy());
  if (comparePoints(t->l->point, t->r->point) > 0) swapEvents(t);
  if (comparePoints(s->l->point, s->r->point) > 0) swapEvents(s);
  if (linked) checkForConsuming(nl), checkForConsuming(nr);
}
bool crossing(XY p1, XY v1, XY p2, XY v2, XY& o) {
  const auto upright = [&](XY p, XY v, double x) { if (v.x == 0) return false; o = {x, p.y + v.y / v.x * (x - p.x)}; return true; };
  const auto level = [&](XY p, XY v, double y) { if (v.y == 0) return false; o = {p.x + v.x / v.y * (y - p.y), y}; return true; };
  if (v1.x == 0) return upright(p2, v2, p1.x);
  if (v2.x == 0) return upright(p1, v1, p2.x);
  if (v1.y == 0) return level(p2, v2, p1.y);
  if (v2.y == 0) return level(p1, v1, p2.y);
  const double k = cross(v1, v2);
  if (k == 0) return false;
  const XY e = {p2.x - p1.x, p2.y - p1.y};
  const double d1 = cross(e, v1) / k, d2 = cross(e, v2) / k;
  const double x1 = p1.x + d2 * v1.x, x2 = p2.x + d1 * v2.x, y1 = p1.y + d2 * v1.y, y2 = p2.y + d1 * v2.y;
  o = {(x1 + x2) / 2, (y1 + y2) / 2};
  return true;
}
Point* intersection(const Segment* s, const Segment* t) {
  const Rect a = boxOf(s), b = boxOf(t);
  Rect o;
  if (!overlap(a, b, o)) return nullptr;
  Point *tl = s->l->point, *tr = s->r->point, *ol = t->l->point, *or_ = t->r->point;
  const bool otherL = inBox(a, *ol) && comparePoint(s, ol) == 0, thisL = inBox(b, *tl) && comparePoint(t, tl) == 0;
  const bool otherR = inBox(a, *or_) && comparePoint(s, or_) == 0, thisR = inBox(b, *tr) && comparePoint(t, tr) == 0;
  if (thisL && otherL) return thisR && !otherR ? tr : !thisR && otherR ? or_ : nullptr;
  if (thisL) return otherR && tl->x == or_->x && tl->y == or_->y ? nullptr : tl;
  if (otherL) return thisR && tr->x == ol->x && tr->y == ol->y ? nullptr : ol;
  if (thisR && otherR) return nullptr;
  if (thisR) return tr;
  if (otherR) return or_;
  XY p;
  if (!crossing(*tl, vectorOf(s), *ol, vectorOf(t), p) || !inBox(o, p)) return nullptr;
  return pointAt(p.x, p.y);
}
State* afterState(Segment* s);
State* beforeState(Segment* s) {
  if (!s->before) s->before = s->prev ? afterState(s->prev->consumedBy ? s->prev->consumedBy : s->prev) : make<State>();
  return s->before;
}
State* afterState(Segment* s) {
  mindStack();
  if (s->after) return s->after;
  const State* b = beforeState(s);
  State* a = make<State>();
  a->rings = b->rings.copy(), a->windings = b->windings.copy(), s->after = a;
  if (s->emptied) broken("Cannot read properties of null (reading 'length')");
  for (int i = 0; i < s->rings.n; i++) {
    const int at = a->rings.indexOf(s->rings[i]);
    if (at < 0) a->rings.push(s->rings[i]), a->windings.push(s->windings[i]);
    else a->windings[at] += s->windings[i];
  }
  List<PolyIn*> polys, except;
  for (int i = 0; i < a->rings.n; i++) {
    if (a->windings[i] == 0) continue;
    const RingIn* r = a->rings[i];
    if (except.indexOf(r->poly) >= 0) continue;
    if (r->exterior) polys.push(r->poly);
    else { except.push(r->poly); const int at = polys.indexOf(r->poly); if (at >= 0) polys.removeAt(at); }
  }
  for (int i = 0; i < polys.n; i++) if (a->multi.indexOf(polys[i]->multi) < 0) a->multi.push(polys[i]->multi);
  return a;
}
bool inResult(Segment* s) {
  if (s->consumedBy) return false;
  if (s->result >= 0) return s->result;
  const List<MultiIn*> b = beforeState(s)->multi, a = afterState(s)->multi;
  const auto subject = [](const List<MultiIn*>& m) { return m.n == 1 && m[0]->subject; };
  bool in = false;
  switch (run.type) {
    case UNION: in = (b.n == 0) != (a.n == 0); break;
    case INTERSECTION: { const int least = b.n < a.n ? b.n : a.n, most = b.n < a.n ? a.n : b.n; in = most == run.multis && least < most; break; }
    case XOR: in = std::abs(b.n - a.n) % 2 == 1; break;
    case DIFFERENCE: in = subject(b) != subject(a); break;
  }
  s->result = in;
  return in;
}
Segment* prevInResult(Segment* s) {
  mindStack();
  if (!s->prevKnown) s->prevIn = !s->prev ? nullptr : inResult(s->prev) ? s->prev : prevInResult(s->prev), s->prevKnown = 1;
  return s->prevIn;
}

// ---- the sweep
using Queue = Tree<Event*, compareEvents>;
struct Sweep {
  Queue& queue;
  Tree<Segment*, compareSegments> tree;
  List<Segment*> segments;
  void splitSafely(Segment* s, Point* p, List<Event*>& out) {
    tree.remove(s);
    Event* r = s->r;
    queue.remove(r);
    split(s, p, out);
    out.push(r);
    if (!s->consumedBy) tree.add(s);
  }
  void process(Event* e, List<Event*>& out) {
    Segment* s = e->segment;
    if (e->consumedBy) { if (e->left) queue.remove(e->other); else tree.remove(s); return; }
    Node<Segment*>* n = e->left ? tree.add(s) : tree.find(s);
    if (!n) broken("Unable to find segment in SweepLine tree.");
    Node<Segment*>*p = n, *q = n;
    do p = tree.prev(p); while (p && p->key->consumedBy);
    do q = tree.next(q); while (q && q->key->consumedBy);
    Segment *prev = p ? p->key : nullptr, *next = q ? q->key : nullptr;
    if (e->left) {
      Point *byPrev = nullptr, *byNext = nullptr;
      if (prev) if (Point* at = intersection(prev, s)) { if (!isEnd(s, at)) byPrev = at; if (!isEnd(prev, at)) splitSafely(prev, at, out); }
      if (next) if (Point* at = intersection(next, s)) { if (!isEnd(s, at)) byNext = at; if (!isEnd(next, at)) splitSafely(next, at, out); }
      if (byPrev || byNext) {
        Point* at = !byPrev ? byNext : !byNext ? byPrev : comparePoints(byPrev, byNext) <= 0 ? byPrev : byNext;
        queue.remove(s->r);
        out.push(s->r);
        split(s, at, out);
      }
      if (out.n > 0) tree.remove(s), out.push(e);
      else segments.push(s), s->prev = prev;
    } else {
      if (prev && next) if (Point* at = intersection(prev, next)) { if (!isEnd(prev, at)) splitSafely(prev, at, out); if (!isEnd(next, at)) splitSafely(next, at, out); }
      tree.remove(s);
    }
  }
};

// ---- what comes in
bool isList(V v) { return is(v, ARR); }
const char NOT[] = "Input geometry is not a valid Polygon or MultiPolygon";
XY pairOf(V p) {
  if (nullish(p)) broken("Cannot read properties of undefined (reading '0')");
  const V x = isList(p) ? idx(p, 0) : U, y = isList(p) ? idx(p, 1) : U;
  if (!isNum(x) || !isNum(y)) broken(NOT);
  return {rawNum(x), rawNum(y)};
}
RingIn* ringIn(V g, PolyIn* poly, bool exterior) {
  if (!isList(g) || arr(g)->len == 0) broken(NOT);
  RingIn* r = make<RingIn>();
  r->poly = poly, r->exterior = exterior;
  const XY f = pairOf(idx(g, 0));
  Point *first = pointAt(f.x, f.y), *prev = first;
  r->box = {*first, *first};
  for (uint32_t i = 1; i < arr(g)->len; i++) {
    const XY c = pairOf(arr(g)->d[i]);
    Point* p = pointAt(c.x, c.y);
    if (p->x == prev->x && p->y == prev->y) continue;
    r->segments.push(fromRing(prev, p, r));
    widen(r->box, {*p, *p});
    prev = p;
  }
  if (first->x != prev->x || first->y != prev->y) r->segments.push(fromRing(prev, first, r));
  return r;
}
PolyIn* polyIn(V g, MultiIn* multi) {
  if (!isList(g)) broken(NOT);
  PolyIn* p = make<PolyIn>();
  p->multi = multi, p->exterior = ringIn(arr(g)->len ? idx(g, 0) : U, p, true), p->box = p->exterior->box;
  for (uint32_t i = 1; i < arr(g)->len; i++) { RingIn* r = ringIn(arr(g)->d[i], p, false); widen(p->box, r->box); p->interiors.push(r); }
  return p;
}
MultiIn* multiIn(V g, bool subject) {
  if (!isList(g)) broken(NOT);
  MultiIn* m = make<MultiIn>();
  m->subject = subject, m->box = {{HUGE_VAL, HUGE_VAL}, {-HUGE_VAL, -HUGE_VAL}};
  const V a = arr(g)->len ? idx(g, 0) : U, b = isList(a) && arr(a)->len ? idx(a, 0) : U, c = isList(b) && arr(b)->len ? idx(b, 0) : U;
  const bool one = isNum(c);  // (a polygon by itself)
  const uint32_t n = one ? 1 : arr(g)->len;
  for (uint32_t i = 0; i < n; i++) { PolyIn* p = polyIn(one ? g : arr(g)->d[i], m); widen(m->box, p->box); m->polys.push(p); }
  return m;
}

// ---- what goes out
struct Angle { double sine, cosine; };
Angle angleOf(const Point* at, const Point* base, const Point* to) {
  const XY b = {base->x - at->x, base->y - at->y}, a = {to->x - at->x, to->y - at->y};
  return {cross(a, b) / lengthOf(a) / lengthOf(b), dot(a, b) / lengthOf(a) / lengthOf(b)};
}
int compareAngles(const Angle& a, const Angle& b) {
  if (a.sine >= 0 && b.sine >= 0) return a.cosine < b.cosine ? 1 : a.cosine > b.cosine ? -1 : 0;
  if (a.sine < 0 && b.sine < 0) return a.cosine < b.cosine ? -1 : a.cosine > b.cosine ? 1 : 0;
  return b.sine < a.sine ? -1 : b.sine > a.sine ? 1 : 0;
}
/** The first of them once sorted, and sorted as V8 sorts a short list, should the angles ever contradict one another. */
Event* leftmost(const List<Event*>& l, const Point* at, const Point* base) {
  struct Way { Event* e; Angle a; };
  List<Way> w;
  for (int i = 0; i < l.n; i++) w.push({l[i], angleOf(at, base, l[i]->other->point)});
  const auto cmp = [](const Way& a, const Way& b) { return compareAngles(a.a, b.a); };
  int run = 2;
  const bool down = cmp(w[1], w[0]) < 0;
  for (; run < w.n; run++) if (down ? cmp(w[run], w[run - 1]) >= 0 : cmp(w[run], w[run - 1]) < 0) break;
  if (down) for (int i = 0, j = run - 1; i < j; i++, j--) { const Way t = w[i]; w[i] = w[j], w[j] = t; }
  for (int i = run; i < w.n; i++) {
    const Way v = w[i];
    int lo = 0, hi = i;
    while (lo < hi) { const int m = lo + ((hi - lo) >> 1); if (cmp(v, w[m]) < 0) hi = m; else lo = m + 1; }
    for (int k = i; k > lo; k--) w[k] = w[k - 1];
    w[lo] = v;
  }
  return w[0].e;
}
RingOut* ringOut(const List<Event*>& events) {
  RingOut* r = make<RingOut>();
  r->events = events;
  for (int i = 0; i < events.n; i++) events[i]->segment->ringOut = r;
  return r;
}
void ringsOf(const List<Segment*>& all, List<RingOut*>& out) {
  struct Met { int index; Point* point; };
  for (int i = 0; i < all.n; i++) {
    Segment* s = all[i];
    if (!inResult(s) || s->ringOut) continue;
    Event *prev = nullptr, *e = s->l, *next = s->r;
    List<Event*> events;
    events.push(e);
    const Point* start = e->point;
    List<Met> met;
    for (;;) {
      prev = e, e = next, events.push(e);
      if (e->point == start) break;
      for (;;) {
        List<Event*> ways;
        for (int j = 0; j < e->point->events.n; j++) { Event* o = e->point->events[j]; if (o != e && !o->segment->ringOut && inResult(o->segment)) ways.push(o); }
        if (ways.n == 0) broken("Unable to complete output ring");
        if (ways.n == 1) { next = ways[0]->other; break; }
        int at = -1;
        for (int j = 0; j < met.n; j++) if (met[j].point == e->point) { at = j; break; }
        if (at >= 0) {
          const int from = met[at].index;
          met.n = at;
          List<Event*> loop;
          for (int j = events.n - 1; j >= from; j--) loop.push(events[j]);
          loop.push(events[from]->other);
          events.n = from;
          out.push(ringOut(loop));
          continue;
        }
        met.push({events.n, e->point});
        next = leftmost(ways, e->point, prev->point)->other;
        break;
      }
    }
    out.push(ringOut(events));
  }
}
RingOut* enclosing(RingOut* r);
bool isExterior(RingOut* r) {
  mindStack();  // (rings that lie round one another go round in circles here)
  if (r->exterior < 0) { RingOut* e = enclosing(r); const bool x = e ? !isExterior(e) : true; r->exterior = x; }
  return r->exterior;
}
RingOut* findEnclosing(RingOut* r) {
  Event* first = r->events[0];
  for (int i = 1; i < r->events.n; i++) if (compareEvents(first, r->events[i]) > 0) first = r->events[i];
  Segment *p = prevInResult(first->segment), *pp = p ? prevInResult(p) : nullptr;
  for (;;) {
    if (!p) return nullptr;
    if (!pp) return p->ringOut;
    if (!pp->ringOut || !p->ringOut) broken("Cannot read properties of undefined (reading 'enclosingRing')");
    if (pp->ringOut != p->ringOut) return enclosing(pp->ringOut) != p->ringOut ? p->ringOut : enclosing(p->ringOut);
    p = prevInResult(pp), pp = p ? prevInResult(p) : nullptr;
  }
}
RingOut* enclosing(RingOut* r) {
  mindStack();
  if (!r->known) r->around = findEnclosing(r), r->known = true;
  return r->around;
}
/** A ring as the library has it; undefined where all of it lies on one line. */
V geomOf(RingOut* r) {
  const Point* prev = r->events[0]->point;
  List<const Point*> pts;
  pts.push(prev);
  for (int i = 1; i < r->events.n - 1; i++) {
    const Point *p = r->events[i]->point, *next = r->events[i + 1]->point;
    if (angles(p, prev, next) == 0) continue;
    pts.push(p), prev = p;
  }
  if (pts.n == 1) return U;
  if (angles(pts[0], prev, pts[1]) == 0) pts.removeAt(0);
  pts.push(pts[0]);
  const bool on = isExterior(r);
  const V out = ptr(newArr((uint32_t)pts.n));
  for (int i = 0; i < pts.n; i++) { const Point* p = pts[on ? i : pts.n - 1 - i]; push(out, {array({num(p->x), num(p->y)})}); }
  return out;
}
}  // namespace

V clip(Clip type, const V* geoms, int n) {
  arena.reset();
  run.type = type, run.ids = 0, run.rx.reset(), run.ry.reset();
  List<MultiIn*> multis;
  for (int i = 0; i < (n ? n : 1); i++) multis.push(multiIn(n ? geoms[i] : U, i == 0));
  run.multis = multis.n;
  Rect o;
  // (what cannot touch the first takes nothing from it; and where two of them cannot meet, nothing is shared by all)
  if (type == DIFFERENCE) for (int i = 1; i < multis.n;) { if (overlap(multis[i]->box, multis[0]->box, o)) i++; else multis.removeAt(i); }
  if (type == INTERSECTION) for (int i = 0; i < multis.n; i++) for (int j = i + 1; j < multis.n; j++) if (!overlap(multis[i]->box, multis[j]->box, o)) return array({});
  Queue queue;
  const auto enter = [&](const RingIn* r) { for (int i = 0; i < r->segments.n; i++) queue.insert(r->segments[i]->l), queue.insert(r->segments[i]->r); };
  // (every event is read off its segment before the first goes in: going in can part two, but never swaps them)
  for (int i = 0; i < multis.n; i++) for (int j = 0; j < multis[i]->polys.n; j++) { const PolyIn* p = multis[i]->polys[j]; enter(p->exterior); for (int k = 0; k < p->interiors.n; k++) enter(p->interiors[k]); }
  Sweep sweep{queue, {}, {}};
  int had = queue.size;
  Event* e;
  while (queue.pop(e)) {
    if (queue.size == had) broken("Unable to pop() SweepEvent from queue.");
    if (queue.size > 1000000 || sweep.segments.n > 1000000) broken("Infinite loop when passing sweep line over endpoints");
    List<Event*> more;
    sweep.process(e, more);
    for (int i = 0; i < more.n; i++) if (!more[i]->consumedBy) queue.insert(more[i]);
    had = queue.size;
  }
  List<RingOut*> rings;
  ringsOf(sweep.segments, rings);
  List<PolyOut*> polys;
  const auto poly = [&](RingOut* r) { PolyOut* p = make<PolyOut>(); p->exterior = r, r->poly = p, polys.push(p); };
  for (int i = 0; i < rings.n; i++) {
    RingOut* r = rings[i];
    if (r->poly) continue;
    if (isExterior(r)) { poly(r); continue; }
    RingOut* a = enclosing(r);
    if (!a->poly) poly(a);
    a->poly->interiors.push(r), r->poly = a->poly;
  }
  const V out = array({});
  for (int i = 0; i < polys.n; i++) {
    const V first = geomOf(polys[i]->exterior);
    if (isU(first)) continue;
    const V p = array({first});
    push(out, {p});
    for (int k = 0; k < polys[i]->interiors.n; k++) { const V hole = geomOf(polys[i]->interiors[k]); if (!isU(hole)) push(p, {hole}); }
  }
  return out;
}

V clipping() {
  const V all = newObject();
  {
    define(all, intern("union"), fnv([](Fn*, V, const V* a, int n) -> V { return clip(UNION, a, n); }, 1, {}));
    define(all, intern("intersection"), fnv([](Fn*, V, const V* a, int n) -> V { return clip(INTERSECTION, a, n); }, 1, {}));
    define(all, intern("xor"), fnv([](Fn*, V, const V* a, int n) -> V { return clip(XOR, a, n); }, 1, {}));
    define(all, intern("difference"), fnv([](Fn*, V, const V* a, int n) -> V { return clip(DIFFERENCE, a, n); }, 1, {}));
  }
  return all;
}
JS_END
