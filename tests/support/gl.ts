// A graphics card that draws nothing: three.js runs on it whole, so that what a view makes, sends, keeps and lets go of can be
// counted (`renderer.info`) without a browser. What a shader asks for is read from its text, or no picture would ever be sent.
import * as THREE from 'three';

const N = {
  FLOAT: 0x1406, FLOAT_VEC2: 0x8b50, FLOAT_VEC3: 0x8b51, FLOAT_VEC4: 0x8b52, FLOAT_MAT3: 0x8b5b, FLOAT_MAT4: 0x8b5c, INT: 0x1404, UNSIGNED_INT: 0x1405, UNSIGNED_INT_VEC4: 0x8dc8, BOOL: 0x8b56,
  SAMPLER_2D: 0x8b5e, SAMPLER_CUBE: 0x8b60, SAMPLER_3D: 0x8b5f, SAMPLER_2D_ARRAY: 0x8dc1, SAMPLER_2D_SHADOW: 0x8b62,
  NO_ERROR: 0, VERTEX_SHADER: 0x8b31, VERSION: 0x1f02, SHADING_LANGUAGE_VERSION: 0x8b8c, MAX_TEXTURE_IMAGE_UNITS: 0x8872, SCISSOR_BOX: 0x0c10, VIEWPORT: 0x0ba2, ACTIVE_UNIFORMS: 0x8b86, ACTIVE_ATTRIBUTES: 0x8b89, FRAMEBUFFER_COMPLETE: 0x8cd5, DRAW_FRAMEBUFFER_BINDING: 0x8ca6,
} as const;
const TYPES: Record<string, number> = { float: N.FLOAT, vec2: N.FLOAT_VEC2, vec3: N.FLOAT_VEC3, vec4: N.FLOAT_VEC4, mat3: N.FLOAT_MAT3, mat4: N.FLOAT_MAT4, int: N.INT, uint: N.UNSIGNED_INT, uvec4: N.UNSIGNED_INT_VEC4, bool: N.BOOL, sampler2D: N.SAMPLER_2D, samplerCube: N.SAMPLER_CUBE, sampler3D: N.SAMPLER_3D, sampler2DArray: N.SAMPLER_2D_ARRAY, sampler2DShadow: N.SAMPLER_2D_SHADOW };
/** What is left of a shader's text once its `#if`s are settled. */
function settled(text: string): string {
  const known = new Map<string, string>(), out: string[] = [], on: { is: boolean; was: boolean; above: boolean }[] = [];
  const worth = (e: string): boolean => {
    const js = e.replace(/\/\/.*$/, '').replace(/defined\s*\(?\s*(\w+)\s*\)?/g, (_, n: string) => (known.has(n) ? '1' : '0')).replace(/[A-Za-z_]\w*/g, (n) => (/^-?[\d.]+$/.test(known.get(n) ?? '') ? known.get(n)! : '0'));
    return !!new Function(`return (${js});`)();
  };
  for (const line of text.replace(/\/\*[\s\S]*?\*\//g, '').split('\n')) {
    const [, word, rest = ''] = /^\s*#\s*(ifdef|ifndef|if|elif|else|endif|define|undef)\b(.*)$/.exec(line) ?? [], live = on.every((x) => x.is), top = on[on.length - 1];
    if (word === 'ifdef' || word === 'ifndef' || word === 'if') ((is) => on.push({ is, was: is, above: live }))(live && (word === 'if' ? worth(rest) : known.has(rest.trim().split(/\s/)[0]) === (word === 'ifdef')));
    else if (word === 'elif') (top.is = top.above && !top.was && worth(rest)), (top.was ||= top.is);
    else if (word === 'else') (top.is = top.above && !top.was), (top.was = true);
    else if (word === 'endif') on.pop();
    else if (!live) continue;
    else if (word === 'define') ((m) => m && known.set(m[1], m[2].trim()))(/^\s*(\w+)(.*)$/.exec(rest));
    else if (word === 'undef') known.delete(rest.trim());
    else out.push(line);
  }
  return out.join('\n');
}
interface Said { name: string; type: number; size: number }
const saidIn = (text: string, word: string): Said[] => {
  const all = new Map<string, Said>();
  for (const [, type, names] of text.matchAll(new RegExp(`\\b${word}\\s+(?:highp\\s+|mediump\\s+|lowp\\s+)?(\\w+)\\s+([^;{}]+);`, 'g'))) if (TYPES[type]) for (const n of names.split(',')) {
    const [, name, many] = /^\s*(\w+)\s*(?:\[\s*(\w+)\s*\])?/.exec(n) ?? [];
    // (three.js leaves the lists of lamps there are none of, with no room in them)
    if (name && many !== '0') all.set(name, { name: many ? `${name}[0]` : name, type: TYPES[type], size: 1 });
  }
  return [...all.values()];
};
/** What a page has of a context that can be lost: `lose` and `restore` are what a browser would do. */
export interface Card {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  lose(): void;
  restore(): void;
}
export function cardOf(width = 320, height = 200): Card {
  const hears = new Map<string, ((e: unknown) => void)[]>(), says = (what: string): void => hears.get(what)?.forEach((f) => f({ type: what, preventDefault() {} }));
  const canvas = { width, height, style: {}, clientWidth: width, clientHeight: height, addEventListener: (what: string, f: (e: unknown) => void) => void hears.set(what, [...(hears.get(what) ?? []), f]), removeEventListener: (what: string, f: (e: unknown) => void) => void hears.set(what, (hears.get(what) ?? []).filter((x) => x !== f)) } as unknown as HTMLCanvasElement;
  const own: Record<string, unknown> = {
    canvas, drawingBufferWidth: width, drawingBufferHeight: height,
    getContextAttributes: () => ({ antialias: true, alpha: true, depth: true, stencil: false }), isContextLost: () => false, getError: () => 0,
    getExtension: (name: string) => (/anisotropic|color_buffer|texture_float_linear|parallel_shader|clip_control/.test(name) ? { COMPLETION_STATUS_KHR: 0x91b1, clipControlEXT() {} } : null),
    getSupportedExtensions: () => [],
    getParameter: (k: number) => (k === N.VERSION ? 'WebGL 2.0' : k === N.SHADING_LANGUAGE_VERSION ? 'WebGL GLSL ES 3.00' : k === N.SCISSOR_BOX || k === N.VIEWPORT ? new Int32Array([0, 0, width, height]) : k === N.MAX_TEXTURE_IMAGE_UNITS ? 16 : k === N.DRAW_FRAMEBUFFER_BINDING ? null : 16384),
    getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    createShader: (type: number) => ({ type, text: '' }), shaderSource: (s: { text: string }, text: string) => void (s.text = text), attachShader: (p: { of: { type: number; text: string }[] }, s: { type: number; text: string }) => void p.of.push(s), createProgram: () => ({ of: [] }),
    linkProgram: (p: { of: { type: number; text: string }[]; uniforms: Said[]; attributes: Said[] }) => void ((p.uniforms = saidIn(p.of.map((s) => settled(s.text)).join('\n'), 'uniform')), (p.attributes = saidIn(p.of.filter((s) => s.type === N.VERTEX_SHADER).map((s) => settled(s.text).replace(/\battribute /g, 'in ').replace(/(^|;)\s*in /gm, '$1\nattribute ')).join('\n'), 'attribute'))),
    getProgramParameter: (p: { uniforms: Said[]; attributes: Said[] }, k: number) => (k === N.ACTIVE_UNIFORMS ? p.uniforms.length : k === N.ACTIVE_ATTRIBUTES ? p.attributes.length : true),
    getActiveUniform: (p: { uniforms: Said[] }, i: number) => p.uniforms[i], getActiveAttrib: (p: { attributes: Said[] }, i: number) => p.attributes[i], getUniformLocation: (_: unknown, name: string) => ({ name }), getAttribLocation: (p: { attributes: Said[] }, name: string) => p.attributes.findIndex((a) => a.name === name),
    getShaderInfoLog: () => '', getProgramInfoLog: () => '', getShaderParameter: () => true, checkFramebufferStatus: () => N.FRAMEBUFFER_COMPLETE,
  };
  const gl = new Proxy(own, {
    get: (o, k: string) => (k in o ? o[k] : k in N ? N[k as keyof typeof N] : /^[A-Z][A-Z0-9_]*$/.test(k) ? (o[k] = 0x100000 + Object.keys(o).length) : (o[k] = k.startsWith('create') ? () => ({}) : () => undefined)),
  }) as unknown as WebGL2RenderingContext;
  return { canvas, gl, lose: () => says('webglcontextlost'), restore: () => says('webglcontextrestored') };
}
export function rendererOn(card: Card, o: THREE.WebGLRendererParameters = {}): THREE.WebGLRenderer {
  const r = new THREE.WebGLRenderer({ canvas: card.canvas, context: card.gl, antialias: true, ...o });
  return (r.shadowMap.enabled = true), r;
}
