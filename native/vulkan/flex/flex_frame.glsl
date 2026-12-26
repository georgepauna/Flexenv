// What every material of the three libraries is given of a frame, and how it is lit by it: set 0 of every pipeline. The C++ of it
// is `flex::Stage` (flex_stage.h). A shader includes this after its own #version, and defines FLEX_FRAGMENT where it is a fragment's.
// The bindings of set 0 and the specialisation constants 0 to 9 are the shared ones; a library's own sets begin at 1, its constants at 10.
precision highp float;
precision highp int;
/** Where it is and how far it reaches (less than 0 for one that is carried, which lights rooms too); its light and how much it wavers. */
struct FlexLamp { vec4 at; vec4 light; };
layout(std140, set = 0, binding = 0) uniform FlexFrame {
  mat4 view, projection, clip;
  mat4 shade[4];        // from the world into each shadow map, 0 to 1 across
  vec4 shadeAt[4];      // to how many metres it goes; metres to a point of it; its bias; its layer
  vec4 eye;             // and seconds, less whole times 16384 of them
  vec4 size;            // of the picture, and one over it
  vec4 lens;            // near, far, half of what is seen across and up at one metre
  vec4 count;           // shadow maps; lamps; for a camera without perspective, from how far off one with a common lens would see as much (else 0); the seed of the snow's edge (as bits)
  vec4 sunTo;           // and pixels to a point of the screen
  vec4 sun;
  vec4 secondTo;        // a second sun without shadows; and 0 where there is none
  vec4 second;
  vec4 sky[9];
  vec4 fog;             // and how much of it to a metre
  vec4 glow;            // and by how much less that is for every metre up
  vec4 hue;             // and from what height on
  vec4 tone;            // exposure; 0 film, 1 plain, 2 the curve that three.js calls ACES
  vec4 wind;            // along x and z in metres a second; how gusty; metres of air gone by, less whole times 4096 of them
  vec4 under;           // how high the water stands; how thick it is to a metre; 1 where the eye is under it
  vec4 underColor;
  vec4 underFades;      // how fast each colour fades with depth
  vec4 lying;           // snow in metres, and from what height on; how wet things are, and how much stands in pools
  vec4 hills;           // where the picture of their shade begins, and one over how wide and deep it is; 0 where there is none
  vec4 clouds;          // how far they have drifted; from how much on there is a cloud; how much of the sun one takes
  vec4 shown;           // of the look, for where no finish comes after: how much stronger colour is in the air; how much darker the picture's corners are; one over how light open country is
  vec4 dim;             // what colour the shade has by night; how much of a night it is
} flex;
layout(std430, set = 0, binding = 1) readonly buffer FlexLamps { FlexLamp lamp[]; } flexLamps;
layout(set = 0, binding = 3) uniform highp sampler2D flexHillMap;
layout(set = 0, binding = 4) uniform mediump sampler2D flexCloudMap;

/** How much of the sun the hills leave to a place. (The sun is no point: the edge of a shade is the softer the longer it is.) */
float flexHills(vec3 at) {
  vec2 uv = (at.xz - flex.hills.xy) * flex.hills.zw;
  if (flex.hills.z <= 0.0 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 1.0;
  vec2 h = textureLod(flexHillMap, uv, 0.0).rg;
  return smoothstep(-0.5, 0.5, (at.y - h.x) / max(h.y, 0.5));
}
/** How much of it the clouds leave. They are so large that nothing is lost where only the corners of a mesh ask. */
float flexClouds(vec3 at) {
  if (flex.clouds.w <= 0.0) return 1.0;
  vec2 q = (at.xz + flex.sunTo.xz / max(flex.sunTo.y, 0.12) * (1450.0 - at.y)) / 9000.0 - flex.clouds.xy;
  return 1.0 - flex.clouds.w * smoothstep(flex.clouds.z, flex.clouds.z + 0.2, textureLod(flexCloudMap, q, 1.0).r + (textureLod(flexCloudMap, q * 0.37 + 0.5, 0.0).a - 0.5) * 0.5);
}
/** How hard it blows at a place, beside the wind's own speed: about 1 on the whole, more in a gust, less behind it. The gusts are long uneven fronts that travel with the air. */
float flexGust(vec2 xz) {
  float speed = length(flex.wind.xy);
  if (speed <= 0.0) return 1.0;
  vec2 to = flex.wind.xy / speed;
  float across = xz.y * to.x - xz.x * to.y, along = dot(xz, to) - flex.wind.w + 17.0 * sin(across * 0.023);
  float g = 0.3 * sin(along * 0.01994175 + across * 0.004 + 0.7) + 0.28 * sin(along * 0.047553405 - across * 0.017 + 2.9) + 0.22 * sin(along * 0.090504867 + across * 0.031 + 4.4) + 0.2 * sin(along * 0.158000021 - across * 0.052 + 1.6);
  g = clamp(0.5 + g * 0.8, 0.0, 1.0);
  return 1.0 + flex.wind.z * 1.3 * (g * g * (3.0 - 2.0 * g) - 0.5);
}

/** The light from all round on a wall that faces `n`. */
vec3 flexSky(vec3 n) {
  return max(vec3(0.0), flex.sky[0].rgb + flex.sky[1].rgb * n.y + flex.sky[2].rgb * n.z + flex.sky[3].rgb * n.x + flex.sky[4].rgb * (n.x * n.y) + flex.sky[5].rgb * (n.y * n.z)
    + flex.sky[6].rgb * (3.0 * n.z * n.z - 1.0) + flex.sky[7].rgb * (n.x * n.z) + flex.sky[8].rgb * (n.x * n.x - n.y * n.y));
}

/** What a second sun does to a wall that faces `n`, as `flexSky` says it. */
vec3 flexSecond(vec3 n) { return flex.secondTo.w > 0.0 ? flex.second.rgb * (max(dot(n, flex.secondTo.xyz), 0.0) / 3.14159265) : vec3(0.0); }

/** How much of what is at a place the air between takes, 0 to 1; or the water, for an eye that is under it. */
float flexGone(vec3 at) {
  vec3 way = at - flex.eye.xyz;
  float far = length(way);
  if (flex.under.z > 0.5) return 1.0 - exp(-flex.under.y * far * (at.y > flex.under.x ? clamp((flex.under.x - flex.eye.y) / max(way.y, 1e-3), 0.0, 1.0) : 1.0));
  if (flex.fog.w <= 0.0) return 0.0;
  // (how much lies along the way, where it thins with height: from what there is at both its ends)
  float thin = flex.glow.w, from = flex.hue.w, a = exp(-thin * max(flex.eye.y - from, -30.0)), t = thin * way.y, b = exp(-thin * max(at.y - from, -30.0)), mean = abs(t) < 1e-3 ? 0.5 * (a + b) : (a - b) / t;
  return 1.0 - exp(-flex.fog.w * far * max(mean, 0.0));
}
/**
 * How much of what is seen here is air, 0 to 1, and all of it where the sky is: `flexTone` makes colour stronger by it, as the finish does. `flexAir` says it, for a place that is farther than anything is drawn the sky's;
 * what is given to `flexOut` or `flexTone` without it says it itself, or keeps its colour.
 */
float flexHaze = 0.0;
/** What reaches the eye of a colour at a place, through the air between. */
vec3 flexAir(vec3 color, vec3 at) {
  float gone = flexGone(at);
  flexHaze = distance(at, flex.eye.xyz) > flex.lens.y * 2.0 ? 1.0 : gone;
  if (gone <= 0.0) return color;
  if (flex.under.z > 0.5) {
    // (light has come down through the water to the thing, and what is seen between is lit from above as well)
    float down = max(flex.under.x - at.y, 0.0), here = max(flex.under.x - flex.eye.y, 0.0);
    return color * exp(-flex.underFades.rgb * down) * (1.0 - gone) + flex.underColor.rgb * exp(-flex.underFades.rgb * mix(here, 0.5 * (here + min(down, here + 12.0)), gone)) * gone;
  }
  vec3 air = mix(flex.fog.rgb, flex.glow.rgb, pow(max(dot(normalize(at - flex.eye.xyz), flex.sunTo.xyz), 0.0), 6.0) * 0.7);
  // (clean air takes the blue first: far hills are blue before they are pale)
  return mix(air, color, pow(vec3(1.0 - gone), flex.hue.rgb));
}

// Chance that stays where it is: numbers that a place in the world gives.
uint flexHash(uint s, ivec2 p) { uint h = s ^ (uint(p.x) * 0x27d4eb2du) ^ (uint(p.y) * 0x165667b1u); h = (h ^ (h >> 15)) * 0x85ebca6bu; h = (h ^ (h >> 13)) * 0xc2b2ae35u; return h ^ (h >> 16); }
float flexSlope(uint s, ivec2 p, vec2 d) { float a = float(flexHash(s, p) & 15u) * 0.392699082; return cos(a) * d.x + sin(a) * d.y; }
/** Evenly uneven, about -1 to 1, a hill to a metre of `p`. */
float flexNoise(uint s, vec2 p) {
  vec2 f = floor(p), u = p - f, t = u * u * u * (u * (u * 6.0 - 15.0) + 10.0);
  ivec2 i = ivec2(f);
  return mix(mix(flexSlope(s, i, u), flexSlope(s, i + ivec2(1, 0), u - vec2(1.0, 0.0)), t.x), mix(flexSlope(s, i + ivec2(0, 1), u - vec2(0.0, 1.0)), flexSlope(s, i + ivec2(1, 1), u - 1.0), t.x), t.y) * 1.5;
}
float flexSpeck(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float flexDice(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
/** Patches of 0 to 1, one to a metre of `p`. */
float flexPatch(vec3 p) {
  vec3 f = floor(p), u = p - f;
  u = u * u * (3.0 - 2.0 * u);
  return mix(mix(mix(flexDice(f), flexDice(f + vec3(1.0, 0.0, 0.0)), u.x), mix(flexDice(f + vec3(0.0, 1.0, 0.0)), flexDice(f + vec3(1.0, 1.0, 0.0)), u.x), u.y), mix(mix(flexDice(f + vec3(0.0, 0.0, 1.0)), flexDice(f + vec3(1.0, 0.0, 1.0)), u.x), mix(flexDice(f + vec3(0.0, 1.0, 1.0)), flexDice(f + 1.0), u.x), u.y), u.z);
}
/** How deep snow lies at a place, metres, on what looks up by `up` (0 to 1). */
float flexSnow(vec3 at, float up) {
  if (flex.lying.x <= 0.0 || up < 0.6) return 0.0;
  uint s = floatBitsToUint(flex.count.w);
  float on = flex.lying.y < -5e5 ? 1.0 : smoothstep(-45.0, 110.0, at.y - flex.lying.y + flexNoise(s, at.xz / 61.0) * 55.0 + flexNoise(s, at.xz / 17.0) * 16.0 + flexNoise(s, at.xz / 4.3) * 5.0);
  return on <= 0.0 ? 0.0 : flex.lying.x * on * smoothstep(0.6, 0.8, up) * (1.0 + 0.12 * flexNoise(s, at.xz / 9.0 + vec2(71.0, 0.0)));
}

vec3 flexFilm(vec3 x) {
  // (the filmic curve that three.js calls ACES, by Stephen Hill's fit: 0.6 of it is a grey card's)
  const mat3 IN = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777), OUT = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  x = IN * (x / 0.6);
  x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081);
  return clamp(OUT * x, 0.0, 1.0);
}
vec3 flexPlain(vec3 c) {
  // (Khronos' neutral: colours stay what they are until they are nearly white)
  float x = min(c.r, min(c.g, c.b)), off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c -= off;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < 0.76) return c;
  float d = 0.24, high = 1.0 - d * d / (peak + d - 0.76), g = 1.0 - 1.0 / (0.15 * (peak - high) + 1.0);
  return mix(c * high / peak, vec3(high), g);
}
/**
 * How a film and its print lay light out: what is as light as a grey card stays so, shade is let go deep, and white paper in the sun comes near white with something left over it. Each of the three colours by itself runs to white as film does and
 * turns blue to violet on the way; by the strongest of them alone it keeps its colour and never pales: half of each.
 */
vec3 flexPrint(vec3 x) {
  // (below a grey card it is 0.2 u^1.45, which goes over smoothly into the line above it, u being x / 0.2: here by the root of u, 0.15 of a screen's step off at the most, for a phone does this for every point that a material draws)
  vec3 u = min(x * 5.0, 1.0), s = sqrt(u), low = u * (0.016140 + s * (0.111074 + s * (0.133204 + s * (0.113117 - s * 0.174042))));
  return mix(low, mix(1.15 * x - 0.03, 1.0 - 0.52 * exp(-2.2115 * (x - 0.4435)), step(0.4435, x)), step(0.2, x));
}
vec3 flexPrinted(vec3 c) {
  // (what is laid out lies in the same order as before, so the strongest of the three is the strongest of them still)
  vec3 p = flexPrint(c);
  float most = max(max(c.r, c.g), max(c.b, 1e-6)), top = max(p.r, max(p.g, p.b));
  return clamp(mix(p, mix(c / most * top, vec3(top), 0.6 * clamp((most - 1.0) * 0.25, 0.0, 1.0)), 0.5), 0.0, 1.0);
}
/** Light as the screen shows it, exposure and all. */
vec3 flexLaid(vec3 c) { c *= flex.tone.x; return flex.tone.y < 0.5 ? flexPrinted(c) : flex.tone.y < 1.5 ? clamp(flexPlain(c), 0.0, 1.0) : flexFilm(c); }
/** Colour made stronger by `more`. (What is mixed on a palette the materials have mixed so; the sky and its haze are as strong as that.) */
vec3 flexVivid(vec3 c, float more) { float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return max(vec3(0.0), l + (c - l) * (1.0 + more)); }
/** The picture's corners somewhat darker, and what an eye sees by night: `open` is one over how light open country is, `dim` what colour the shade has and how much of a night it is. */
vec3 flexDusk(vec3 c, vec2 uv, float corners, float open, vec4 dim) {
  vec2 off = uv - 0.5;
  c = min(max(c * (1.0 - corners * smoothstep(0.12, 0.62, dot(off, off) * 1.35)), vec3(0.0)), vec3(64.0));
  if (dim.w > 0.0) {
    // (by night an eye sees little colour, and what it sees is blue, as this look has its shade, but for what a lamp shines on: that is what is lighter than white is by the light of this night)
    float l = dot(c, vec3(0.16, 0.66, 0.18)), k = dim.w * (1.0 - smoothstep(2.5, 10.0, l * open));
    c = mix(c, l * dim.rgb, k * 0.72) * (1.0 + 0.6 * k);
  }
  return c;
}

#ifdef FLEX_FRAGMENT
layout(set = 0, binding = 2) uniform highp sampler2DArrayShadow flexShade;
layout(constant_id = 0) const bool FLEX_SHADOWS = true;
layout(constant_id = 1) const bool FLEX_STRAIGHT = false;
layout(constant_id = 2) const int FLEX_TAPS = 5;

float flexLook(int k, vec3 at, vec2 off) {
  vec4 s = flex.shade[k] * vec4(at, 1.0);
  return texture(flexShade, vec4(s.xy + off, float(k), s.z));
}
/** How much of the sun the shadow maps leave to a place, `n` the way its face lies. The place is lifted off its own shade by as much as a point of the map is wide. */
float flexMapped(vec3 at, vec3 n) {
  if (!FLEX_SHADOWS) return 1.0;
  float far = -(flex.view * vec4(at, 1.0)).z;
  int maps = int(flex.count.x), k = 0;
  while (k < maps - 1 && far > flex.shadeAt[k].x) k++;
  float end = flex.shadeAt[maps - 1].x;
  if (far >= end) return 1.0;
  float wide = flex.shadeAt[k].y, slope = 1.0 - max(dot(n, flex.sunTo.xyz), 0.0);
  vec3 p = at + n * wide * (0.6 + 1.6 * slope) + flex.sunTo.xyz * wide * 0.5;
  float one = 1.0 / float(textureSize(flexShade, 0).x), r = one * 1.1, lit;
  // (each look is four points already, blended by the card)
  if (FLEX_TAPS <= 1) lit = flexLook(k, p, vec2(0.0));
  else {
    lit = flexLook(k, p, vec2(-0.35, -0.94) * r) + flexLook(k, p, vec2(0.94, -0.35) * r) + flexLook(k, p, vec2(0.35, 0.94) * r) + flexLook(k, p, vec2(-0.94, 0.35) * r);
    if (FLEX_TAPS <= 4) lit *= 0.25;
    else if (FLEX_TAPS <= 5) lit = (lit + flexLook(k, p, vec2(0.0))) * 0.2;
    else {
      // (where the nearest all say the same the others would too)
      if (lit > 0.001 && lit < 3.999) lit = (lit + flexLook(k, p, vec2(0.0)) + flexLook(k, p, vec2(-1.7, -0.7) * r) + flexLook(k, p, vec2(0.7, -1.7) * r) + flexLook(k, p, vec2(1.7, 0.7) * r) + flexLook(k, p, vec2(-0.7, 1.7) * r)) / 9.0;
      else lit *= 0.25;
    }
  }
  return mix(lit, 1.0, smoothstep(end * 0.85, end, far));
}
/** How much of the sun comes to a place: past what stands near it, and past the hills. (The clouds are `flexClouds`, best asked for at the corners.) */
float flexSunlit(vec3 at, vec3 n) {
  float lit = flexHills(at);
  return lit > 0.0 ? lit * flexMapped(at, n) : 0.0;
}
/** What a material does with its light where no finish comes after: all that the finish does to colour alone, in the same order. (Its picture begins at 0, 0.) */
vec3 flexTone(vec3 c) {
  if (flex.shown.x > 0.0) c = flexVivid(c, flex.shown.x * flexHaze);
  return flexLaid(flexDusk(c, gl_FragCoord.xy * flex.size.zw, flex.shown.y, flex.shown.z, flex.dim));
}
/** What a material gives for its colour: light as it is where a finish comes after, else the picture itself. The screen's own curve is the format's (sRGB). */
vec4 flexOut(vec3 c, float opaque) { return FLEX_STRAIGHT ? vec4(flexTone(c) * opaque, opaque) : vec4(c * opaque, opaque); }

/** A direction folded onto a square. */
vec2 flexFold(vec3 n) { n /= abs(n.x) + abs(n.y) + abs(n.z); vec2 p = n.z >= 0.0 ? n.xy : (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0); return p * 0.5 + 0.5; }
vec3 flexUnfold(vec2 e) { e = e * 2.0 - 1.0; vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y)); if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0); return normalize(n); }
/**
 * The second picture, for lines and hollows: which way a face lies, and by a number which lines it wants and whose it is.
 *   0          no line of its own, but what stands before it is outlined: ground, grass
 *   1          none, and none against it either: water
 *   2 to 31    an outline only: leaves on cards
 *   32 to 63   that and the boldest folds: crowns made of shapes
 *   64 to 127  outline, steps in depth, folds, and wherever the number changes, but no hollows: painted surfaces, faces
 *   128 to 255 everything: buildings, clothes, stones
 * Its alpha is how much of the pixel is covered; what writes 0 there takes no hollows (grass). What is seen through writes nothing at all, `vec4(0.0)`, blended as its colour is.
 */
vec4 flexInk(vec3 n, uint told) { return vec4(flexFold(normalize(mat3(flex.view) * n)), float(told) / 255.0, 1.0); }
#endif
