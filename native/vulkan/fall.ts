// The shaders of what falls from the sky or drifts through the air. What it looks like is written once, in `src/three/fall.ts`; here is what stands at the head of that for Vulkan.
import { FALL_GLSL } from '../../src/three/fall';
import { COLOR, FRAGMENT, INK, instead, SHARED_AIR, VERTEX } from './heads';
import type { Shader } from './texts';

/** A card for each, its corners from their number; and a lens that has up the other way round. */
const corners = (text: string): string => `${VERTEX}#define position vec3(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0, 0.0)\n${instead(text.replace(/#include <\w+>/g, ''), ['2.0 / projectionMatrix[1][1]', '2.0 / abs(projectionMatrix[1][1])'])}`;
/** (nothing is thrown away: what hides nothing changes nothing, nor what would hide less than that past the edge of its card, and a card for the hand looks at depth later where a shader may throw away. It says nothing of lines either) */
const points = (text: string): string => `${COLOR}${INK('ink = vec4(0.0)')}${FRAGMENT}${instead(text.replace(/if \(hides < [\d.]+\) discard;/g, ''), [FALL_GLSL.air, `${SHARED_AIR}uniform vec3 uAbove, uBelow, uLine; uniform float uExpose; uniform vec4 uMore;`],
  ['  gl_FragColor = vec4(min(color, vec3(60.0)), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n  gl_FragColor = vec4(gl_FragColor.rgb * hides, hides * (1.0 - adds));', '  hides = max(hides, 0.0); vec4 c = flexOut(min(color, vec3(60.0)), hides); color0 = vec4(c.rgb, hides * (1.0 - adds)); TELL_INK;']).replace(/#include <\w+>/g, '')}`;
const both = (name: string, text: string): Shader[] => [{ name: `${name}_frag`, stage: 'frag', text: points(text), group: 'fall' }, { name: `${name}_ink_frag`, stage: 'frag', text: points(text), group: 'fall', defines: ['INK'] }];
export const FALLS: Shader[] = [
  { name: 'fall_vert', stage: 'vert', text: corners(FALL_GLSL.vertex), group: 'fall' }, ...both('fall', FALL_GLSL.fragment), { name: 'splash_vert', stage: 'vert', text: corners(FALL_GLSL.splashVertex), group: 'fall' }, ...both('splash', FALL_GLSL.splash),
  { name: 'driven_vert', stage: 'vert', text: corners(FALL_GLSL.sheetVertex), group: 'fall' }, ...both('driven', FALL_GLSL.sheet),
];
