/** The least of a heap of numbers with a point to each. */
export class Heap {
  private f: number[] = [];
  private k: number[] = [];
  get size(): number {
    return this.f.length;
  }
  push(f: number, k: number): void {
    let i = this.f.length;
    this.f.push(f), this.k.push(k);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.f[p] <= f) break;
      (this.f[i] = this.f[p]), (this.k[i] = this.k[p]), (i = p);
    }
    (this.f[i] = f), (this.k[i] = k);
  }
  pop(): number {
    const top = this.k[0], f = this.f.pop()!, k = this.k.pop()!, n = this.f.length;
    if (!n) return top;
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= n) break;
      if (c + 1 < n && this.f[c + 1] < this.f[c]) c++;
      if (this.f[c] >= f) break;
      (this.f[i] = this.f[c]), (this.k[i] = this.k[c]), (i = c);
    }
    (this.f[i] = f), (this.k[i] = k);
    return top;
  }
}
