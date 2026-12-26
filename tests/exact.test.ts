// The land must be the same to the last digit on every machine of a game, so what decides it may use only arithmetic that
// the language promises. This reads the sources for anything that is each engine's own.
// reads: ../src
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as M from '../src/maths';
import { rng } from '../src/rng';

const root = join(__dirname, '../src'), drawn = ['three'];
const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? (drawn.includes(relative(root, p)) ? [] : files(p)) : p.endsWith('.ts') ? [p] : [];
});
const bare = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ').replace(/'(?:[^'\\\n]|\\.)*'/g, "''");

describe('exact arithmetic', () => {
  it('is all the core uses', () => {
    const bad: string[] = [];
    for (const f of files(root)) {
      const s = bare(readFileSync(f, 'utf8'));
      for (const m of s.matchAll(/Math\.(?!abs\b|floor\b|ceil\b|round\b|trunc\b|sign\b|min\b|max\b|sqrt\b|imul\b|fround\b|clz32\b)\w+|\*\*|\bDate\b|\bperformance\b/g)) bad.push(`${relative(root, f)}: ${m[0]}`);
    }
    expect(bad).toEqual([]);
  });
  it('imports no engine', () => {
    for (const f of files(root)) expect(/from\s+'three/.test(readFileSync(f, 'utf8')), relative(root, f)).toBe(false);
  });
  it('gives what Math gives, near enough', () => {
    const r = rng(1);
    for (let i = 0; i < 20000; i++) {
      const x = r.range(-1000, 1000), y = r.range(-50, 50), p = Math.exp(r.range(-30, 30)), q = r.range(-3, 3);
      expect(Math.abs(M.sin(x) - Math.sin(x))).toBeLessThan(1e-13);
      expect(Math.abs(M.cos(x) - Math.cos(x))).toBeLessThan(1e-13);
      expect(Math.abs(M.exp(y) / Math.exp(y) - 1)).toBeLessThan(1e-14);
      expect(Math.abs(M.log(p) - Math.log(p))).toBeLessThan(1e-13);
      expect(Math.abs(M.pow(p, q) / Math.pow(p, q) - 1)).toBeLessThan(1e-12);
      expect(Math.abs(M.atan2(y, x) - Math.atan2(y, x))).toBeLessThan(1e-13);
    }
  });
  it('keeps the ends', () => {
    expect([M.exp(0), M.log(1), M.pow(0, 2), M.pow(5, 0), M.sin(0), M.cos(0), M.atan2(0, 0), M.exp(1000), M.exp(-1000)]).toEqual([1, 0, 0, 1, 0, 1, 0, Infinity, 0]);
    expect(M.atan2(0, -1)).toBeCloseTo(Math.PI, 12);
    expect(M.log(5e-324)).toBeCloseTo(Math.log(5e-324), 6);
    expect(M.exp(-745)).toBe(0);
  });
});
