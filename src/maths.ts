// Arithmetic that is the same everywhere. A land is made anew from its model on every machine of a game: a phone, a
// server, another player's browser. JavaScript only promises the same last digit for + - * / and Math.sqrt; what
// Math.sin, Math.exp and Math.pow give is each engine's own affair, and an eroded valley makes metres out of a last
// digit. So whatever decides the land uses the functions here, made of the exact operations alone, and never those of
// `Math` (`tests/exact.test.ts` reads the sources for it). What is only drawn (src/three) may use either.
export const PI = 3.141592653589793;
export const TAU = 6.283185307179586;

export const clamp = (v: number, lo = 0, hi = 1): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** 0 at `a`, 1 at `b`, level at both ends; `a` may be greater than `b`. */
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** The same with the bend level too at both ends, for ground whose shading must show no line. */
export const smoother = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
};
/** The lesser of two, rounded over `k` where they meet; `-smin(-a, -b, k)` is the greater. */
export const smin = (a: number, b: number, k: number): number => {
  if (k <= 0) return a < b ? a : b;
  const h = clamp(0.5 + (0.5 * (b - a)) / k);
  return b + (a - b) * h - k * h * (1 - h);
};
export const smax = (a: number, b: number, k: number): number => -smin(-a, -b, k);
/** The length of a vector: the exact square root, not `Math.hypot`, which is each engine's own. */
export const len = (x: number, y: number, z = 0): number => Math.sqrt(x * x + y * y + z * z);

// ---- sine and cosine -----------------------------------------------------------------------------------
const PIO2_HI = 1.5707963267341256, PIO2_LO = 6.077100506506192e-11;
const kSin = (x: number): number => {
  const z = x * x;
  return x + x * z * (-0.16666666666666632 + z * (0.00833333333332249 + z * (-0.0001984126982985795 + z * (2.7557313707070068e-6 + z * (-2.5050760253406863e-8 + z * 1.58969099521155e-10)))));
};
const kCos = (x: number): number => {
  const z = x * x;
  return 1 - 0.5 * z + z * z * (0.0416666666666666 + z * (-0.001388888888887411 + z * (2.480158728947673e-5 + z * (-2.7557314351390663e-7 + z * (2.087572321298175e-9 + z * -1.1359647557788195e-11)))));
};
export function sin(x: number): number {
  const n = Math.round(x / 1.5707963267948966), r = x - n * PIO2_HI - n * PIO2_LO, q = ((n % 4) + 4) % 4;
  return q === 0 ? kSin(r) : q === 1 ? kCos(r) : q === 2 ? -kSin(r) : -kCos(r);
}
export function cos(x: number): number {
  const n = Math.round(x / 1.5707963267948966), r = x - n * PIO2_HI - n * PIO2_LO, q = ((n % 4) + 4) % 4;
  return q === 0 ? kCos(r) : q === 1 ? -kSin(r) : q === 2 ? -kCos(r) : kSin(r);
}
export const tan = (x: number): number => sin(x) / cos(x);

// ---- exponent, logarithm, power --------------------------------------------------------------------------
const LN2 = 0.6931471805599453, LN2_HI = 0.6931471803691238, LN2_LO = 1.9082149292705877e-10;
const TWO = new Float64Array(2100);
for (let i = 0, v = 1; i <= 1023; i++, v *= 2) TWO[1074 + i] = v;
for (let i = 1, v = 0.5; i <= 1074; i++, v /= 2) TWO[1074 - i] = v;
export function exp(x: number): number {
  if (x > 709) return Infinity;
  if (x < -744) return 0;
  const k = Math.round(x / LN2), r = x - k * LN2_HI - k * LN2_LO;
  let s = 1;
  for (let i = 13; i > 0; i--) s = 1 + (r * s) / i;
  return s * TWO[1074 + k];
}
export function log(x: number): number {
  if (!(x > 0)) return x === 0 ? -Infinity : NaN;
  if (x === Infinity) return x;
  // the power of two just under it, found by halving the range
  let lo = -1074, hi = 1023;
  while (lo < hi) {
    const m = Math.ceil((lo + hi) / 2);
    TWO[1074 + m] <= x ? (lo = m) : (hi = m - 1);
  }
  let k = lo, m = x / TWO[1074 + k];
  if (m > 1.4142135623730951) (m /= 2), k++;
  const f = (m - 1) / (m + 1), z = f * f;
  let s = 0;
  for (let i = 19; i > 0; i -= 2) s = 1 / i + z * s;
  return k * LN2_HI + (2 * f * s + k * LN2_LO);
}
/** `x` to the power `y`, for `x` of 0 or more. */
export function pow(x: number, y: number): number {
  if (y === 0) return 1;
  if (y === 1) return x;
  if (y === 2) return x * x;
  if (y === 0.5) return Math.sqrt(x);
  return x <= 0 ? (x === 0 ? (y > 0 ? 0 : Infinity) : NaN) : exp(y * log(x));
}

// ---- angles ----------------------------------------------------------------------------------------------
export function atan(x: number): number {
  if (x < 0) return -atan(-x);
  if (x > 1) return PI / 2 - atan(1 / x);
  // twice halved, so that the series is short
  const a = x / (1 + Math.sqrt(1 + x * x)), b = a / (1 + Math.sqrt(1 + a * a)), z = b * b;
  let s = 0;
  for (let i = 23; i > 0; i -= 2) s = 1 / i - z * s;
  return 4 * b * s;
}
export function atan2(y: number, x: number): number {
  if (x === 0 && y === 0) return 0;
  if (Math.abs(x) >= Math.abs(y)) return atan(y / x) + (x < 0 ? (y >= 0 ? PI : -PI) : 0);
  return (y > 0 ? PI / 2 : -PI / 2) - atan(x / y);
}
export const asin = (x: number): number => atan2(x, Math.sqrt(Math.max(0, 1 - x * x)));
export const acos = (x: number): number => PI / 2 - asin(x);
