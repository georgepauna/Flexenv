// What is pressed into frost and snow and stays there: prints of feet and paws, and patches where somebody lay (`flexenv_marks.cpp`). The shape of the ground is not changed for them: a pixel of it asks
// what was pressed where it is, sees that as deep as it is, and is lit by how that lies.
/** A cell of the net that marks are found by, metres; how many heaps the cells are thrown on; how wide the picture is that tells of all of them. And how steep a mask may be told to be: all of its depth on the way over it so many times. */
export const CELL = 0.5, HEAPS = 1024, ACROSS = 128, STEEP = 16;
/**
 * `uMarks`, a picture of plain numbers: first for each heap where its marks begin and how many there are, then two points to a mark: where it lies and which way it points, as long as 1 / its side; which mask it has, how deep it is, whether it is mirrored.
 * `uPressed`: the masks: how deep, from a quarter over the ground, where it is heaped up at a rim, to 1; and how that slopes over the mask and along it.
 */
export const MARKS_GLSL = /* glsl */ `
ivec2 markAt(int i) { return ivec2(i & ${ACROSS - 1}, i / ${ACROSS}); }
ivec2 marksIn(vec2 p) { ivec2 c = ivec2(floor(p * ${(1 / CELL).toFixed(1)})); uint h = uint(c.x) * 73856093u ^ uint(c.y) * 19349663u; h ^= h >> 13; return ivec2(texelFetch(uMarks, markAt(int(h & ${HEAPS - 1}u)), 0).xy); }
/* from metres along x and z to the mask's own two ways */
mat2 maskOf(vec4 a, vec4 b) { return mat2(-a.w * b.z, a.z, a.z * b.z, a.w); }
/* how far down the ground is trodden there, for what stands on it: 0 to 1 */
float pressedAt(vec2 p) {
  float most = 0.0; ivec2 run = marksIn(p);
  for (int i = 0; i < run.y; i++) { vec4 a = texelFetch(uMarks, markAt(run.x + 2 * i), 0), b = texelFetch(uMarks, markAt(run.x + 2 * i + 1), 0); vec2 q = maskOf(a, b) * (p - a.xy); if (max(abs(q.x), abs(q.y)) < 0.5) most = max(most, textureLod(uPressed, vec3(q + 0.5, b.x), 3.0).r * 1.25 - 0.25); }
  return most;
}
/* deep: 0 to 1, and less than 0 where it is heaped up; most: metres that 1 is; pit: how much of the sun its walls keep off; way: what is added to the way the ground faces */
struct Mark { float deep; float most; float pit; vec3 way; };
/* room: how deep anything can be pressed in here; px, py: a point of the screen on the ground */
Mark markedAt(vec3 at, vec3 face, vec3 eye, vec3 sun, float room, vec2 px, vec2 py) {
  Mark m = Mark(0.0, 0.0, 0.0, vec3(0.0)); ivec2 run = marksIn(at.xz); float best = 0.0;
  if (run.y == 0) return m;
  vec2 look = (eye / max(dot(eye, face), 0.3) - face).xz, to = (sun / max(dot(sun, face), 0.12) - face).xz;
  for (int i = 0; i < run.y; i++) {
    vec4 a = texelFetch(uMarks, markAt(run.x + 2 * i), 0), b = texelFetch(uMarks, markAt(run.x + 2 * i + 1), 0); mat2 t = maskOf(a, b); vec2 q = t * (at.xz - a.xy);
    if (max(abs(q.x), abs(q.y)) >= 0.5) continue;
    float most = min(b.y, room); vec2 gx = t * px, gy = t * py, past = t * look * most; q += 0.5;
    // (what lies deeper is seen past where its rim is: one looks along until that is under the ground there)
    float h = textureGrad(uPressed, vec3(q, b.x), gx, gy).r * 1.25 - 0.25, on = 0.0;
    if (h > 0.0) for (int k = 1; k <= 7; k++) {
      float to_ = float(k) / 7.0, was = h - on; h = textureGrad(uPressed, vec3(q - past * to_, b.x), gx, gy).r * 1.25 - 0.25;
      if (h <= to_) { on += (to_ - on) * was / max(was + to_ - h, 1e-4); break; }
      on = to_;
    }
    q -= past * on;
    vec3 c = textureGrad(uPressed, vec3(q, b.x), gx, gy).rgb; h = c.r * 1.25 - 0.25;
    float much = max(h, -0.5 * h) * most; if (much <= best) continue;
    best = much; vec2 s = (c.gb * 2.0079 - 1.0079) * ${STEEP.toFixed(1)} * most, up = t * to * most * max(h, 0.0);
    float over = max(h * 0.7 - textureGrad(uPressed, vec3(q + up * 0.3, b.x), gx, gy).r * 1.25, h * 0.25 - textureGrad(uPressed, vec3(q + up * 0.75, b.x), gx, gy).r * 1.25) + 0.25;
    m = Mark(h, most, smoothstep(0.02, 0.16, over), vec3(dot(s, t[0]), 0.0, dot(s, t[1])));
  }
  return m;
}
`;
