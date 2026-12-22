// How each look draws water, as the `main` of a shader: as it is, as a painter lays it, as a cartoon has it; and what is thick, lava and
// tar, for all of them. The steps they have in common come first. What they call and the light they reckon with is in `liquid.ts`.

/** What stands by the water, looked for in the picture that is drawn already. */
const MIRRORED = /* glsl */ `
/* what stands by the water in the scene that is drawn: along the ray, step by step, each longer than the last; with how sure it is */
vec4 mirrored(vec3 from, vec3 way) {
  vec3 a = (viewMatrix * vec4(from, 1.0)).xyz, d = mat3(viewMatrix) * way; float start = speck(gl_FragCoord.xy), far = length(a), t = 0.15 + 0.012 * far, last = 0.0; t *= 1.0 + 0.3 * start;
  for (int i = 0; i < 30; i++) {
    vec3 q = a + d * t; if (q.z > -0.05) break;
    vec4 c = uClip * vec4(q, 1.0); vec2 uv = c.xy / c.w * 0.5 + 0.5; if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
    float gap = -q.z - seenFar(uv);
    if (gap > 0.0 && gap < 0.6 + (t - last) * 1.6) {
      float lo = last, hi = t; for (int k = 0; k < 5; k++) { float m = 0.5 * (lo + hi); q = a + d * m; c = uClip * vec4(q, 1.0); uv = c.xy / c.w * 0.5 + 0.5; if (-q.z > seenFar(uv)) hi = m; else lo = m; }
      vec2 e = smoothstep(vec2(0.0), vec2(0.07), uv) * smoothstep(vec2(1.0), vec2(0.93), uv); return vec4(textureLod(uSeenColor, uv, 0.0).rgb, e.x * smoothstep(1.0, 0.9, uv.y) * smoothstep(0.0, 0.03, uv.y));
    }
    last = t; t *= 1.3;
  }
  return vec4(0.0);
}`;
/** The steps the shaders of water have in common, each a piece of their `main`: its shape, its foam, the way it is turned and the light on it, and all of it as seen from below. */
const SHAPE = /* glsl */ `
  vec2 p = vPlace.xz, px = dFdx(p), pz = dFdy(p), run = vFlow.xy; float lx = length(px), lz = length(pz), wide = sqrt(lx * lz), fine = max(min(lx, lz), max(lx, lz) * 0.12), far = length(vViewPosition), speed = length(run), river = smoothstep(1.4, 1.7, vFlow.z) * (1.0 - smoothstep(2.3, 2.6, vFlow.z));
  vec3 eye = (cameraPosition - vPlace) / max(far, 1e-3); bool under = !gl_FrontFacing; float deep = max(vOf.x, 0.0), ice = smoothstep(0.012, 0.03, vOf.w), calm = 1.0 - (1.0 - exp(-max(deep - vHigh, 0.0) * 0.6)) * vOf.y;

  // its shape: the core's waves, ripples by the gusts of the wind, and what a stream does over its bed
  vec2 slope = vec2(0.0); float lost = 0.0, all = 0.0; vec3 pinch = vec3(0.0);
  // (so few trains cross as a weave where one sees far over them: there they are bent a little, each place its own way)
  float bend = 11.0 * smoothstep(40.0, 170.0, far); vec2 bowed = bend > 0.0 ? p + bend * (vec2(textureLod(uFoamMap, p / 190.0, 1.0).b, textureLod(uFoamMap, p.yx / 230.0 + 0.3, 1.0).b) - 0.5) : p;
  if (calm < 0.99) { waved(bowed, px, pz, slope, lost, all, pinch); float k = 1.0 - calm; slope *= k; lost *= k * k; pinch *= k; }
  float gust = uWind.z * gustAt(p.x, p.y, uWind.x, uWind.y, uRun, uWind.w), shut = mix(0.3, 1.0, smoothstep(0.0, 0.3, vOf.y)) * smoothstep(0.0, 0.35, deep), blow = smoothstep(0.6, 3.5, gust) * (0.0025 + 0.0032 * gust) * shut + 0.00006 + 0.012 * min(speed * speed, 4.0) * smoothstep(0.02, 0.2, deep);
  vec3 ripple = rippledBy(p, run, speed); slope += ripple.xy * sqrt(blow); lost += blow * rippleLost(fine);
  float froude = speed / sqrt(9.81 * max(deep, 0.12)), rapid = river * smoothstep(0.42, 1.1, froude);
  // (where it runs hard it stands in heaps that stay where they are while the water goes through them, white on some and dark between)
  float heap = 0.5; if (rapid > 0.0) { vec2 o = p / 13.0; heap = texture2D(uFoamMap, o).b * 0.65 + texture2D(uFoamMap, o * 2.6 + 0.3).b * 0.35; slope += rapid * 0.55 * (vec2(texture2D(uFoamMap, o + vec2(0.04, 0.0)).b, texture2D(uFoamMap, o + vec2(0.0, 0.04)).b) - texture2D(uFoamMap, o).b) / 0.52 + rapid * 0.12 * (carried(p, run, 2.6, 1.5).rg - 0.5); }
  if (uWet.x > 0.02 && uDrops > 0.0) { if (wide < 0.12) slope += ringed(p, uDrops) * 0.22 * smoothstep(0.12, 0.03, wide); lost += 0.012 * uDrops * smoothstep(0.02, 0.1, wide); }

`;
const FOAMS = /* glsl */ `
  // foam: what the wind breaks at sea, what runs in on a beach, what lies along an edge, and where a stream is thrown about
  float white = 0.0, trail = 0.0;
  if (uFoam.z > 0.0001 && calm < 0.9) {
    vec3 broke = clamp((pinch - uFoam.x * (1.0 - calm)) * uFoam.y, 0.0, 1.0); float patchy = texture2D(uFoamMap, p / 61.0).b; broke *= 0.35 + 1.3 * patchy;
    white = clamp(max(broke.x, max(broke.y * 0.72, broke.z * 0.45)), 0.0, 0.8); float gone = all > 0.0 ? clamp(lost / all, 0.0, 1.0) : 0.0;
    // (where the waves that break are too fine to be seen their white is not: as much of it lies there, in flecks that come and go)
    if (gone > 0.02) { vec2 q = vec2(dot(p, uWind.xy) * 2.0, dot(p, vec2(-uWind.y, uWind.x))); float flecks = carried(q, vec2(uWind.z * 0.8, 0.0), 53.0, 3.0).b * 0.62 + texture2D(uFoamMap, q / 14.0 + 0.2).b * 0.38, over = 1.0 - sqrt(0.47 * uFoam.z); white = mix(white, mix(smoothstep(over - 0.11, over + 0.10, flecks) * (0.25 + 0.75 * texture2D(uFoamMap, p / 17.0).r), uFoam.z, smoothstep(1.5, 8.0, wide)) * (1.0 - calm), gone); }
    // (in a gale it is drawn out along the wind)
    if (uFoam.w > 0.0) { vec2 q = vec2(dot(p, uWind.xy) * 0.09, dot(p, vec2(-uWind.y, uWind.x))) / 7.0; trail = uFoam.w * 0.42 * (1.0 - calm) * smoothstep(0.35, 0.9, texture2D(uFoamMap, q).b + 0.15 * pinch.y / max(uFoam.x, 0.05)); }
  }
  float high = uSurf * vOf.y, shore = 0.0, still = 1.0 - river; vec2 bent = vec2(0.0);
  if (vFlow.z < 1.6 && deep < 4.0 && ice < 1.0) {
    float d = max(shoreAt(p), 0.0); d = mix(deep * 14.0, d, smoothstep(0.0, 4.0, d)); float beach = smoothstep(0.55, 0.12, deep / max(d, 0.3));
    if (high > 0.012 && d < 90.0) {
      float s = surfOf(p, d, high), n = floor(s), f = s - n, there = smoothstep(2.6 * high + 0.1, 0.8 * high + 0.03, deep) * beach, some = smoothstep(0.22, 0.6, texture2D(uFoamMap, p / 47.0 + n * 0.377).b + 0.3 * smoothstep(0.7, 0.0, deep / max(high, 0.05)));
      shore = there * some * (1.0 - smoothstep(0.0, 0.75, f)) * smoothstep(0.0, 0.05, f) * mix(0.75, 1.0, smoothstep(0.35, 0.0, f));
      vec2 g = vec2(shoreAt(p + vec2(2.5, 0.0)) - shoreAt(p - vec2(2.5, 0.0)), shoreAt(p + vec2(0.0, 2.5)) - shoreAt(p - vec2(0.0, 2.5))) / 5.0;
      bent = g * there * some * 0.55 * (smoothstep(0.86, 0.97, f) * (1.0 - smoothstep(0.97, 1.0, f)) + 0.6 * smoothstep(0.2, 0.05, f) * smoothstep(0.0, 0.04, f)) * smoothstep(2.0, 0.3, wide); slope += bent;
    }
    // (on rock it washes to and fro)
    float wash = 0.05 + 0.32 * high; shore = max(shore, smoothstep(wash * (1.2 + runUp(surfOf(p, 0.0, high))), 0.0, deep) * (0.35 + 0.4 * smoothstep(0.02, 0.3, high)) * smoothstep(0.004, 0.03, deep) * smoothstep(0.01, 0.05, high));
  }
  float beaten = clamp(max(rapid * (0.24 + 0.28 * smoothstep(0.5, 1.2, froude)) * mix(0.3, 1.45, smoothstep(0.3, 0.72, heap)), vOf.z), 0.0, 1.0);
  beaten = max(beaten, river * smoothstep(0.3, 1.6, speed) * smoothstep(0.16, 0.0, deep) * 0.55);

`;
const LIT = /* glsl */ `
  // seen from below there is a round window on the sky, and past its edge only the water itself again
  if (under) slope = -slope;
  vec3 n = normalize(vec3(-slope.x, under ? -1.0 : 1.0, -slope.y)); n = normalize(mix(n, vec3(0.0, under ? -1.0 : 1.0, 0.0) , ice * 0.92)); float mu = dot(n, eye); if (mu < 0.03) { n = normalize(n + eye * (0.03 - mu)); mu = max(dot(n, eye), 0.03); }
  float rough = max(lost * 2.0, 0.0), dev = sqrt(rough * 0.5);
  vec3 geometryUp = normalize(viewMatrix[1].xyz), normal = normalize(mat3(viewMatrix) * n); Face material = Face(geometryUp, rough + 0.0011 + ice * 0.02); ReflectedLight reflectedLight = ReflectedLight(vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0));
  sunHere = hillsLit(vPlace) * cloudy(vPlace, uSunTo);
#include <lights_fragment_begin>
  vec3 fallen = reflectedLight.directDiffuse + uAbove, glint = reflectedLight.directSpecular * (1.0 - ice * 0.6), body = uTint * (0.9 * (reflectedLight.directDiffuse * 0.9 + uAbove) + uShadeOf.w / uExpose);
`;
const BELOW = /* glsl */ `
  vec3 veil = uUnderFades; float thick = uUnder.x * 0.8;
  if (under) {
    float s2 = 1.7689 * (1.0 - mu * mu), t = sqrt(max(1.0 - s2, 0.0)), back = s2 >= 1.0 ? 1.0 : 0.02 + 0.98 * pow(1.0 - t, 5.0); vec3 out_ = refract(-eye, n, 1.333), light = s2 < 1.0 ? skySeen(vec3(out_.x, abs(out_.y), out_.z), 0.12) : vec3(0.0);
    if (uSeen.z > 0.5 && s2 < 1.0) { vec2 uv = gl_FragCoord.xy * uSeen.xy + (mat3(viewMatrix) * vec3(slope.x, 0.0, slope.y)).xy * 0.12; if (seenFar(uv) < 9e5) light = textureLod(uSeenColor, clamp(uv, 0.0, 1.0), 0.0).rgb; }
    vec3 deepLight = uUnderColor * (0.75 + 0.5 * ripple.z * 0.2); light = mix(light, deepLight, back); float w2 = max(laid(texture2D(uFoamMap, p / 5.0).r, white, wide, 0.08), shore); light = mix(light, uUnderColor * 1.2, max(w2 * 0.7, ice * 0.75));
    lay(throughAir(light, vPlace), 1.0); return;
  }

`;
/** Water as it is. */
export const REAL = /* glsl */ `${MIRRORED}
void main() {
#include <logdepthbuf_fragment>
${SHAPE}${FOAMS}${LIT}${BELOW}
  // what it throws back: of the many little faces those that look at the eye are the ones it sees
  vec3 facing = normalize(n + vec3(eye.x, 0.0, eye.z) * dev * dev / (dev + mu)); float m2 = clamp(dot(facing, eye), 0.0, 1.0), back = uShadeOf.x + (1.0 - uShadeOf.x) * pow(1.0 - m2, 5.0) / (1.0 + 6.0 * dev * dev); vec3 r = reflect(-eye, facing); r.y = abs(r.y) + 0.004;
  vec3 sky = skySeen(r, clamp(dev * 1.6 + ice * 0.35, 0.0, 0.8));
#ifdef REACHES
  if (uHalf.z > vPlace.y) { vec2 l = landAlong(vPlace, normalize(r + reflect(-eye, vec3(0.0, 1.0, 0.0))), sqrt(blow + all)); if (l.x > 0.0) { vec3 at = vPlace + r * l.y; sky = mix(sky, throughAir(uBelow * mix(0.62, 0.95, smoothstep(0.0, 40.0, at.y - vPlace.y)), cameraPosition + (at - vPlace)), l.x); } }
#endif
  if (uSeen.z > 0.5 && dev < 0.35) { vec4 k = mirrored(vPlace, r); sky = mix(sky, k.rgb, k.a * smoothstep(0.35, 0.15, dev)); }

  // and what is seen through it
  float edge = smoothstep(0.0, 0.035, deep), into = sqrt(1.0 - (1.0 - m2 * m2) * 0.565), path = deep / into, below = deep; vec3 bed = vec3(0.0); float hides = 1.0; vec3 left;
  if (uSeen.z > 0.5) {
    vec2 uv = gl_FragCoord.xy * uSeen.xy, by = (mat3(viewMatrix) * vec3(-slope.x, 0.0, -slope.y)).xy * min(deep, 2.5) * 0.35 / max(far, 1.0) * vec2(uClip[0][0], uClip[1][1]) * 0.5, u2 = clamp(uv + by, uSeen.xy, 1.0 - uSeen.xy); float z = seenFar(u2), own = vViewPosition.z;
    if (z < own) u2 = uv, z = seenFar(uv);
    vec3 at = vec3((u2 * 2.0 - 1.0) / vec2(uClip[0][0], uClip[1][1]) * min(z, 1e4), -min(z, 1e4)); vec3 span = at + vViewPosition; path = length(span); below = max(-dot(span, geometryUp), 0.0); bed = textureLod(uSeenColor, u2, 0.0).rgb;
    vec3 where = vPlace + (vec4(span, 0.0) * viewMatrix).xyz;
    if (below < 9.0 && ice < 0.5) bed *= 1.0 + (caustics(where.xz + uSunTo.xz / max(uSunTo.y, 0.2) * below * 0.75, below) - 1.0) * exp(-below * 0.16) * smoothstep(0.02, 0.35, below) * clamp(max(reflectedLight.directDiffuse.g, 0.0) / max(fallen.g, 1e-4), 0.0, 1.0) * smoothstep(0.25, 0.04, wide);
    edge = min(edge, smoothstep(0.0, 0.02 + 0.0015 * far, path));
  }
  left = exp(-(thick * min(path, 400.0) + veil * min(below, 200.0))); back *= edge;
  // light that has come in at the back of a crest shines out of its front
  float lifted = clamp(vHigh / max(uSurf, 0.3), 0.0, 1.2), against = pow(saturate(dot(-eye, normalize(uSunTo * vec3(1.0, 0.35, 1.0)))), 3.0); body += uTint * uSun * (against * lifted * 2.4 + 0.25 * lifted + 0.6 * clamp(shore * 0.6 + bent.x * bent.x + bent.y * bent.y, 0.0, 1.0));
  vec3 color;
  if (uSeen.z > 0.5) color = mix(bed * left + body * (1.0 - left), sky, back) + glint * edge;
  else { float t = dot(left, vec3(0.3, 0.45, 0.25)); hides = 1.0 - t * (1.0 - back); if (deep > 0.0 && deep < 6.0 && wide < 0.25) body *= 1.0 + 0.5 * (caustics(p, deep) - 1.0) * exp(-deep * 0.5); color = (sky * back + body * (1.0 - t) * (1.0 - back) + glint * edge) / max(hides, 1e-3); }

  // the foam over it, with small bubbles in it and a shade of its own
  vec4 lace = speed > 0.03 ? carried(p, run, 3.6, 2.4) : texture2D(uFoamMap, p / 5.3 + slope * 0.02), bubbles = texture2D(uFoamMap, p / 1.35 + slope * 0.03);
  float pattern = clamp(mix(lace.r, lace.r * 0.72 + bubbles.r * 0.28, smoothstep(0.03, 0.008, wide)), 0.0, 1.0), foam = laid(pattern, white, wide, 0.07); foam = max(foam, laid(lace.r, trail, wide, 0.2) * 0.45); foam = max(foam, laid(pattern, shore, wide, 0.09)); foam = max(foam, laid(pattern, beaten, wide, 0.12)); foam *= 1.0 - ice;
  vec3 froth = (reflectedLight.indirectDiffuse * 0.75 + reflectedLight.directDiffuse * 0.25 + uAbove) * vec3(0.80, 0.85, 0.87) * (0.86 + 0.24 * bubbles.g * smoothstep(0.05, 0.01, wide)) * uShadeOf.y + uShadeOf.z * uTint;
  color = mix(color, froth, foam * 0.93); hides = max(hides, foam * 0.93);

  if (ice > 0.0) {
    // ice: dark and clear where it is young, crazed with white, blown bare or lying under snow
    vec2 q = p + (vec2(noise2(7u, p / 6.0), noise2(8u, p / 6.0)) * 1.4 + vec2(noise2(9u, p / 1.7), noise2(10u, p / 1.7)) * 0.25); vec3 c0 = vec3(0.0); float crack = 0.0, thickIce = smoothstep(0.03, 0.35, vOf.w);
    vec2 low = eye.xz / max(eye.y, 0.12) * 0.07;
    for (int i = 0; i < 3; i++) { float s = i == 0 ? 11.0 : i == 1 ? 4.1 : 1.6; vec2 a = (q + low * float(i)) / s, f = floor(a); a -= f; float one = 9.0, two = 9.0; for (int k = 0; k < 9; k++) { vec2 o = vec2(float(k % 3) - 1.0, float(k / 3) - 1.0), g = f + o; float d = length(o + vec2(dice3(vec3(g, 4.0 + s)), dice3(vec3(g, 5.0 + s))) - a); if (d < one) { two = one; one = d; } else two = min(two, d); } float w = (two - one) * s, e = wide * 0.8 + 0.006; crack = max(crack, smoothstep(0.035 + e, 0.0, w) * (i == 0 ? 0.85 : i == 1 ? 0.5 : 0.28) * (0.4 + 0.6 * smoothstep(-0.2, 0.3, noise2(uint(20 + i), p / 9.0)))); crack = max(crack, smoothstep(0.55, 0.0, w) * 0.1 * float(i < 2)); }
    float frost = smoothstep(-0.15, 0.55, noise2(11u, p / 13.0) + 0.5 * noise2(12u, p / 3.1)) * 0.55, bubble = smoothstep(0.8, 1.0, texture2D(uFoamMap, (p + low * 2.0) / 1.7).g) * 0.12 * smoothstep(0.1, 0.02, wide);
    vec3 pale = fallen * vec3(0.62, 0.74, 0.82), dark = mix(uTint * 0.35, vec3(0.045, 0.085, 0.105), 0.65) * fallen * 1.5; vec3 slab = mix(mix(dark, body, 0.25), pale, clamp(max(crack, frost * (0.35 + 0.65 * thickIce)) + bubble, 0.0, 1.0)); slab = mix(slab, bed, (1.0 - thickIce) * 0.45 * dot(left, vec3(0.333)) * step(0.5, uSeen.z)); slab = mix(slab, sky, back * (1.0 - frost * 0.7) * 0.85) + glint * 0.5;
    float rime = smoothstep(0.5, 0.0, deep) * 0.6, lies = vOf.w > 0.08 ? 0.5 * snowLies(vPlace, 1.0) : 0.0, drift = noise2(13u, p / 21.0) * 0.5 + noise2(14u, vec2(dot(p, uWind.xy) / 9.0, dot(p, vec2(-uWind.y, uWind.x)) / 2.6)) * 0.4, snow = smoothstep(0.0, 0.07, lies * (0.75 + 1.5 * drift) - 0.012);
    slab = mix(slab, pale * 1.1, rime * (1.0 - snow)); slab = mix(slab, (reflectedLight.directDiffuse + uAbove) * vec3(0.80, 0.86, 0.94) * (0.93 + 0.1 * drift), snow);
    color = mix(color, slab, ice); hides = mix(hides, 1.0, ice);
  }
  hides = max(hides * mix(edge, 1.0, step(0.5, uSeen.z)), uSeen.z > 0.5 ? 1.0 : 0.0);
  lay(throughAir(color, vPlace), hides);
}`;

/** Water as a painter lays it: a few clean colours by depth, broad soft strokes along the waves, and touches of light. */
export const PAINTED = /* glsl */ `${MIRRORED}
void main() {
#include <logdepthbuf_fragment>
${SHAPE}${FOAMS}${LIT}${BELOW}
  // (strokes lie along the crests, each of one tone; on a stream they are dabs that go with it, for strokes laid its way would shear at every bend)
  vec2 along = vec2(-uWind.y, uWind.x), q = vec2(dot(p, along), dot(p, vec2(-along.y, along.x))), qx = dFdx(q), qz = dFdy(q);
  float size = exp2(floor(log2(max(wide * 26.0, 0.35)))), mixed = fract(log2(max(wide * 26.0, 0.35))); vec2 sag = slope * 1.6;
  vec4 dabs; if (speed > 0.1) dabs = mix(carried(p + sag, run, 8.0, 3.0), carried(p + sag, run, 19.0, 3.0), smoothstep(0.02, 0.2, wide));
  else { vec2 a = vec2(15.0, 5.0) * size, b = a * 2.0; dabs = mix(textureGrad(uFoamMap, (q + sag) / a, qx / a, qz / a), textureGrad(uFoamMap, (q + sag) / b, qx / b, qz / b), mixed); }
  float dab = dabs.b - 0.5, hair = dabs.a - 0.5;
  float m2 = clamp(mu + dab * 0.06, 0.0, 1.0), back = 0.05 + 0.85 * pow(1.0 - m2, 3.2) / (1.0 + 4.0 * dev);
  vec3 r = reflect(-eye, normalize(n + vec3(eye.x, 0.0, eye.z) * dev * dev / (dev + mu) + vec3(slope.x, 0.0, slope.y) * -0.5)); r.y = abs(r.y) + 0.02; vec3 sky = skySeen(r, 0.45);
#ifdef REACHES
  if (uHalf.z > vPlace.y) { vec2 l = landAlong(vPlace, normalize(vec3(r.x, r.y * (1.0 + dab * 0.35), r.z)), 0.5 * sqrt(blow + all)); if (l.x > 0.0) { vec3 at = vPlace + r * l.y; sky = mix(sky, throughAir(uBelow * 0.8, cameraPosition + (at - vPlace)), l.x * 0.9); } }
#endif
  if (uSeen.z > 0.5 && dev < 0.3) { vec4 k = mirrored(vPlace, normalize(r + vec3(0.0, dab * 0.05, 0.0))); sky = mix(sky, k.rgb, k.a * smoothstep(0.3, 0.1, dev) * 0.9); }
  vec3 hue = uTint / max(max(uTint.r, uTint.g), max(uTint.b, 1e-3)), light = reflectedLight.directDiffuse + uAbove; float k = deep * uUnder.x * 0.62 * (1.0 + dab * 0.5);
  float blue = smoothstep(0.3, 0.75, hue.b); vec3 pale = mix(hue, vec3(0.30, 0.95, 0.85), 0.5 * blue) * 0.60, full = mix(hue, vec3(0.05, 0.42, 0.72), 0.3 * blue) * 0.34, dark = mix(hue, vec3(0.03, 0.2, 0.55), 0.45 * blue) * 0.16, tone = mix(mix(pale, full, smoothstep(0.05, 0.9, k)), dark, smoothstep(0.7, 2.6, k));
  float lifted = clamp(vHigh / max(uSurf, 0.3), -1.0, 1.2); tone *= 1.0 + dab * 0.42 + hair * 0.16 + 0.28 * lifted; vec3 body2 = tone * light + uTint * uSun * max(lifted, 0.0) * 0.8;
  float edge = smoothstep(0.0, 0.05, deep), hides = mix(0.45, 0.97, smoothstep(0.02, 0.6, k)) * edge; back *= edge;
  vec3 bed = vec3(0.0); if (uSeen.z > 0.5) { vec2 uv = clamp(gl_FragCoord.xy * uSeen.xy - (mat3(viewMatrix) * vec3(slope.x, 0.0, slope.y)).xy * min(deep, 2.0) * 0.16 / max(far, 1.0), uSeen.xy, 1.0 - uSeen.xy); if (seenFar(uv) < vViewPosition.z) uv = gl_FragCoord.xy * uSeen.xy; bed = textureLod(uSeenColor, uv, 0.0).rgb; bed *= 1.0 + 0.5 * (smoothstep(1.1, 1.8, caustics(p, max(deep, 0.6))) - 0.2) * smoothstep(0.1, 0.5, deep) * exp(-deep * 0.6); }
  vec3 color = mix(body2, sky, back); if (uSeen.z > 0.5) { color = mix(bed * mix(vec3(1.0), hue, 0.35), mix(body2, sky, back), max(hides, back)); hides = 1.0; } else hides = max(hides, back);
  // touches of the sun, each a stroke wide, and the white of the brush that is left where a crest is
  float flash = dot(normalize(vec3(-slope.x * 2.2, 1.0, -slope.y * 2.2)), normalize(uSunTo + eye)), e = fwidth(flash); float touch = smoothstep(0.981 - min(e, 0.03), 0.995, flash + dab * 0.02 + hair * 0.02) * smoothstep(0.15, 0.4, dabs.g) * smoothstep(0.24, 0.05, e);
  float lines = smoothstep(0.80, 0.86, dabs.a + 0.35 * clamp(pinch.x * 3.0, -0.4, 0.5)) * smoothstep(0.35, 0.6, dabs.b) * (0.25 + 0.5 * smoothstep(0.0, 0.3, vOf.y)) * (1.0 - ice);
  color = mix(color, mix(sky, light, 0.55), lines * 0.4); color += touch * uSun * sunHere * 0.9;
  vec4 lace = speed > 0.03 ? carried(p, run, 6.0, 2.4) : texture2D(uFoamMap, p / 8.5 + slope * 0.05); float body3 = max(max(white * 1.2, shore * 0.88), beaten), foam = smoothstep(0.86 - body3, 1.16 - body3, lace.b * 0.42 + lace.r * 0.24 + dabs.a * 0.34) * smoothstep(0.02, 0.1, body3) * (1.0 - ice);
  color = mix(color, light * vec3(0.93, 0.96, 0.95) * (0.92 + 0.1 * dabs.g), foam * 0.95); hides = max(hides, foam * 0.95);
  if (ice > 0.0) { float snow = vOf.w > 0.08 ? smoothstep(0.0, 0.05, 0.5 * snowLies(vPlace, 1.0) * (0.7 + dab) - 0.01) : 0.0, crack = smoothstep(0.93, 0.97, texture2D(uFoamMap, p / 31.0).r) * 0.6; vec3 slab = mix(mix(hue, vec3(0.8, 0.95, 1.0), 0.75) * 0.6 * (1.0 + dab * 0.3) * light, sky, back * 0.6); slab = mix(slab, light * 0.95, max(crack, snow)); color = mix(color, slab, ice); hides = mix(hides, 1.0, ice); }
  lay(throughAir(color, vPlace), hides);
}`;

/** Water as a cartoon has it: flat bands of colour, crisp white lines that breathe on the shore, and few glints. An inked look has its pen's lines on it, and one of flat facets shows them. */
export const TOON = /* glsl */ `
void main() {
#include <logdepthbuf_fragment>
${SHAPE}${FOAMS}
  slope = mix(slope - ripple.xy * sqrt(blow), slope, 0.25);
${LIT}${BELOW}
#ifdef FACET
  vec3 flatly = normalize(cross(dFdx(vPlace), dFdy(vPlace))); if (flatly.y < 0.0) flatly = -flatly; float tilt = dot(flatly, normalize(uSunTo + vec3(0.0, 0.4, 0.0))) - normalize(uSunTo + vec3(0.0, 0.4, 0.0)).y;
#endif
  vec3 hue = uTint / max(max(uTint.r, uTint.g), max(uTint.b, 1e-3)), light = reflectedLight.directDiffuse + uAbove; float px1 = 0.75 * max(wide, 0.002);
  // the bands go by the depth, their edges drawn by a free hand that is never quite still
  float hand = texture2D(uFoamMap, p / 23.0 + vec2(uWaveTime / 60.0, 0.0)).b - 0.5, k = deep * min(uUnder.x, 0.9) * (1.0 + 0.55 * hand) + 0.12 * hand * step(0.05, deep), e = fwidth(k) + 1e-3;
  // (what is blue is drawn towards the blue of a paint box; a brown river stays brown, and acid green)
  float blue = smoothstep(0.3, 0.75, hue.b); vec3 pale = mix(mix(hue, vec3(1.0), 0.25), vec3(0.36, 1.0, 0.90), 0.55 * blue) * 0.84, full = mix(hue, vec3(0.05, 0.62, 0.95), 0.35 * blue) * 0.62, dark = mix(hue, vec3(0.03, 0.36, 0.86), 0.5 * blue) * 0.42;
  vec3 tone = mix(mix(pale, full, smoothstep(0.55 - e, 0.55 + e, k)), dark, smoothstep(1.9 - e, 1.9 + e, k)); float hides = mix(0.70, 0.96, smoothstep(0.55 - e, 0.55 + e, k));
  // a lighter tone on the crests, and the sky in two steps towards the horizon
  float stand = vHigh / max(uSurf * 0.55, 0.15), se = fwidth(stand) + 0.02; tone *= 1.0 + 0.16 * smoothstep(0.42 - se, 0.42 + se, stand + hand * 0.5) - 0.10 * smoothstep(-0.45 + se, -0.45 - se, stand + hand * 0.5);
#ifdef FACET
  tone *= 1.0 + clamp(tilt * 5.0, -0.32, 0.45);
#endif
  float low = 1.0 - max(eye.y, 0.0), le = fwidth(low) + 1e-3; vec3 sky = skySeen(vec3(-eye.x, 0.12, -eye.z), 0.8); vec3 color = tone * light; color = mix(color, sky, 0.22 * smoothstep(0.86 - le, 0.86 + le, low + 0.02 * hand) + 0.24 * smoothstep(0.965 - le, 0.965 + le, low + 0.01 * hand));
  // white: a line that breathes along every shore, lines that run in after it, caps on the sea, streaks down a stream
  float line = 0.0, d = vFlow.z < 1.6 ? max(shoreAt(p), 0.0) : 1e3; d = mix(deep * 9.0, d, smoothstep(0.5, 5.0, d)); d = min(d, deep * 16.0); float lap = high > 0.012 ? runUp(surfOf(p, 0.0, max(high, 0.12))) : 0.5, reach = 0.22 + 0.25 * lap + 0.5 * high * lap + 0.3 * hand;
  if (vFlow.z < 1.6 || deep < 0.2) line = 1.0 - smoothstep(reach - px1, reach + px1, d);
  if (vFlow.z < 1.6 && high > 0.012) { float h2 = max(high, 0.14), s = surfOf(p, d, h2), f = fract(s), n1 = floor(s), w = fwidth(s) + 1e-3, there = step(d, (2.2 + 9.0 * h2)) * step(0.3, texture2D(uFoamMap, p / 37.0 + n1 * 0.377).b), thick = 0.16 * (1.0 - smoothstep(0.0, 2.5 + 10.0 * h2, d)) + 0.03; line = max(line, there * smoothstep(0.02 - w, 0.02 + w, f) * (1.0 - smoothstep(0.02 + thick - w, 0.02 + thick + w, f))); }
  if (white > 0.0) { float c = white * 0.8 + 0.4 * (texture2D(uFoamMap, p / 11.0).b - 0.5), ce = fwidth(c) + 0.01; line = max(line, smoothstep(0.42 - ce, 0.42 + ce, c) * smoothstep(1.2, 0.4, wide)); }
  if (river > 0.0 && speed > 0.05) { // (a blot drawn out down the stream: summed along it, for a picture laid that way would shear at every bend)
    vec2 way = run / speed * 1.1; float t = 0.0; for (int i = -3; i < 4; i++) t += carried(p + way * float(i), run, 6.5, 2.5).b; t = 0.5 + (t / 7.0 - 0.5) * 2.1; float te = fwidth(t) + 0.01, over = mix(0.94, 0.55, clamp(speed * 0.22 + rapid, 0.0, 1.0)); line = max(line, river * smoothstep(over - te, over + te, t) * smoothstep(0.05, 0.4, speed)); }
  if (beaten > 0.0) { float t = carried(p, run, 4.2, 1.6).b, te = fwidth(t) + 0.01, over = 1.0 - beaten * 0.9; line = max(line, smoothstep(over - te, over + te, t)); }
  // a few glints under the sun: short dashes that come and go
  { float cell = 1.6 * exp2(floor(log2(max(far, 8.0) / 8.0))); vec2 q = p / cell, c = floor(q); q = q - c - 0.5; vec3 h = vec3(dice3(vec3(c, 1.0)), dice3(vec3(c, 2.0)), dice3(vec3(c, 3.0))); float on = fract(uWaveTime * 0.35 + h.z), sun = pow(saturate(dot(reflect(-eye, vec3(0.0, 1.0, 0.0)), uSunTo)), 6.0); vec2 right = normalize(vec2(eye.z, -eye.x)); q -= (h.xy - 0.5) * 0.5; vec2 o = vec2(dot(q, right), dot(q, vec2(-right.y, right.x))); float half1 = 0.3 * sin(min(on * 4.0, 1.0) * 3.14159), thin1 = 0.06 * (1.0 - o.x * o.x / max(half1 * half1, 1e-4)); vec2 g = vec2(length(vec2(dot(px, right), dot(pz, right))), length(vec2(dot(px, vec2(-right.y, right.x)), dot(pz, vec2(-right.y, right.x))))) / cell; if (h.x < 0.08 + 0.45 * sun) line = max(line, 0.9 * (1.0 - smoothstep(thin1 - g.y * 0.6, thin1 + g.y * 0.6, abs(o.y))) * step(abs(o.x), half1) * step(0.4, k) * (1.0 - river)); }
  line *= 1.0 - ice; color = mix(color, light * vec3(0.97, 0.99, 1.0), line); hides = max(hides, line);
#ifdef PEN
  { // the pen: one line along the water's edge, and short strokes that lie on the waves
    float w1 = PEN * wide * 0.8, edge = abs(d - 0.02); vec2 q = vec2(dot(p, vec2(-uWind.y, uWind.x)), dot(p, uWind.xy)) + slope * 0.8; float cell = 1.1 * exp2(floor(log2(max(far, 7.0) / 7.0))); q /= cell; float row = floor(q.y); q.x = q.x * 0.28 + dice3(vec3(row, 3.0, 1.0)) * 9.0; float col = floor(q.x); vec2 o = vec2(q.x - col - 0.5, q.y - row - 0.5 + 0.25 * sin(q.x * 6.2831853)); float keep = dice3(vec3(col, row, 7.0)), half1 = 0.2 + 0.22 * dice3(vec3(col, row, 9.0));
    float ink = keep < 0.3 ? (1.0 - smoothstep(half1 - 0.08, half1, abs(o.x))) * (1.0 - smoothstep(0.7, 1.3, abs(o.y) * cell / max(w1 * 0.8 * (1.0 - o.x * o.x / (half1 * half1)), 1e-4))) * 0.75 : 0.0; ink *= (1.0 - line) * step(0.25, k) * smoothstep(0.02, 0.06, eye.y); ink = max(ink, (1.0 - smoothstep(0.6, 1.2, edge / max(w1 * 1.4, 1e-4))) * step(vFlow.z, 1.6)); color = mix(color, uLine, ink * 0.85 * (1.0 - ice)); hides = max(hides, ink * 0.85); }
#endif
  if (ice > 0.0) {
    float crack = texture2D(uFoamMap, p / 37.0).r, ce = fwidth(crack) + 0.004, snow = vOf.w > 0.08 ? 0.5 * snowLies(vPlace, 1.0) * (1.0 + 1.2 * hand) : 0.0, sn = fwidth(snow) + 0.002, shine = texture2D(uFoamMap, vec2(dot(p, vec2(0.8, 0.6)), dot(p, vec2(-0.6, 0.8)) * 0.25) / 14.0).b;
    vec3 slab = mix(hue, vec3(0.72, 0.93, 1.0), 0.8) * mix(0.72, 0.9, smoothstep(0.62, 0.65, shine)) * light; slab = mix(slab, light, max(smoothstep(0.955 - ce, 0.955 + ce, crack), smoothstep(0.02 - sn, 0.02 + sn, snow))); color = mix(color, slab, ice); hides = mix(hides, 1.0, ice);
  }
  hides *= smoothstep(0.0, 0.02, max(vOf.x, 0.0)); if (uSeen.z > 0.5) { color = mix(textureLod(uSeenColor, gl_FragCoord.xy * uSeen.xy, 0.0).rgb, color, hides); hides = 1.0; }
  lay(throughAir(color, vPlace), hides);
}`;

/** The light of what is so hot, 0 dark red to 1 nearly white. */
export const GLOWING_GLSL = /* glsl */ `
vec3 glowing(float heat) { return vec3(1.7, 0.21, 0.012) * pow(heat, 2.0) + vec3(1.5, 0.72, 0.07) * pow(max(heat - 0.5, 0.0) * 1.9, 2.5); }`;
/** What is thick: lava under a crust that breaks and moves, and tar. */
export const THICK = /* glsl */ `
/* plates that float on it: how far a point is from the crack between two, in metres, and a number of the plate's own */
vec2 plates(vec2 p, float size) {
  vec2 a = p / size, f = floor(a); a -= f; float one = 9.0, two = 9.0, id = 0.0; for (int k = 0; k < 9; k++) { vec2 o = vec2(float(k % 3) - 1.0, float(k / 3) - 1.0), g = f + o; float d = length(o + 0.15 + 0.7 * vec2(dice3(vec3(g, 4.0)), dice3(vec3(g, 5.0))) - a); if (d < one) { two = one; one = d; id = dice3(vec3(g, 6.0)); } else two = min(two, d); } return vec2((two - one) * size, id);
}
${GLOWING_GLSL}
void main() {
#include <logdepthbuf_fragment>
  vec2 p = vPlace.xz, px = dFdx(p), pz = dFdy(p), run = vFlow.xy; float wide = sqrt(length(px) * length(pz)), far = length(vViewPosition), deep = max(vOf.x, 0.0), speed = length(run); vec3 eye = (cameraPosition - vPlace) / max(far, 1e-3); bool under = !gl_FrontFacing;
  vec2 slope = vec2(0.0); float lost = 0.0, all = 0.0, calm = 1.0 - (1.0 - exp(-deep * 0.6)) * vOf.y; vec3 pinch; waved(p, px, pz, slope, lost, all, pinch); slope *= 1.0 - calm; lost = 0.0;
#if LIQUID == 1
  // (it creeps all the time, here this way and there that, and where it runs the crust is torn along)
  vec2 creep = vec2(noise2(31u, p / 43.0 + uTime * 0.0016), noise2(32u, p / 43.0 - uTime * 0.0016)) * 3.0, bend = vec2(noise2(33u, p / 5.3), noise2(34u, p / 5.3)) * 1.1 + vec2(noise2(35u, p / 1.3), noise2(36u, p / 1.3)) * 0.28;
  float every = 10.0, t = uWaveTime / every, a = fract(t), b = fract(t + 0.5), heat = 0.0, crust = 0.0; vec2 grain = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    float f = k == 0 ? a : b, w = 1.0 - abs(f - 0.5) * 2.0; vec2 q = p + creep + bend - run * every * (f - 0.5) + float(k) * 17.3; if (speed < 0.05) { if (k == 1) break; w = 1.0; }
    vec2 big = plates(q, 7.5), small = plates(q * 1.03 + 40.0, 2.1); float e = wide * 0.7, hot = noise2(37u, (p + creep) / 19.0 + uTime * 0.004) * 0.5 + 0.5;
    float shut = smoothstep(-0.35, 0.25, noise2(39u, q / 5.0)), seam = smoothstep((0.55 + 0.9 * hot) * (0.35 + 0.65 * shut) + e, 0.0, big.x) * mix(0.35, 1.0, shut), fine = smoothstep(0.16 + 0.35 * hot * hot + e, 0.0, small.x) * (0.25 + 0.65 * hot) * smoothstep(-0.1, 0.4, noise2(40u, q / 3.0) + hot - 0.5), open = smoothstep(0.72, 0.95, hot + 0.35 * big.y - 0.12);
    float v = max(max(seam * (0.62 + 0.35 * hot), fine * 0.72), open * (0.55 + 0.35 * texture2D(uFoamMap, q / 6.0).b)); heat += w * max(v, 0.16 * smoothstep(0.8, 0.0, small.x) * hot); crust += w * (0.6 + 0.4 * big.y) * (0.75 + 0.5 * texture2D(uFoamMap, q / 2.6).g * texture2D(uFoamMap, q / 0.9).b);
    grain += w * (vec2(texture2D(uFoamMap, (q + vec2(0.05, 0.0)) / 2.6).b, texture2D(uFoamMap, (q + vec2(0.0, 0.05)) / 2.6).b) - texture2D(uFoamMap, q / 2.6).b);
  }
  heat *= 0.9 + 0.1 * sin(uTime * 1.3 + noise2(38u, p / 11.0) * 9.0); heat = clamp(heat + vOf.z * 0.5 + 0.25 * smoothstep(0.5, 0.0, deep) * step(0.01, heat), 0.0, 1.0); slope += grain * 4.0 * (1.0 - heat) * smoothstep(0.2, 0.03, wide); lost = 0.09;
#else
  // tar: it lies in slow folds, and here and there it swells and lets go a bubble
  vec2 q = p + vec2(noise2(31u, p / 9.0 + uTime * 0.006), noise2(32u, p / 9.0 - uTime * 0.006)) * 2.5; float e0 = 0.06; slope += (vec2(noise2(33u, (q + vec2(e0, 0.0)) / 2.4), noise2(33u, (q + vec2(0.0, e0)) / 2.4)) - noise2(33u, q / 2.4)) / e0 * 0.035; float ring = 0.0;
  { vec2 c = floor(p / 2.7); vec3 h = vec3(dice3(vec3(c, 1.0)), dice3(vec3(c, 2.0)), dice3(vec3(c, 3.0))); float f = fract(uWaveTime * 0.09 + h.z); if (h.x > 0.72) { vec2 d = p - (c + 0.3 + 0.4 * h.yz) * 2.7; float r = length(d), R = 0.09 + 0.36 * smoothstep(0.0, 0.8, f) * h.y, up = f < 0.86 ? 1.0 : 0.0; slope -= d / max(r, 1e-3) * up * smoothstep(R, R * 0.5, r) * r / R * 1.4; ring = f >= 0.86 ? smoothstep(0.05, 0.0, abs(r - R - (f - 0.86) * 2.5)) * (1.0 - f) * 7.0 : 0.0; } }
#endif
  if (under) slope = -slope; vec3 n = normalize(vec3(-slope.x, under ? -1.0 : 1.0, -slope.y)); float mu = max(dot(n, eye), 0.03); vec3 geometryUp = normalize(viewMatrix[1].xyz), normal = normalize(mat3(viewMatrix) * n); Face material = Face(geometryUp, lost * 2.0 + 0.004); ReflectedLight reflectedLight = ReflectedLight(vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0));
  sunHere = hillsLit(vPlace) * cloudy(vPlace, uSunTo);
#include <lights_fragment_begin>
  vec3 r = reflect(-eye, n); r.y = abs(r.y) + 0.004; float back = 0.04 + 0.96 * pow(1.0 - mu, 5.0); vec3 light = reflectedLight.indirectDiffuse + uAbove, sky = skySeen(r, LIQUID == 1 ? 0.7 : 0.35);
#if LIQUID == 1
  vec3 color = vec3(0.030, 0.026, 0.026) * crust * light * 1.6 + sky * back * 0.25 * (1.0 - heat);
#if MANNER == 2
  float he = fwidth(heat) + 0.01, h1 = 0.28 * smoothstep(0.22 - he, 0.22 + he, heat) + 0.30 * smoothstep(0.45 - he, 0.45 + he, heat) + 0.36 * smoothstep(0.7 - he, 0.7 + he, heat); color = vec3(0.07, 0.045, 0.06) * (0.4 + light); color = mix(color, vec3(0.0), step(0.1, h1)) + glowing(h1) * 1.1 / uExpose;
#else
  color += glowing(heat) * 1.5 / uExpose;
#endif
#else
  vec3 color = uTint * 0.25 * light + sky * (0.04 + 0.26 * pow(1.0 - mu, 4.0)) * vec3(0.92, 0.86, 0.80) + reflectedLight.directSpecular * 0.6 + ring * light * 0.06;
#endif
  lay(throughAir(color, vPlace), smoothstep(0.0, 0.02, max(vOf.x, 0.0)));
}`;
