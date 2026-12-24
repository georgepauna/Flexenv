// What the finish reads its pictures by: how far off a point of the picture is, what lies there and which way it faces.
layout(set = 1, binding = 0) uniform mediump sampler2D pictureOf;
layout(set = 1, binding = 1) uniform highp sampler2D nearOf;
layout(set = 1, binding = 2) uniform mediump sampler2D inkOf;
/**
 * A number that goes evenly over the screen on anything flat, more for what is nearer and 0 where there is nothing: one over how far off a place is. By a camera without perspective it is that distance itself, turned round and measured by
 * `flex.count.z`; `partOf` is what a difference of two is to be divided by, to say the same of both.
 */
float nearAt(vec2 uv) { return textureLod(nearOf, uv, 0.0).r; }
float partOf(float n) { return flex.count.z > 0.0 ? 1.0 : n; }
/** Metres to it, as large as it is seen. */
float farOf(float n) { return flex.count.z > 0.0 ? flex.count.z : 1.0 / max(n, 1e-7); }
/** What is seen across and up at one metre; the picture's own up is down. */
#define SEEN vec2(flex.lens.z, -flex.lens.w)
/** In the camera's frame. */
vec3 seenAt(vec2 uv, float n) { vec2 p = (uv * 2.0 - 1.0) * SEEN; return flex.count.z > 0.0 ? vec3(p, (n - 1.0) * flex.count.z - flex.lens.y) : vec3(p, -1.0) / max(n, 1e-7); }
vec3 placeAt(vec2 uv, float n) { return flex.eye.xyz + transpose(mat3(flex.view)) * seenAt(uv, n); }
