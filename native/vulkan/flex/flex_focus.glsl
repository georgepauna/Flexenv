/**
 * How soft a point is, for a lens that is sharp at `at` metres before the eye: 0 where it is sharp; over it towards what is far, where all that is far off comes to 1; under it for what is nearer, down to -2. `n` is what `nearAt` gives.
 * It is what a lens makes of a point of light: how wide a disc.
 */
float softOf(float n, float at) {
  if (flex.count.z > 0.0) n = n <= 0.0 ? 0.0 : 1.0 / max(flex.lens.y - (n - 1.0) * flex.count.z, 1e-3);
  return max(1.0 - at * n, -2.0);
}
