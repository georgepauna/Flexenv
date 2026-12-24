// The sort that V8 has for `Array.prototype.sort`, written again in C++ for this runtime. rt.h includes it, in its own
// namespace, where it needs it. V8's (third_party/v8/builtins/array-sort.tq) was made from CPython's
// (Objects/listobject.c), so both notices are kept. What is changed: it is C++, it sorts this runtime's lists, and
// what is undefined is taken out before it starts.
//
// ---- V8
// Copyright 2014, the V8 project authors. All rights reserved.
// Redistribution and use in source and binary forms, with or without
// modification, are permitted provided that the following conditions are
// met:
//
//     * Redistributions of source code must retain the above copyright
//       notice, this list of conditions and the following disclaimer.
//     * Redistributions in binary form must reproduce the above
//       copyright notice, this list of conditions and the following
//       disclaimer in the documentation and/or other materials provided
//       with the distribution.
//     * Neither the name of Google Inc. nor the names of its
//       contributors may be used to endorse or promote products derived
//       from this software without specific prior written permission.
//
// THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
// "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
// LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
// A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
// OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
// SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
// LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
// DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
// THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
// (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
// OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
//
// ---- CPython
// PYTHON SOFTWARE FOUNDATION LICENSE VERSION 2
// --------------------------------------------
//
// 1. This LICENSE AGREEMENT is between the Python Software Foundation
// ("PSF"), and the Individual or Organization ("Licensee") accessing and
// otherwise using this software ("Python") in source or binary form and
// its associated documentation.
//
// 2. Subject to the terms and conditions of this License Agreement, PSF hereby
// grants Licensee a nonexclusive, royalty-free, world-wide license to reproduce,
// analyze, test, perform and/or display publicly, prepare derivative works,
// distribute, and otherwise use Python alone or in any derivative version,
// provided, however, that PSF's License Agreement and PSF's notice of copyright,
// i.e., "Copyright (c) 2001, 2002, 2003, 2004, 2005, 2006, 2007, 2008, 2009, 2010,
// 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023 Python Software Foundation;
// All Rights Reserved" are retained in Python alone or in any derivative version
// prepared by Licensee.
//
// 3. In the event Licensee prepares a derivative work that is based on
// or incorporates Python or any part thereof, and wants to make
// the derivative work available to others as provided herein, then
// Licensee hereby agrees to include in any such work a brief summary of
// the changes made to Python.
//
// 4. PSF is making Python available to Licensee on an "AS IS"
// basis.  PSF MAKES NO REPRESENTATIONS OR WARRANTIES, EXPRESS OR
// IMPLIED.  BY WAY OF EXAMPLE, BUT NOT LIMITATION, PSF MAKES NO AND
// DISCLAIMS ANY REPRESENTATION OR WARRANTY OF MERCHANTABILITY OR FITNESS
// FOR ANY PARTICULAR PURPOSE OR THAT THE USE OF PYTHON WILL NOT
// INFRINGE ANY THIRD PARTY RIGHTS.
//
// 5. PSF SHALL NOT BE LIABLE TO LICENSEE OR ANY OTHER USERS OF PYTHON
// FOR ANY INCIDENTAL, SPECIAL, OR CONSEQUENTIAL DAMAGES OR LOSS AS
// A RESULT OF MODIFYING, DISTRIBUTING, OR OTHERWISE USING PYTHON,
// OR ANY DERIVATIVE THEREOF, EVEN IF ADVISED OF THE POSSIBILITY THEREOF.
//
// 6. This License Agreement will automatically terminate upon a material
// breach of its terms and conditions.
//
// 7. Nothing in this License Agreement shall be deemed to create any
// relationship of agency, partnership, or joint venture between PSF and
// Licensee.  This License Agreement does not grant permission to use PSF
// trademarks or trade name in a trademark sense to endorse or promote
// products or services of Licensee, or any third party.
//
// 8. By copying, installing or otherwise using Python, Licensee
// agrees to be bound by the terms and conditions of this License
// Agreement.
#pragma once
/**
 * V8's own sort (a TimSort), comparison by comparison: where a comparator is a throw of dice, as in `sort(() => R() - 0.5)`,
 * what comes out depends on which two are compared when, and that must be the same here.
 */
template <class Fx> struct TimSort {
  V work, spare;  // (arrays, which the memory's keeper knows)
  Fx& cmp;
  int gallop = 7, runs = 0;
  struct Run { int base, len; } run[90];
  V* a() const { return ((Arr*)cell(work))->d; }
  V* t() const { return ((Arr*)cell(spare))->d; }
  int countRun(int lo, int hi) {
    if (lo + 1 == hi) return 1;
    int n = 2;
    const bool down = cmp(a()[lo + 1], a()[lo]) < 0;
    for (int i = lo + 2; i < hi; i++, n++) { const double o = cmp(a()[i], a()[i - 1]); if (down ? !(o < 0) : o < 0) break; }
    if (down) for (int i = lo, j = lo + n - 1; i < j; i++, j--) { const V v = a()[i]; a()[i] = a()[j], a()[j] = v; }
    return n;
  }
  void insertion(int lo, int start, int hi) {
    for (int i = start == lo ? start + 1 : start; i < hi; i++) {
      const V v = a()[i];
      int l = lo, r = i;
      while (l < r) { const int m = l + ((r - l) >> 1); if (cmp(v, a()[m]) < 0) r = m; else l = m + 1; }
      for (int k = i; k > l; k--) a()[k] = a()[k - 1];
      a()[l] = v;
    }
  }
  int gallopLeft(bool inSpare, V key, int base, int len, int hint) {
    const auto at = [&](int i) { return (inSpare ? t() : a())[i]; };
    int last = 0, ofs = 1;
    if (cmp(at(base + hint), key) < 0) {
      const int max = len - hint;
      while (ofs < max) { if (!(cmp(at(base + hint + ofs), key) < 0)) break; last = ofs, ofs = ofs * 2 + 1; }
      if (ofs > max) ofs = max;
      last += hint, ofs += hint;
    } else {
      const int max = hint + 1;
      while (ofs < max) { if (cmp(at(base + hint - ofs), key) < 0) break; last = ofs, ofs = ofs * 2 + 1; }
      if (ofs > max) ofs = max;
      const int k = last;
      last = hint - ofs, ofs = hint - k;
    }
    for (last++; last < ofs;) { const int m = last + ((ofs - last) >> 1); if (cmp(at(base + m), key) < 0) last = m + 1; else ofs = m; }
    return ofs;
  }
  int gallopRight(bool inSpare, V key, int base, int len, int hint) {
    const auto at = [&](int i) { return (inSpare ? t() : a())[i]; };
    int last = 0, ofs = 1;
    if (cmp(key, at(base + hint)) < 0) {
      const int max = hint + 1;
      while (ofs < max) { if (!(cmp(key, at(base + hint - ofs)) < 0)) break; last = ofs, ofs = ofs * 2 + 1; }
      if (ofs > max) ofs = max;
      const int k = last;
      last = hint - ofs, ofs = hint - k;
    } else {
      const int max = len - hint;
      while (ofs < max) { if (cmp(key, at(base + hint + ofs)) < 0) break; last = ofs, ofs = ofs * 2 + 1; }
      if (ofs > max) ofs = max;
      last += hint, ofs += hint;
    }
    for (last++; last < ofs;) { const int m = last + ((ofs - last) >> 1); if (cmp(key, at(base + m)) < 0) ofs = m; else last = m + 1; }
    return ofs;
  }
  void mergeLow(int A, int na, int B, int nb) {
    for (int i = 0; i < na; i++) t()[i] = a()[A + i];
    int d = A, ct = 0, cb = B;
    const auto rest = [&] { for (int i = 0; i < na; i++) a()[d + i] = t()[ct + i]; };
    const auto lastB = [&] { for (int i = 0; i < nb; i++) a()[d + i] = a()[cb + i]; a()[d + nb] = t()[ct]; };
    a()[d++] = a()[cb++];
    if (--nb == 0) return rest();
    if (na == 1) return lastB();
    int g = gallop;
    for (;;) {
      int wa = 0, wb = 0;
      for (;;) {
        if (cmp(a()[cb], t()[ct]) < 0) {
          a()[d++] = a()[cb++], ++wb, --nb, wa = 0;
          if (nb == 0) return rest();
          if (wb >= g) break;
        } else {
          a()[d++] = t()[ct++], ++wa, --na, wb = 0;
          if (na == 1) return lastB();
          if (wa >= g) break;
        }
      }
      ++g;
      for (bool first = true; wa >= 7 || wb >= 7 || first;) {
        first = false;
        g = g - 1 > 1 ? g - 1 : 1, gallop = g;
        wa = gallopRight(true, a()[cb], ct, na, 0);
        if (wa > 0) {
          for (int i = 0; i < wa; i++) a()[d + i] = t()[ct + i];
          d += wa, ct += wa, na -= wa;
          if (na == 1) return lastB();
          if (na == 0) return rest();
        }
        a()[d++] = a()[cb++];
        if (--nb == 0) return rest();
        wb = gallopLeft(false, t()[ct], cb, nb, 0);
        if (wb > 0) {
          for (int i = 0; i < wb; i++) a()[d + i] = a()[cb + i];
          d += wb, cb += wb, nb -= wb;
          if (nb == 0) return rest();
        }
        a()[d++] = t()[ct++];
        if (--na == 1) return lastB();
      }
      ++g, gallop = g;
    }
  }
  void mergeHigh(int A, int na, int B, int nb) {
    for (int i = 0; i < nb; i++) t()[i] = a()[B + i];
    int d = B + nb - 1, ct = nb - 1, ca = A + na - 1;
    const auto rest = [&] { for (int i = 0; i < nb; i++) a()[d - (nb - 1) + i] = t()[i]; };
    const auto lastA = [&] { d -= na, ca -= na; for (int i = na - 1; i >= 0; i--) a()[d + 1 + i] = a()[ca + 1 + i]; a()[d] = t()[ct]; };
    a()[d--] = a()[ca--];
    if (--na == 0) return rest();
    if (nb == 1) return lastA();
    int g = gallop;
    for (;;) {
      int wa = 0, wb = 0;
      for (;;) {
        if (cmp(t()[ct], a()[ca]) < 0) {
          a()[d--] = a()[ca--], ++wa, --na, wb = 0;
          if (na == 0) return rest();
          if (wa >= g) break;
        } else {
          a()[d--] = t()[ct--], ++wb, --nb, wa = 0;
          if (nb == 1) return lastA();
          if (wb >= g) break;
        }
      }
      ++g;
      for (bool first = true; wa >= 7 || wb >= 7 || first;) {
        first = false;
        g = g - 1 > 1 ? g - 1 : 1, gallop = g;
        int k = gallopRight(false, t()[ct], A, na, na - 1);
        wa = na - k;
        if (wa > 0) {
          d -= wa, ca -= wa;
          for (int i = wa - 1; i >= 0; i--) a()[d + 1 + i] = a()[ca + 1 + i];
          na -= wa;
          if (na == 0) return rest();
        }
        a()[d--] = t()[ct--];
        if (--nb == 1) return lastA();
        k = gallopLeft(true, a()[ca], 0, nb, nb - 1);
        wb = nb - k;
        if (wb > 0) {
          d -= wb, ct -= wb;
          for (int i = 0; i < wb; i++) a()[d + 1 + i] = t()[ct + 1 + i];
          nb -= wb;
          if (nb == 1) return lastA();
          if (nb == 0) return rest();
        }
        a()[d--] = a()[ca--];
        if (--na == 0) return rest();
      }
      ++g, gallop = g;
    }
  }
  void mergeAt(int i) {
    int A = run[i].base, na = run[i].len, B = run[i + 1].base, nb = run[i + 1].len;
    run[i].len = na + nb;
    if (i == runs - 3) run[i + 1] = run[i + 2];
    runs--;
    const int k = gallopRight(false, a()[B], A, na, 0);
    A += k, na -= k;
    if (na == 0) return;
    nb = gallopLeft(false, a()[A + na - 1], B, nb, nb - 1);
    if (nb == 0) return;
    if (na <= nb) mergeLow(A, na, B, nb); else mergeHigh(A, na, B, nb);
  }
  bool settled(int n) const { return n < 2 || run[n - 2].len > run[n - 1].len + run[n].len; }
  void sort(int n) {
    if (n < 2) return;
    int lo = 0, left = n, m = n, r = 0;
    while (m >= 64) r |= m & 1, m >>= 1;
    m += r;
    while (left) {
      int len = countRun(lo, lo + left);
      if (len < m) { const int force = m < left ? m : left; insertion(lo, lo + len, lo + force), len = force; }
      run[runs++] = {lo, len};
      while (runs > 1) {
        int k = runs - 2;
        if (!settled(k + 1) || !settled(k)) { if (run[k - 1].len < run[k + 1].len) --k; mergeAt(k); }
        else if (run[k].len <= run[k + 1].len) mergeAt(k);
        else break;
      }
      lo += len, left -= len;
    }
    while (runs > 1) { int k = runs - 2; if (k > 0 && run[k - 1].len < run[k + 1].len) --k; mergeAt(k); }
  }
};
