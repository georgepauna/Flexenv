// What the sun does in water, for an eye that is in it: the net of light that waves throw on whatever lies there, and the shafts
// between. One card over the picture when the water is drawn; it wants to know how far off everything is (`Mirror.take`), and
// where that is not to be had nothing of it is seen.
import * as THREE from 'three';
import type { Look } from '../look';
import { AIR_GLSL } from './air';
import { SEEN_FAR_GLSL, type Mirror } from './mirror';
import { RIPPLE_GLSL } from './swell';

const SHAFTS = /* glsl */ `
#include <common>
${AIR_GLSL}${RIPPLE_GLSL}${SEEN_FAR_GLSL}
uniform mat4 uClip;
void main() {
  if (uSeen.z < 0.5) discard;
  vec2 uv = gl_FragCoord.xy * uSeen.xy; float z = seenFar(uv); vec3 way = (vec4((uv * 2.0 - 1.0 + vec2(uClip[2][0], uClip[2][1])) / vec2(uClip[0][0], uClip[1][1]) * z, -z, 0.0) * viewMatrix).xyz; float far = length(way), level = uUnder.y; vec3 at = cameraPosition + way, on = way / far, down = refract(-uSunTo, vec3(0.0, 1.0, 0.0), 0.75); float steep = max(-down.y, 0.3), sunny = smoothstep(0.0, 0.25, uSunTo.y), deep = level - at.y, net = 1.0;
#ifdef NET
  if (deep > 0.02 && z < 9e5) {
    float c = caustics(at.xz - down.xz * deep / steep, deep);
#if MANNER == 2
    c = 1.0 + 0.45 * smoothstep(1.55, 1.7, c);
#endif
    // (what the water between has taken of the thing it has taken of the light on it)
    net = 1.0 + (c - 1.0) * exp(-deep * 0.07) * (1.0 - airGone(at)) * sunny * 0.8;
  }
#endif
  // the shafts. They all run one way, so the picture has them meet where the sun is: how bright one is goes by which side of the eye it is on
  // and how far off it goes by, and four such distances are enough. A walk down the ray would even them all out
  if (on.y > 0.0) far = min(far, (level - cameraPosition.y) / on.y);
  float ahead = dot(on, down), aside = max(sqrt(1.0 - min(ahead * ahead, 1.0)), 0.02), sum = 0.0; vec3 side = (on - down * ahead) / aside;
  for (int i = 0; i < 4; i++) {
    float off = 1.3 * exp2(float(i) * 1.15), t = off / aside, under = level - cameraPosition.y - on.y * t; vec3 p = cameraPosition + side * off; vec2 e = p.xz - down.xz * (level - p.y) / steep;
    float s = textureLod(uRipple, e / 9.0 + float(i) * 0.31, 2.5).z * 0.55 + textureLod(uRipple, e / 23.0 + 0.4, 2.5).z * 0.45;
#if MANNER == 2
    s = smoothstep(0.42, 0.46, s);
#else
    s = smoothstep(0.05, 1.3, s);
#endif
    sum += s * exp(-uUnder.x * t * 0.7 - max(under, 0.0) * 0.09) * smoothstep(1.0, 1.3, far / t) * step(0.0, under);
  }
  vec3 beams = uUnderColor * sum * (MANNER == 2 ? 0.16 : 0.6) * (0.3 + 0.9 * pow(max(-ahead, 0.0), 2.0)) * sunny * smoothstep(0.0, 1.5, level - cameraPosition.y + 0.5);
  gl_FragColor = vec4(beams, net);
}`;
/** The card, which is to be shown only while the eye is under water. `net`: with the net of light too, where the materials of the place do not lay it (`uNet` of `Air`). */
export function shaftsOf(uniforms: Record<string, THREE.IUniform>, look: Look, mirror: Mirror, net: boolean): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...uniforms }, defines: { MANNER: { real: 0, painted: 1, toon: 2 }[look.water], ...(net ? { NET: 1 } : {}) }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: SHAFTS, transparent: true, depthTest: false, depthWrite: false,
    // (its colour is added, and by its fourth number what is there is made lighter or darker)
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor,
  }));
  (mesh.frustumCulled = false), (mesh.renderOrder = 3), (mesh.visible = false), (mesh.onBeforeRender = (r, _s, c) => mirror.take(r, c));
  return mesh;
}
