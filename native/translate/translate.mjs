// Makes C++ from the library's TypeScript, by the types the TypeScript compiler finds: a number is a double, a truth a
// bool, everything else a `js::V`; a function that is known where it is called is called directly; what is only ever
// used in place (the function given to `map`) is written in place. What it cannot say in C++ it names, and stops.
//
//   node native/translate/translate.mjs <entry.ts> <folder for the C++> [--ts <package.json beside a TypeScript 5>]
//                                       [--map <package>=<file.ts>] [--map <file.ts>=<another file.ts>] [--api <name>]
//
// Two rules of JavaScript that C++ does not have are kept here: operands and arguments are worked out from left to
// right (`inOrder`), and a module's own lines run once, after those of the modules it imports (`init`).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { apiOf } from './api.mjs';

const argv = process.argv.slice(2), at = argv.indexOf('--ts'), tsAt = at >= 0 ? argv.splice(at, 2)[1] : import.meta.url;
// `--map name=file` reads a package from a file of the project's own, and `--map src/a.ts=native/a.ts` one of its files from another.
const mapped = {}, instead = new Map();
for (let i; (i = argv.indexOf('--map')) >= 0; ) { const [, m] = argv.splice(i, 2), [from, to] = m.split('='), full = (p) => path.resolve(p).replaceAll('\\', '/'); /\.ts$/.test(from) ? instead.set(full(from), full(to)) : (mapped[from] = [full(to)]); }
// `--api name` writes `name.h` and `name.cpp` as well: what the entry file exports, for a game that knows nothing of JavaScript.
const apiAt = argv.indexOf('--api'), apiName = apiAt >= 0 ? argv.splice(apiAt, 2)[1] : undefined;
const [entry, outDir] = argv.filter((p) => !p.startsWith('--')).map((p) => path.resolve(p));
const ts = createRequire(tsAt)('typescript'), K = ts.SyntaxKind, TF = ts.TypeFlags, SF = ts.SymbolFlags;
const root = path.resolve(import.meta.dirname, '../..').replaceAll('\\', '/');
const options = {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], types: [],
  strict: true, skipLibCheck: true, noEmit: true, allowJs: true, checkJs: false, maxNodeModuleJsDepth: 9,
  // (the packages the geometry stands on are read as the code they are, not as their descriptions)
  paths: { 'polygon-clipping': [`${root}/node_modules/polygon-clipping/dist/polygon-clipping.esm.js`], splaytree: [`${root}/node_modules/splaytree/src/index.ts`], 'robust-predicates': [`${root}/node_modules/robust-predicates/esm/orient2d.js`], earcut: [`${root}/node_modules/earcut/src/earcut.js`], ...mapped },
};
const host = ts.createCompilerHost(options), readFile = host.readFile;
// Packages that native/js has a version of, with types, that gives the same to the last bit; `--packages` translates the packages themselves instead, to hold the two against each other.
const written = argv.includes('--packages') ? {} : { 'polygon-clipping/dist/polygon-clipping.esm.js': "const index = __native('clipping()');\nexport { index as default };\n" };
host.readFile = (f) => {
  const own = Object.keys(written).find((k) => f.endsWith(k));
  // (a splay tree says its keys are numbers where nobody says otherwise, and polygon-clipping, which has no types, keeps objects in it)
  return own ? written[own] : /splaytree\/src\/index\.ts$/.test(f) ? readFile(f).replace(/Key = number/g, 'Key = any') : readFile(f);
};
if (instead.size) host.resolveModuleNameLiterals = (names, from, redirected, opts) => names.map((n) => { const r = ts.resolveModuleName(n.text, from, opts, host), to = r.resolvedModule && instead.get(path.resolve(r.resolvedModule.resolvedFileName).replaceAll('\\', '/')); return to && to !== path.resolve(from).replaceAll('\\', '/') ? { resolvedModule: { ...r.resolvedModule, resolvedFileName: to, extension: '.ts' } } : r; });
const program = ts.createProgram([entry], options, host);
const ck = program.getTypeChecker();
const problems = new Map();
const where = (n) => { const f = n.getSourceFile(), p = f.getLineAndCharacterOfPosition(n.getStart()); return `${path.relative(root, f.fileName).replaceAll('\\', '/')}:${p.line + 1}`; };
const bad = (n, what) => { if (!problems.has(what)) problems.set(what, []); problems.get(what).push(where(n)); return { c: `(js::fail(${JSON.stringify(what)}), U)`, t: 'V', p: 2 }; };

// ---- modules, in the order in which their lines run ------------------------------------------------------------------
const isValueRef = (id) => { for (let n = id.parent; n; n = n.parent) { if (ts.isTypeNode(n) || ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) return ts.isExpressionWithTypeArguments(n) && n.parent.token === K.ExtendsKeyword && ts.isClassLike(n.parent.parent); if (ts.isStatement(n) || ts.isExpression(n) && !ts.isIdentifier(n)) return true; } return true; };
const usedAliases = new Set();
const modules = [], seen = new Set();
function visitModule(f) {
  if (seen.has(f)) return;
  seen.add(f);
  if (f.isDeclarationFile) throw new Error(`${f.fileName} says only what there is, not how it works`);
  const collect = (n) => { if (ts.isIdentifier(n) && !ts.isImportSpecifier(n.parent) && !ts.isImportClause(n.parent) && !ts.isNamespaceImport(n.parent) && isValueRef(n)) { const s = ts.isShorthandPropertyAssignment(n.parent) ? ck.getShorthandAssignmentValueSymbol(n.parent) : ts.isExportSpecifier(n.parent) ? ck.getExportSpecifierLocalTargetSymbol(n.parent) : ck.getSymbolAtLocation(n); if (s && s.flags & SF.Alias) usedAliases.add(s); } ts.forEachChild(n, collect); };
  collect(f);
  for (const s of f.statements) {
    if (!(ts.isImportDeclaration(s) || (ts.isExportDeclaration(s) && s.moduleSpecifier))) continue;
    if (ts.isExportDeclaration(s) ? s.isTypeOnly : s.importClause?.isTypeOnly) continue;
    if (ts.isImportDeclaration(s) && s.importClause) {
      const names = [], b = s.importClause.namedBindings;
      if (s.importClause.name) names.push(s.importClause);
      if (b) ts.isNamespaceImport(b) ? names.push(b) : names.push(...b.elements.filter((e) => !e.isTypeOnly));
      if (!names.some((n) => { const y = ck.getSymbolAtLocation(n.name); return usedAliases.has(y) && ck.getAliasedSymbol(y).flags & (SF.Value | SF.ValueModule); })) continue;
    }
    const target = ck.getSymbolAtLocation(s.moduleSpecifier)?.valueDeclaration;
    if (!target) throw new Error(`${where(s)}: no module there`);
    visitModule(target);
  }
  modules.push(f);
}
visitModule(program.getSourceFile(entry.replaceAll('\\', '/')));

// ---- types ----------------------------------------------------------------------------------------------------------
const all = (t, f) => (t.isUnion() ? t.types.every(f) : f(t));
const kindCache = new Map();
/** What a type is held as: d a double, b a bool, u nothing, V a value. */
function kindOf(t) {
  if (!t) return 'V';
  let k = kindCache.get(t);
  if (k) return k;
  if (t.flags & (TF.Any | TF.Unknown | TF.TypeParameter)) k = 'V';
  else if (all(t, (x) => x.flags & TF.NumberLike || (x.isIntersection() && x.types.some((y) => y.flags & TF.NumberLike)))) k = 'd';
  else if (all(t, (x) => x.flags & TF.BooleanLike)) k = 'b';
  else if (all(t, (x) => x.flags & (TF.Void | TF.Undefined | TF.Never))) k = 'u';
  else k = 'V';
  kindCache.set(t, k);
  return k;
}
const held = (t) => { const k = kindOf(t); return k === 'u' ? 'V' : k; };
const numeric = (t) => kindOf(t) === 'd' || !!(t.flags & TF.TypeParameter && t.getConstraint() && kindOf(t.getConstraint()) === 'd');
/** A number or nothing: nothing stays so where a number is asked for, or a parameter's default would not be taken. */
const maybeNumber = (t) => t.isUnion() && t.types.some((x) => x.flags & TF.Undefined) && t.types.every((x) => x.flags & (TF.Undefined | TF.NumberLike));
const typeOf = (n) => ck.getTypeAtLocation(n);
const TYPED = { Float32Array: 'float', Float64Array: 'double', Uint8Array: 'uint8_t', Uint16Array: 'uint16_t', Uint32Array: 'uint32_t', Int8Array: 'int8_t', Int16Array: 'int16_t', Int32Array: 'int32_t' };
const NAMED = { Array: 'array', ReadonlyArray: 'array', ArrayLike: 'array', IArguments: 'array', Map: 'map', ReadonlyMap: 'map', WeakMap: 'map', Set: 'set', ReadonlySet: 'set', WeakSet: 'set', RegExp: 'regexp', DataView: 'view', ArrayBuffer: 'buffer', Function: 'function', RegExpExecArray: 'found', RegExpMatchArray: 'found', String: 'string', Number: 'number',
  IterableIterator: 'array', ArrayIterator: 'array', MapIterator: 'array', SetIterator: 'array', Iterable: 'any' };
const inLib = (s) => !!s?.declarations?.some((d) => /\/lib\.[\w.]+\.d\.ts$/.test(d.getSourceFile().fileName));
function cat(t) {
  if (t.flags & TF.TypeParameter) return t.getConstraint() ? cat(t.getConstraint()) : 'any';
  if (t.flags & (TF.Any | TF.Unknown)) return 'any';
  if (t.flags & (TF.StringLike | TF.TemplateLiteral)) return 'string';
  if (t.flags & TF.NumberLike) return 'number';
  if (t.flags & TF.BooleanLike) return 'boolean';
  if (t.flags & (TF.Index | TF.IndexedAccess | TF.Conditional)) { const b = ck.getBaseConstraintOfType(t); return b && b !== t ? cat(b) : 'any'; }
  if (t.isUnion()) {
    const cs = new Set(t.types.filter((x) => !(x.flags & (TF.Undefined | TF.Null | TF.Void))).map(cat));
    return cs.size === 1 ? [...cs][0] : cs.size ? 'mixed' : 'any';
  }
  if (t.isIntersection()) return t.types.map(cat).find((c) => c !== 'object') ?? 'object';
  if (ck.isArrayType(t) || ck.isTupleType(t)) return 'array';
  const s = t.getSymbol();
  if (s && inLib(s)) { if (TYPED[s.name]) return 'typed'; if (NAMED[s.name]) return NAMED[s.name]; }
  return 'object';
}
const typedOf = (t) => { const s = new Set((t.isUnion() ? t.types : [t]).filter((x) => !(x.flags & (TF.Undefined | TF.Null))).map((x) => TYPED[x.getSymbol()?.name])); return s.size === 1 ? [...s][0] : undefined; };

// ---- names and what they stand for -----------------------------------------------------------------------------------
const bare = (n) => { while (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isSatisfiesExpression(n) || ts.isNonNullExpression(n) || ts.isTypeAssertionExpression(n)) n = n.expression; return n; };
const isFnExpr = (n) => ts.isArrowFunction(n) || ts.isFunctionExpression(n);
const isFn = (n) => isFnExpr(n) || ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n) || ts.isConstructorDeclaration(n) || ts.isGetAccessor(n) || ts.isSetAccessor(n);
const strings = new Map(), S = (s) => { if (!strings.has(s)) strings.set(s, strings.size); return strings.get(s); };
const note = (s) => (/^[\w .:#+-]{1,24}$/.test(s) ? `/*${s}*/` : '');
const Sv = (s) => `G.S[${S(s)}]${note(s)}`, Kv = (s) => `G.K[${S(s)}]${note(s)}`;
let ids = 0;
const uid = () => ++ids;
const clean = (s) => s.replace(/\W/g, '_');
const moduleName = new Map(modules.map((f) => [f, clean(path.relative(root, f.fileName).replaceAll('\\', '/').replace(/^src\//, '').replace(/^node_modules\//, 'npm/').replace(/\.(ts|js)$/, ''))]));
const inProgram = new Set(modules);

const ents = new Map(), fns = new Map(), classes = new Map();
const real = (s) => (s && s.flags & SF.Alias ? ck.getAliasedSymbol(s) : s);
const symOf = (id) => real(ts.isShorthandPropertyAssignment(id.parent) && id.parent.name === id ? ck.getShorthandAssignmentValueSymbol(id.parent) : ts.isExportSpecifier(id.parent) ? ck.getExportSpecifierLocalTargetSymbol(id.parent) : ck.getSymbolAtLocation(id));
const enclosing = (n) => { for (n = n.parent; n; n = n.parent) if (isFn(n) || ts.isSourceFile(n) || ts.isPropertyDeclaration(n) && !ts.isIdentifier(n.parent)) return n; };
/** The function something is in; a class's fields are set in its constructor, which is told by the class. */
const ownerOf = (n) => { const e = enclosing(n); return e && ts.isPropertyDeclaration(e) ? e.parent : e; };
function varOf(decl) {
  let v = ents.get(decl);
  if (v) return v;
  let top = decl;
  while (ts.isBindingElement(top) || ts.isObjectBindingPattern(top) || ts.isArrayBindingPattern(top)) top = top.parent;
  const isParam = ts.isParameter(top), list = isParam ? undefined : top.parent, stmt = list?.parent, own = ownerOf(decl);
  const global = !isParam && !!stmt && ts.isVariableStatement(stmt) && ts.isSourceFile(stmt.parent);
  const nameText = decl.name.text;
  v = { k: 'var', decl, name: global ? `G.${moduleName.get(decl.getSourceFile())}_${clean(nameText)}` : `${clean(nameText)}_${uid()}`, t: held(typeOf(decl.name)), global, owner: own, writes: 0, isVar: !isParam && !!list && ts.isVariableDeclarationList(list) && !(list.flags & ts.NodeFlags.BlockScoped), refs: [], end: isParam ? decl.pos : top.end, isParam };
  const init = !isParam && ts.isVariableDeclaration(decl) && decl.initializer && bare(decl.initializer);
  if (init && isFnExpr(init) && list.flags & ts.NodeFlags.Const) (v.fn = fnOf(init)), (v.fn.ent = v);
  if (init && global && list.flags & ts.NodeFlags.Const && v.t === 'd' && ts.isNumericLiteral(init)) v.literal = Number(init.text);
  // (`const { sin } = Math`, `const cos = Math.cos`: another name for the same)
  const from = ts.isBindingElement(decl) && !decl.initializer && decl.parent.parent.initializer && ts.isObjectBindingPattern(decl.parent) ? mathOf(decl.parent.parent.initializer) === '' && (decl.propertyName ?? decl.name).text : init ? mathOf(init) : undefined;
  if (from && (MATHF.has(from)) && list?.flags & ts.NodeFlags.Const) v.math = from;
  ents.set(decl, v);
  return v;
}
/** `Math.f`: its name; `Math` itself: nothing, and what is neither: undefined. */
function mathOf(n) {
  n = bare(n);
  const is = (m) => ts.isIdentifier(m) && m.text === 'Math' && !entOf(symOf(m));
  return is(n) ? '' : ts.isPropertyAccessExpression(n) && is(n.expression) ? n.name.text : undefined;
}
const MATHF = new Set(['floor', 'ceil', 'trunc', 'sqrt', 'abs', 'round', 'sign', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'exp', 'log', 'log2', 'cbrt', 'tanh', 'fround', 'clz32', 'min', 'max', 'hypot', 'atan2', 'pow', 'imul']);
function fnOf(node) {
  // (one method with several signatures is declared once for each, and only the last of them has the lines)
  if (ts.isMethodDeclaration(node) && !node.body && ts.isClassLike(node.parent)) { const still = (m) => !!m.modifiers?.some((x) => x.kind === K.StaticKeyword); node = node.parent.members.find((m) => ts.isMethodDeclaration(m) && m.body && still(m) === still(node) && nameOf(m.name) === nameOf(node.name)) ?? node; }
  let f = fns.get(node);
  if (f) return f;
  f = { k: 'fn', node, id: uid(), refs: [], free: new Set(), owner: ownerOf(node), usesThis: false, usesArgs: false };
  fns.set(node, f);
  if (ts.isFunctionDeclaration(node)) (f.ent = f), (f.name = ts.isSourceFile(node.parent) ? `${moduleName.get(node.getSourceFile())}_${clean(node.name?.text ?? 'default')}` : `${clean(node.name.text)}_${f.id}`), (f.end = node.end);
  return f;
}
function classOf(node) {
  let c = classes.get(node);
  if (!c) classes.set(node, (c = { k: 'class', node, name: `${moduleName.get(node.getSourceFile())}_${clean(node.name.text)}` }));
  return c;
}
/** What a name stands for: a variable, a function, a class; or nothing, where it is JavaScript's own. */
function entOf(sym) {
  const d = sym?.valueDeclaration ?? sym?.declarations?.[0];
  if (!d || !inProgram.has(d.getSourceFile())) return undefined;
  if (ts.isFunctionDeclaration(d)) { const impl = sym.declarations.find((x) => ts.isFunctionDeclaration(x) && x.body); return impl && fnOf(impl); }
  if (ts.isFunctionExpression(d)) return fnOf(d);
  if (ts.isClassDeclaration(d)) return classOf(d);
  if (ts.isVariableDeclaration(d) || ts.isBindingElement(d) || ts.isParameter(d)) return varOf(d);
  return undefined;
}
const within = (inner, outer) => { for (let n = inner; n; n = n.parent) if (n === outer) return true; return false; };

// ---- what is given to JavaScript's own functions and used in place -----------------------------------------------------
const CB = { map: ['VlV', 'V'], filter: ['VlV', 'b'], some: ['VlV', 'b'], every: ['VlV', 'b'], find: ['VlV', 'b'], findIndex: ['VlV', 'b'], forEach: ['VlV', 'u'], flatMap: ['VlV', 'V'], reduce: ['VVlV', 'V'], sort: ['VV', 'd'] };
/** The same for arrays of numbers, whose places are numbers and nothing else. */
const TCB = { map: ['dlV', 'd'], filter: ['dlV', 'b'], some: ['dlV', 'b'], every: ['dlV', 'b'], find: ['dlV', 'b'], findIndex: ['dlV', 'b'], forEach: ['dlV', 'u'], reduce: ['VdlV', 'V'], sort: ['dd', 'd'] }, MADE = ['VlV', 'd'];
/** The call a function is written into. */
function callOf(f) { let o = f; while (bare(o.parent) === f) o = o.parent; return o.parent; }
function spec(call, i) {
  const c = bare(call.expression);
  if (!ts.isPropertyAccessExpression(c)) return undefined;
  if (i === 1 && c.name.text === 'from' && ts.isIdentifier(c.expression) && c.expression.text === 'Array') return CB.map;
  if (i === 1 && c.name.text === 'from' && ts.isIdentifier(c.expression) && TYPED[c.expression.text]) return MADE;
  if (i === 0 && cat(typeOf(c.expression)) === 'typed') return Object.hasOwn(TCB, c.name.text) ? TCB[c.name.text] : undefined;
  if (i !== 0 || !Object.hasOwn(CB, c.name.text)) return undefined;
  const k = cat(typeOf(c.expression));
  if (k === 'array') return CB[c.name.text];
  return (k === 'map' || k === 'set') && c.name.text === 'forEach' ? ['VVV', 'u'] : undefined;
}

// ---- first look: who uses what, and how -------------------------------------------------------------------------------
for (const f of modules) {
  const look = (n) => {
    if (ts.isTypeNode(n) && !ts.isExpressionWithTypeArguments(n)) return;
    if (ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n) || ts.isImportDeclaration(n)) return;
    if (isFn(n) && n.body) fnOf(n);
    if (ts.isClassDeclaration(n)) classOf(n);
    if (n.kind === K.ThisKeyword) for (let o = n; o && !ts.isSourceFile(o); o = o.parent) { if (isFn(o)) { fnOf(o).usesThis = true; if (!ts.isArrowFunction(o)) break; } if (ts.isClassLike(o)) break; }
    if (ts.isIdentifier(n)) {
      if (n.text === 'arguments') { const o = enclosing(n); if (o && isFn(o)) fnOf(o).usesArgs = true; }
      const p = n.parent, naming = (ts.isPropertyAccessExpression(p) && p.name === n) || ((ts.isPropertyAssignment(p) || ts.isMethodDeclaration(p) || ts.isPropertyDeclaration(p) || ts.isGetAccessor(p)) && p.name === n) || (ts.isBindingElement(p) && p.propertyName === n) || ts.isLabeledStatement(p) || ts.isBreakOrContinueStatement(p);
      const e = naming ? undefined : entOf(symOf(n));
      if (e && e.k !== 'class') {
        const isDecl = (ts.isVariableDeclaration(p) || ts.isBindingElement(p) || ts.isParameter(p) || ts.isFunctionDeclaration(p) || ts.isFunctionExpression(p)) && p.name === n;
        if (!isDecl) {
          let o = n;
          while (o.parent && bare(o.parent) === n && o.parent !== n && !ts.isIdentifier(o.parent)) o = o.parent;
          const q = o.parent, call = ts.isCallExpression(q) && q.expression === o && !q.questionDotToken && !q.arguments.some(ts.isSpreadElement), given = ts.isCallExpression(q) && q.arguments.includes(o) && spec(q, q.arguments.indexOf(o));
          const ref = { node: n, in: ownerOf(n), how: call || given ? 'call' : 'value' };
          e.refs.push(ref);
          if (e.k === 'var') {
            let w = n;
            while (ts.isParenthesizedExpression(w.parent) || ts.isArrayLiteralExpression(w.parent) || ts.isSpreadElement(w.parent) || (ts.isShorthandPropertyAssignment(w.parent) || (ts.isPropertyAssignment(w.parent) && w.parent.initializer === w)) || ts.isObjectLiteralExpression(w.parent)) w = w.parent;
            const b = w.parent;
            if ((ts.isBinaryExpression(b) && b.left === w && b.operatorToken.kind >= K.FirstAssignment && b.operatorToken.kind <= K.LastAssignment) || ((ts.isPrefixUnaryExpression(b) || ts.isPostfixUnaryExpression(b)) && b.operand === w && (b.operator === K.PlusPlusToken || b.operator === K.MinusMinusToken)) || (ts.isForOfStatement(b) && b.initializer === w)) e.writes++, (ref.write = true), (ref.inHead = headOf(b));
          }
        }
      }
    }
    ts.forEachChild(n, look);
  };
  look(f);
}
/** The `for` whose third part this is in. */
function headOf(n) { for (let c = n; c.parent; c = c.parent) { if (ts.isForStatement(c.parent)) return c.parent.incrementor === c ? c.parent : undefined; if (ts.isStatement(c)) return undefined; } return undefined; }

/** Methods that some class made from theirs has its own of: which one is meant is known only when it is called. */
const overridden = new Set();
for (const c of classes.values()) for (let b = baseOf(c); b && !b.error; b = baseOf(b)) for (const m of c.node.members) {
  if (!m.name || m.modifiers?.some((x) => x.kind === K.StaticKeyword)) continue;
  for (const o of b.node.members) if (o.name && o.kind === m.kind && !ts.isPropertyDeclaration(m) && o.name.getText() === m.name.getText()) overridden.add(o);
}
// (and methods that one object is given another of, `o.press = …`, with those of the same name in the classes made from its class)
for (const f of modules) {
  const look = (n) => {
    if (ts.isBinaryExpression(n) && n.operatorToken.kind === K.EqualsToken && ts.isPropertyAccessExpression(n.left)) {
      const m = ck.getSymbolAtLocation(n.left.name)?.valueDeclaration;
      if (m && ts.isMethodDeclaration(m) && ts.isClassLike(m.parent)) for (const c of classes.values()) for (let b = c; b && !b.error; b = baseOf(b)) if (b.node === m.parent) {
        for (const o of c.node.members) if (o.name && ts.isMethodDeclaration(o) && o.name.getText() === m.name.getText()) overridden.add(o);
        break;
      }
    }
    ts.forEachChild(n, look);
  };
  look(f);
}

// ---- how each function is written -------------------------------------------------------------------------------------
for (const F of fns.values()) {
  const n = F.node;
  if (ts.isMethodDeclaration(n) || ts.isConstructorDeclaration(n) || ts.isAccessor(n)) { F.mode = ts.isObjectLiteralExpression(n.parent) ? 'heap' : 'method'; continue; }
  if (isFnExpr(n)) {
    let o = n;
    while (ts.isParenthesizedExpression(o.parent) || ts.isAsExpression(o.parent)) o = o.parent;
    if (!F.usesArgs && ts.isCallExpression(o.parent) && ((o.parent.expression === o && !o.parent.arguments.some(ts.isSpreadElement)) || (o.parent.arguments.includes(o) && spec(o.parent, o.parent.arguments.indexOf(o))))) { F.mode = 'inline'; continue; }
    if (F.ent?.global) { F.mode = 'top'; F.name = F.ent.name.replace(/^G\./, ''); continue; }
    F.mode = F.ent && !F.usesArgs ? 'lambda' : 'heap';
  } else F.mode = ts.isSourceFile(n.parent) ? 'top' : F.usesArgs ? 'heap' : 'lambda';
}
const entsAll = () => [...ents.values(), ...[...fns.values()].filter((f) => f.ent === f)];
const fnEnt = (e) => (e.k === 'fn' ? e : e.fn);
const startOf = (F) => F.node.getStart();
/** Between a use and the function that owns the name: is there one that is written apart? */
const varsIn = new Map();
for (const v of ents.values()) if (v.isVar && !v.global) { if (!varsIn.has(v.owner)) varsIn.set(v.owner, []); varsIn.get(v.owner).push(v); }
const crossesHeap = (ref, owner) => { for (let n = ref.in; n && n !== owner; n = ownerOf(n)) if (fns.get(n)?.mode === 'heap') return true; return false; };
for (const e of entsAll()) {
  if (e.global || e.math || (e.k === 'fn' && e.mode === 'top')) continue;
  for (const r of e.refs) for (let n = r.in; n && n !== e.owner; n = ownerOf(n)) fns.get(n)?.free.add(e);
}
for (let more = true; more; ) {
  more = false;
  for (const F of fns.values()) {
    if (F.mode !== 'lambda') continue;
    const e = F.ent, sf = F.node.getSourceFile();
    const ok = e.refs.every((r) => r.how === 'call' && !crossesHeap(r, e.owner) && (within(r.node, F.node) || r.node.getStart(sf) > F.node.end)) &&
      [...F.free].every((x) => x === e || (x.isParam || (x.k === 'fn' ? x.node.end : x.end) <= startOf(F)) && !(fnEnt(x)?.mode === 'heap' && x.k === 'fn' && startOf(x) > startOf(F)));
    if (!ok) (F.mode = 'heap'), (more = true);
  }
}
for (const F of fns.values()) if (F.mode === 'lambda') F.recursive = F.free.has(F.ent);
const blockOf = (n) => { for (n = n.parent; n; n = n.parent) if (ts.isBlock(n) || ts.isSourceFile(n) || ts.isCaseBlock(n) || ts.isForStatement(n) || ts.isForOfStatement(n)) return n; };
const hoistsIn = new Map(), laterFns = new Map();
const addTo = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
for (const F of fns.values()) if (F.mode === 'heap' && ts.isFunctionDeclaration(F.node)) addTo(laterFns, blockOf(F.node), F);
for (const F of fns.values()) {
  if (F.mode !== 'heap') continue;
  const made = ts.isFunctionDeclaration(F.node) ? blockOf(F.node).getStart() : startOf(F);
  for (const e of F.free) {
    const G = fnEnt(e);
    if (G === F && !e.writes) continue;
    if (G?.mode === 'top' || G?.mode === 'lambda') continue;
    e.captured = true;
    // (what a loop counts with in its own head is another variable in every round: its value is what is kept)
    const loop = e.k === 'var' && e.decl.parent?.parent, own = loop && ts.isForStatement(loop) && loop.initializer === e.decl.parent, written = own ? e.refs.some((r) => r.write && r.inHead !== loop) : e.writes > 0;
    const later = e.isParam ? false : e.k === 'fn' ? true : e.end > made;
    if (own && written) bad(e.decl, 'a loop counter that is changed in the loop and kept by a function');
    if (written || later) e.boxed = true;
    if (later) e.hoist = true;
  }
}
for (const e of entsAll()) if (e.hoist && e.boxed) addTo(hoistsIn, blockOf(e.k === 'fn' ? e.node : e.decl), e);

// ---- which numbers are whole ------------------------------------------------------------------------------------------
// A counter, an index, a length, a pattern of bits is held as an integer where nothing it is ever given could be
// anything else: `i` one that 32 bits hold, `l` what needs more. How many bits a number can need is reckoned along, and
// what could need more than the 53 a double has is one. So is what could be a minus nought.
const wholeOf = (e) => (e.k === 'var' && (e.t === 'i' || e.t === 'l') ? e.t : undefined);
const sizeOf = (x) => (Number.isInteger(x) && !Object.is(x, -0) && Math.abs(x) <= 2 ** 53 ? Math.ceil(Math.log2(Math.abs(x) + 1)) : undefined);
const numberIn = (n) => { n = bare(n); return ts.isNumericLiteral(n) ? Number(n.text) : ts.isPrefixUnaryExpression(n) && n.operator === K.MinusToken && ts.isNumericLiteral(bare(n.operand)) ? -Number(bare(n.operand).text) : undefined; };
/** What is counted up by a few at a time, round by round, does not get further than this while anyone waits. */
const COUNTED = 40, sumBits = (a, b) => (Math.max(a, b) + 1 <= 53 ? Math.max(a, b) + 1 : undefined), timesBits = (a, x) => (a + sizeOf(x) <= 53 && x ? a + sizeOf(x) : undefined);
/** How many bits a whole number needs at the most, or nothing where it may be no whole number. */
function whole(n) {
  n = bare(n);
  const lit = numberIn(n);
  if (lit !== undefined) return sizeOf(lit);
  switch (n.kind) {
    case K.Identifier: { const e = entOf(symOf(n)); return e && wholeOf(e) ? e.bits : undefined; }
    case K.PrefixUnaryExpression: return n.operator === K.TildeToken ? 31 : n.operator === K.PlusPlusToken || n.operator === K.MinusMinusToken ? whole(n.operand) : undefined;
    case K.PostfixUnaryExpression: return whole(n.operand);
    case K.ConditionalExpression: { const a = whole(n.whenTrue), b = whole(n.whenFalse); return a !== undefined && b !== undefined ? Math.max(a, b) : undefined; }
    case K.CallExpression: return ['Math.imul', 'Math.clz32'].includes(n.expression.getText()) ? 31 : undefined;
    case K.PropertyAccessExpression: { if (n.questionDotToken || ts.isOptionalChain(n)) return undefined; const c = cat(typeOf(n.expression)); return (n.name.text === 'length' && ['array', 'string', 'typed', 'found'].includes(c)) || (n.name.text === 'size' && (c === 'map' || c === 'set')) ? 31 : undefined; }
    case K.BinaryExpression: switch (n.operatorToken.kind) {
      case K.BarToken: case K.AmpersandToken: case K.CaretToken: case K.LessThanLessThanToken: case K.GreaterThanGreaterThanToken: return 31;
      case K.GreaterThanGreaterThanGreaterThanToken: return numberIn(n.right) >= 1 && numberIn(n.right) <= 31 ? 31 : 32;
      case K.PlusToken: case K.MinusToken: { const a = whole(n.left), b = whole(n.right); return a !== undefined && b !== undefined ? sumBits(a, b) : undefined; }
      case K.AsteriskToken: { const l = numberIn(n.left), r = numberIn(n.right), a = r > 0 ? whole(n.left) : l > 0 ? whole(n.right) : undefined; return a !== undefined ? timesBits(a, r > 0 ? r : l) : undefined; }
    }
  }
  return undefined;
}
{
  const could = [];
  for (const v of ents.values()) {
    if (v.t !== 'd' || v.boxed || v.global || v.isVar || v.literal !== undefined) continue;
    if (v.isParam) {
      const f = v.decl.parent, F = fns.get(f), sp = F?.mode === 'inline' && !v.writes && !v.decl.initializer && spec(callOf(f), callOf(f).arguments.findIndex((a) => bare(a) === f));
      if (sp && sp[0][f.parameters.indexOf(v.decl)] === 'l') (v.t = 'l'), (v.bits = 32);
      continue;
    }
    if (ts.isVariableDeclaration(v.decl) && v.decl.initializer && !ts.isForOfStatement(v.decl.parent.parent)) could.push(v), (v.t = 'i'), (v.bits = 0);
  }
  const kept = (v) => {
    let most = whole(v.decl.initializer);
    if (most === undefined) return undefined;
    for (const r of v.refs) {
      if (!r.write) continue;
      let w = r.node;
      while (bare(w.parent) === r.node) w = w.parent;
      const b = w.parent, op = ts.isBinaryExpression(b) && b.left === w ? b.operatorToken.kind : undefined;
      if (ts.isPrefixUnaryExpression(b) || ts.isPostfixUnaryExpression(b) || ((op === K.PlusEqualsToken || op === K.MinusEqualsToken) && Math.abs(numberIn(b.right)) <= 16 && Number.isInteger(numberIn(b.right)))) { most = Math.max(most, COUNTED); continue; }
      const is = op === K.EqualsToken ? whole(b.right) : [K.BarEqualsToken, K.AmpersandEqualsToken, K.CaretEqualsToken, K.LessThanLessThanEqualsToken, K.GreaterThanGreaterThanEqualsToken].includes(op) ? 31 : undefined;
      if (is === undefined) return undefined;
      most = Math.max(most, is);
    }
    return most;
  };
  // (all are taken for whole, and small, until one is found out, and then what stands on it is asked again)
  for (let more = true; more; ) {
    more = false;
    for (const v of could) {
      if (v.t === 'd') continue;
      const bits = kept(v);
      if (bits === undefined) (v.t = 'd'), (v.bits = undefined), (more = true);
      else if (bits > v.bits) (v.bits = bits), (v.t = bits > 31 ? 'l' : 'i'), (more = true);
    }
  }
}

// ---- what a function takes and gives ----------------------------------------------------------------------------------
function abi(F) {
  if (F.abi) return F.abi;
  const n = F.node, ps = n.parameters.filter((p) => !(ts.isIdentifier(p.name) && p.name.text === 'this'));
  const params = ps.map((p) => {
    const k = held(typeOf(p.name));
    return { node: p, k: p.dotDotDotToken ? 'V' : k === 'b' && p.initializer ? 'V' : ts.isIdentifier(p.name) ? k : 'V', rest: !!p.dotDotDotToken };
  });
  let ret = 'u';
  if (!ts.isConstructorDeclaration(n)) { const s = ck.getSignatureFromDeclaration(n), t = s && ck.getReturnTypeOfSignature(s); ret = t ? kindOf(t) : 'V'; }
  return (F.abi = { params: F.usesArgs ? [{ all: true, k: 'V', rest: true }] : params, named: params, ret });
}
// (`_0`: no member of a class is called so)
const CT = { raw: 'auto', d: 'double', b: 'bool', V: 'V', u: 'void', i: 'int32_t', l: 'int64_t', uu: 'uint32_t' };
const NONE = { d: 'UD', b: 'false', V: 'U', i: '0', l: '0' };

// ---- expressions: { c the code, t what it is held as (d b V i uu u), p 0 always the same, 1 reads, 2 does something } ---
const numLit = (x) => { if (Number.isNaN(x)) return 'NAN'; if (!Number.isFinite(x)) return x > 0 ? 'HUGE_VAL' : '(-HUGE_VAL)'; let s = Object.is(x, -0) ? '-0.0' : String(x); if (!/[.e]/.test(s)) s += '.0'; return x < 0 || Object.is(x, -0) ? `(${s})` : s; };
const D = (x) => ({ c: numLit(x), t: 'd', p: 0, lit: x });
const isNumE = (e) => e.t === 'd' || e.t === 'i' || e.t === 'l' || e.t === 'uu' || (e.t === 'V' && e.n);
const bitsOf = (e) => (e.lit !== undefined ? sizeOf(e.lit) : e.bits ?? (e.t === 'i' ? 31 : e.t === 'uu' ? 32 : e.t === 'l' ? COUNTED : e.i ? 32 : undefined));
/** The same as an integer of 64 bits, where it surely is one. */
const asInt = (e) => (e.t === 'l' ? e.c : e.t === 'i' || e.t === 'uu' ? `(int64_t)(${e.c})` : e.t !== 'd' ? undefined : Number.isInteger(e.lit) && !Object.is(e.lit, -0) && Math.abs(e.lit) < 2 ** 31 ? `INT64_C(${e.lit})` : e.i);
/** As a place in a list, where a minus nought is a nought. */
const asPlace = (e) => { const c = asInt(e) ?? (e.t === 'd' ? e.ix : undefined); return c && { c, t: 'l', p: e.p }; };
function conv(e, k) {
  if (k === 'u') return e.c;
  if (e.t === k) return e.c;
  if (e.t === 'u') return `(${e.c}, ${k === 'V' ? 'U' : k === 'd' ? 'UD' : 'false'})`;
  switch (k) {
    case 'd': return e.u ? 'UD' : e.t === 'V' ? (e.n || e.m ? `numOf(${e.c})` : `toNum(${e.c})`) : e.t === 'b' ? `(${e.c} ? 1.0 : 0.0)` : `(double)(${e.c})`;
    case 'V': return e.t === 'd' ? `num(${e.c})` : e.t === 'b' ? `boolean(${e.c})` : `num((double)(${e.c}))`;
    case 'l': return asInt(e) ?? `(int64_t)(${conv(e, 'd')})`;
    case 'b': return e.t === 'i' || e.t === 'l' || e.t === 'uu' ? `((${e.c}) != 0)` : `truthy(${e.c})`;
    case 'i': return e.lit !== undefined ? `(int32_t)${e.lit | 0}` : e.t === 'd' && e.i ? `(int32_t)(${e.i})` : e.t === 'uu' || e.t === 'l' ? `(int32_t)(${e.c})` : e.t === 'b' ? `(int32_t)(${e.c})` : `toInt32(${conv(e, 'd')})`;
  }
  throw new Error(`${e.t} as ${k}`);
}
const most = (...es) => Math.max(0, ...es.map((e) => e.p));
/** Things worked out from left to right, and then put together: apart, one after another, where one could be felt by another. */
function inOrder(es, ks, build, t, p = most(...es)) {
  const clash = es.some((a, i) => a.p === 2 && es.some((b, j) => i !== j && b.p >= 1));
  if (!clash) return { c: build(...es.map((e, i) => conv(e, ks[i]))), t, p };
  const names = es.map(() => `t${uid()}`);
  return { c: `[&]() -> ${CT[t]} { ${es.map((e, i) => (e.p === 0 ? '' : `const ${CT[ks[i]]} ${names[i]} = ${conv(e, ks[i])}; `)).join('')}${t === 'u' ? '' : 'return '}${build(...es.map((e, i) => (e.p === 0 ? conv(e, ks[i]) : names[i])))}; }()`, t, p: 2 };
}
const lam = (t, body) => `[&]() -> ${CT[t]} { ${body} }()`;
let cx; // the function that is being written: { ret, mod, chain }
const ic = () => `IC_[${cx.mod.ics++}]`;

/** One of Math's functions as a value. */
const mathValue = (f, n) => (f === 'min' || f === 'max' ? { c: `fnv(${f}Fn, 2, {})`, t: 'V', p: 0, n: false } : f === 'atan2' || f === 'pow' ? { c: `fnv(mathFn2<js::${f}>, 2, {})`, t: 'V', p: 0, n: false } : MATHS[f] && !/[(]/.test(MATHS[f]) ? { c: `fnv(mathFn<${MATHS[f].replace(/^std::|^js::(?=floor$|ceil$|trunc$)/, 'plain_')}>, 1, {})`, t: 'V', p: 0, n: false } : bad(n, `Math.${f} as a value`));
const readVar = (e) => {
  if (e.math) return mathValue(e.math, e.decl);
  const G = fnEnt(e);
  if (G && (G.mode === 'top' || (e.k === 'fn' && G.mode !== 'heap' && G.mode !== 'lambda'))) return { c: fnValue(G), t: 'V', p: 0 };
  if (G?.mode === 'lambda') throw new Error(`${e.name}: used as a value, and written in place`);
  if (e.literal !== undefined) return D(e.literal);
  const t = e.k === 'fn' ? 'V' : e.t, p = e.k === 'var' && (e.writes || e.isVar) ? 1 : 0;
  if (!e.boxed) return { c: e.name, t, p, bits: e.bits };
  return { c: t === 'd' ? `rawNum(unbox(${e.name}))` : t === 'b' ? `truthy(unbox(${e.name}))` : `unbox(${e.name})`, t, p: 1 };
};
const valued = new Map();
/** The value of a function that stands by itself: one for each, made before anything runs. */
function fnValue(F) { if (!valued.has(F)) valued.set(F, valued.size); return `G.FV[${valued.get(F)}]`; }

function ex(n) {
  const e = ex0(n);
  // (`m`, a number that may be missing, is one only where it is handed on as a double: compared as numbers, two that are missing would not be the same)
  if (e.t === 'V' && e.n === undefined && !(e.n = numeric(typeOf(n)))) e.m = maybeNumber(typeOf(n));
  return e;
}
const val = (n, k) => conv(ex(n), k);
function cond(n) {
  n = bare(n);
  if (ts.isPrefixUnaryExpression(n) && n.operator === K.ExclamationToken) { const e = cond(n.operand); return { c: `!${e.c}`, t: 'b', p: e.p }; }
  if (ts.isBinaryExpression(n) && (n.operatorToken.kind === K.AmpersandAmpersandToken || n.operatorToken.kind === K.BarBarToken)) { const a = cond(n.left), b = cond(n.right); return { c: `(${a.c} ${n.operatorToken.kind === K.BarBarToken ? '||' : '&&'} ${b.c})`, t: 'b', p: most(a, b) }; }
  const e = ex(n);
  return { c: e.t === 'b' ? `(${e.c})` : conv(e, 'b'), t: 'b', p: e.p };
}
const CONST = { undefined: { c: 'U', t: 'V', p: 0, u: true }, NaN: D(NaN), Infinity: D(Infinity) };
const isUndef = (n) => ((n = bare(n)), (ts.isIdentifier(n) && n.text === 'undefined' && !entOf(symOf(n))) || ts.isVoidExpression(n));
const isNullLit = (n) => bare(n).kind === K.NullKeyword;
const MATHS = { floor: 'js::floor', ceil: 'js::ceil', trunc: 'js::trunc', sqrt: 'std::sqrt', abs: 'std::fabs', round: 'js::round', sign: 'js::sign', sin: 'js::sin', cos: 'js::cos', tan: 'js::tan', asin: 'js::asin', acos: 'js::acos', atan: 'js::atan', exp: 'js::exp', log: 'js::log', log2: 'js::log2', cbrt: 'js::cbrt', tanh: 'js::tanh', fround: '(double)(float)', clz32: 'clz32' };
const NUMBERS = { 'Math.PI': Math.PI, 'Math.E': Math.E, 'Math.SQRT2': Math.SQRT2, 'Math.SQRT1_2': Math.SQRT1_2, 'Math.LN2': Math.LN2, 'Math.LN10': Math.LN10, 'Math.LOG2E': Math.LOG2E, 'Math.LOG10E': Math.LOG10E, 'Number.EPSILON': Number.EPSILON, 'Number.MAX_SAFE_INTEGER': Number.MAX_SAFE_INTEGER, 'Number.MIN_SAFE_INTEGER': Number.MIN_SAFE_INTEGER, 'Number.MAX_VALUE': Number.MAX_VALUE, 'Number.MIN_VALUE': Number.MIN_VALUE, 'Number.POSITIVE_INFINITY': Infinity, 'Number.NEGATIVE_INFINITY': -Infinity, 'Number.NaN': NaN };
const ownGlobal = (n) => ts.isIdentifier(n) && !entOf(symOf(n)) && !(symOf(n)?.flags & SF.ValueModule);

function ex0(n) {
  switch (n.kind) {
    case K.ParenthesizedExpression: { const e = ex(n.expression); return /^[\w.\[\]]+$/.test(e.c) ? e : { ...e, c: `(${e.c})` }; }
    case K.AsExpression: case K.SatisfiesExpression: case K.NonNullExpression: case K.TypeAssertionExpression: { const e = ex(n.expression); return e.t === 'V' ? { ...e, n: numeric(typeOf(n)) } : e; }
    case K.NumericLiteral: return D(Number(n.text));
    case K.StringLiteral: case K.NoSubstitutionTemplateLiteral: return { c: Sv(n.text), t: 'V', p: 0, n: false, s: n.text };
    case K.TrueKeyword: return { c: 'true', t: 'b', p: 0 };
    case K.FalseKeyword: return { c: 'false', t: 'b', p: 0 };
    case K.NullKeyword: return { c: 'N', t: 'V', p: 0, n: false };
    case K.ThisKeyword: return { c: 'me', t: 'V', p: 0, n: false };
    case K.RegularExpressionLiteral: { const m = /^\/(.*)\/(\w*)$/s.exec(n.text); regexes.push([m[1], m[2]]); return { c: `G.RE[${regexes.length - 1}]`, t: 'V', p: 0, n: false }; }
    case K.Identifier: {
      const e = entOf(symOf(n));
      if (e) return e.k === 'class' ? bad(n, 'a class used as a value') : readVar(e);
      if (n.text === 'arguments') return { c: 'arguments_', t: 'V', p: 1, n: false };
      if (Object.hasOwn(CONST, n.text)) return CONST[n.text];
      return bad(n, `the name ${n.text}`);
    }
    case K.TemplateExpression: return { ...concat([n.head.text && { c: Sv(n.head.text), t: 'V', p: 0 }, ...n.templateSpans.flatMap((s) => [ex(s.expression), s.literal.text && { c: Sv(s.literal.text), t: 'V', p: 0 }])].filter(Boolean), true) };
    case K.ArrayLiteralExpression: return arrayLit(n.elements);
    case K.ObjectLiteralExpression: return objectLit(n);
    case K.ArrowFunction: case K.FunctionExpression: return closure(fnOf(n));
    case K.PrefixUnaryExpression: return prefix(n);
    case K.PostfixUnaryExpression: return step(n.operand, n.operator === K.PlusPlusToken ? 1 : -1, true);
    case K.TypeOfExpression: if (ts.isIdentifier(n.expression) && ownGlobal(n.expression) && !Object.hasOwn(CONST, n.expression.text)) return { c: Sv('undefined'), t: 'V', p: 0, n: false }; { const e = ex(n.expression); return { c: `typeOf(${conv(e, 'V')})`, t: 'V', p: e.p, n: false }; }
    case K.VoidExpression: { const e = ex(n.expression); return e.p === 2 ? { c: `(${e.c}, U)`, t: 'V', p: 2, n: false } : CONST.undefined; }
    case K.DeleteExpression: { const o = bare(n.expression); if (ts.isPropertyAccessExpression(o)) return { c: `(removeKey(${val(o.expression, 'V')}, ${Sv(o.name.text)}), true)`, t: 'b', p: 2 }; return inOrder([ex(o.expression), ex(o.argumentExpression)], ['V', 'V'], (a, b) => `(removeKey(${a}, ${b}), true)`, 'b', 2); }
    case K.ConditionalExpression: {
      const q = cond(n.condition), a = ex(n.whenTrue), b = ex(n.whenFalse), t = isNumE(a) && isNumE(b) ? (asInt(a) && asInt(b) ? 'l' : 'd') : a.t === 'b' && b.t === 'b' ? 'b' : a.t === 'u' && b.t === 'u' ? 'u' : 'V';
      return { c: `(${q.c} ? ${conv(a, t)} : ${conv(b, t)})`, t, p: most(q, a, b), bits: t === 'l' ? Math.max(bitsOf(a), bitsOf(b)) : undefined };
    }
    case K.YieldExpression: // (see `running`)
      if (n.asteriskToken) return { c: `genRun(${val(n.expression, 'V')})`, t: 'V', p: 2, n: false };
      return n.expression ? bad(n, 'a yield that gives something') : { c: 'U', t: 'V', p: 0, n: false };
    case K.BinaryExpression: return binary(n);
    case K.PropertyAccessExpression: return chained(n, () => property(n));
    case K.ElementAccessExpression: return chained(n, () => element(n));
    case K.CallExpression: return chained(n, () => call(n));
    case K.NewExpression: return make(n);
    case K.SpreadElement: return bad(n, 'three dots here');
  }
  return bad(n, `the expression ${K[n.kind]}`);
}
const regexes = [];
/** Text put together: every part as it is written; what is text already is taken apart again, so that one new text is made and not many. */
function concat(es, template) {
  const parts = es.flatMap((e) => e.parts ?? [e]);
  if (template && parts.length === 1) parts.push({ c: Sv(''), t: 'V', p: 0 });
  return { c: `cat({${parts.map((e) => conv(e, 'V')).join(', ')}})`, t: 'V', p: most(...parts), n: false, parts };
}
const spreads = (list) => list.some(ts.isSpreadElement);
function arrayLit(els) {
  if (!spreads(els)) { const es = els.map((e) => (ts.isOmittedExpression(e) ? CONST.undefined : ex(e))); return { c: `array({${es.map((e) => conv(e, 'V')).join(', ')}})`, t: 'V', p: most(...es), n: false }; }
  if (els.length === 1) { const e = ex(through(els[0].expression)); return { c: `listOf(${conv(e, 'V')})`, t: 'V', p: Math.max(1, e.p), n: false }; }
  const t = `t${uid()}`;
  let p = 1, body = '', run = [];
  const flush = () => { if (run.length) body += `push(${t}, {${run.join(', ')}}); `; run = []; };
  for (const el of els) { if (ts.isSpreadElement(el)) { flush(); const e = ex(through(el.expression)); p = Math.max(p, e.p); body += `pushAll(${t}, ${conv(e, 'V')}); `; } else { const e = ex(el); p = Math.max(p, e.p); run.push(conv(e, 'V')); } }
  flush();
  return { c: lam('V', `const V ${t} = ptr(newArr(8)); ${body}return ${t};`), t: 'V', p, n: false };
}
const nameOf = (p) => (ts.isIdentifier(p) || ts.isStringLiteral(p) || ts.isPrivateIdentifier(p) || ts.isNoSubstitutionTemplateLiteral(p) ? p.text : ts.isNumericLiteral(p) ? String(Number(p.text)) : undefined);
const shapes = new Map();
const shapeNo = (keys) => { const k = JSON.stringify(keys); if (!shapes.has(k)) shapes.set(k, shapes.size), keys.forEach(S); return shapes.get(k); };
const propValue = (p) => (ts.isShorthandPropertyAssignment(p) ? ex(p.name) : ts.isPropertyAssignment(p) ? ex(p.initializer) : ts.isMethodDeclaration(p) ? closure(fnOf(p)) : bad(p, `${K[p.kind]} in an object`));
function objectLit(n) {
  const ps = n.properties, names = ps.map((p) => (p.name ? nameOf(p.name) : undefined));
  if (names.every((x) => x !== undefined) && new Set(names).size === names.length) { const es = ps.map(propValue); return { c: ps.length ? `object(G.Sh[${shapeNo(names)}], {${es.map((e) => conv(e, 'V')).join(', ')}})` : 'newObject()', t: 'V', p: most(...es), n: false }; }
  const t = `t${uid()}`;
  let p = 1, room = 0;
  const lay = (list) => list.map((q) => {
    if (ts.isSpreadAssignment(q)) {
      const s = bare(q.expression), lit = (x) => ts.isObjectLiteralExpression(bare(x)) && bare(x);
      if (ts.isConditionalExpression(s) && lit(s.whenTrue) && lit(s.whenFalse)) { const c = cond(s.condition); p = Math.max(p, c.p); const b = lay(lit(s.whenFalse).properties); return `if (${c.c}) { ${lay(lit(s.whenTrue).properties)} } ${b ? `else { ${b} } ` : ''}`; }
      if (ts.isBinaryExpression(s) && s.operatorToken.kind === K.AmpersandAmpersandToken && lit(s.right)) { const c = cond(s.left); p = Math.max(p, c.p); return `if (${c.c}) { ${lay(lit(s.right).properties)} } `; }
      const e = ex(q.expression);
      p = Math.max(p, e.p), (room += 6);
      return `spreadInto(${t}, ${conv(e, 'V')}); `;
    }
    room++;
    if (q.name && ts.isComputedPropertyName(q.name)) { const k = ex(q.name.expression), v = propValue(q); p = Math.max(p, k.p, v.p); const [a, b] = [`t${uid()}`, `t${uid()}`]; return `{ const V ${a} = ${conv(k, 'V')}; const V ${b} = ${conv(v, 'V')}; setKey(${t}, ${a}, ${b}); } `; }
    const v = propValue(q);
    p = Math.max(p, v.p);
    const b = `t${uid()}`;
    return `{ const V ${b} = ${conv(v, 'V')}; put(${t}, ${Kv(nameOf(q.name))}, ${b}, ${ic()}); } `;
  }).join('');
  const body = lay(ps);
  return { c: lam('V', `const V ${t} = ptr(objOf(rt().plain, ${Math.max(4, Math.min(40, room))})); ${body}return ${t};`), t: 'V', p, n: false };
}

function prefix(n) {
  const op = n.operator;
  if (op === K.PlusPlusToken || op === K.MinusMinusToken) return step(n.operand, op === K.PlusPlusToken ? 1 : -1, false);
  if (op === K.ExclamationToken) return cond(n);
  const e = ex(n.operand);
  if (op === K.TildeToken) return { c: `(~${conv(e, 'i')})`, t: 'i', p: e.p };
  if (op === K.PlusToken) return { c: conv(e, 'd'), t: 'd', p: e.p };
  return e.lit !== undefined ? D(-e.lit) : { c: `(-${conv(e, 'd')})`, t: 'd', p: e.p };
}
const stringy = (e, n) => cat(typeOf(n)) === 'string' || !!e.parts;
function arith(op, a, b, an, bn) {
  const both = (f) => inOrder([a, b], ['d', 'd'], f, 'd');
  const x64 = asInt(a), y64 = asInt(b), ints = isNumE(a) && isNumE(b) && x64 && y64 && !(a.lit !== undefined && b.lit !== undefined);
  const sum = ints && (op === K.PlusToken || op === K.MinusToken) ? sumBits(bitsOf(a), bitsOf(b)) : undefined, times = ints && op === K.AsteriskToken ? (b.lit > 0 ? timesBits(bitsOf(a), b.lit) : a.lit > 0 ? timesBits(bitsOf(b), a.lit) : undefined) : undefined;
  if (sum !== undefined) return { ...inOrder([a, b], ['l', 'l'], (x, y) => `(${x} ${op === K.PlusToken ? '+' : '-'} ${y})`, 'l'), bits: sum };
  if (times !== undefined) return { ...inOrder([a, b], ['l', 'l'], (x, y) => `(${x} * ${y})`, 'l'), bits: times };
  if (ints && op === K.PercentToken && a.p < 2 && b.p < 2) return { ...both((x, y) => `mod(${x}, ${y})`), ix: `irem(${x64}, ${y64})`, ...(b.lit ? { eq: `irem(${x64}, ${y64})` } : {}) };
  switch (op) {
    case K.PlusToken:
      if (isNumE(a) && isNumE(b)) return both((x, y) => `(${x} + ${y})`);
      if ((an && stringy(a, an)) || (bn && stringy(b, bn))) return concat([a.parts && an && stringy(a, an) ? a : { ...a, parts: undefined }, { ...b, parts: undefined }]);
      return { ...inOrder([a, b], ['V', 'V'], (x, y) => `add(${x}, ${y})`, 'V'), n: false };
    case K.MinusToken: return both((x, y) => `(${x} - ${y})`);
    case K.AsteriskToken: return both((x, y) => `(${x} * ${y})`);
    case K.SlashToken: return both((x, y) => `(${x} / ${y})`);
    case K.PercentToken: return both((x, y) => `mod(${x}, ${y})`);
    case K.AsteriskAsteriskToken: return both((x, y) => `js::pow(${x}, ${y})`);
    case K.BarToken: return inOrder([a, b], ['i', 'i'], (x, y) => `(${x} | ${y})`, 'i');
    case K.AmpersandToken: return inOrder([a, b], ['i', 'i'], (x, y) => `(${x} & ${y})`, 'i');
    case K.CaretToken: return inOrder([a, b], ['i', 'i'], (x, y) => `(${x} ^ ${y})`, 'i');
    case K.LessThanLessThanToken: return inOrder([a, b], ['i', 'i'], (x, y) => `(int32_t)((uint32_t)(${x}) << ((${y}) & 31))`, 'i');
    case K.GreaterThanGreaterThanToken: return inOrder([a, b], ['i', 'i'], (x, y) => `((${x}) >> ((${y}) & 31))`, 'i');
    case K.GreaterThanGreaterThanGreaterThanToken: return inOrder([a, b], ['i', 'i'], (x, y) => `((uint32_t)(${x}) >> ((${y}) & 31))`, 'uu');
  }
}
const COMPOUND = { [K.PlusEqualsToken]: K.PlusToken, [K.MinusEqualsToken]: K.MinusToken, [K.AsteriskEqualsToken]: K.AsteriskToken, [K.SlashEqualsToken]: K.SlashToken, [K.PercentEqualsToken]: K.PercentToken, [K.AsteriskAsteriskEqualsToken]: K.AsteriskAsteriskToken, [K.BarEqualsToken]: K.BarToken, [K.AmpersandEqualsToken]: K.AmpersandToken, [K.CaretEqualsToken]: K.CaretToken, [K.LessThanLessThanEqualsToken]: K.LessThanLessThanToken, [K.GreaterThanGreaterThanEqualsToken]: K.GreaterThanGreaterThanToken, [K.GreaterThanGreaterThanGreaterThanEqualsToken]: K.GreaterThanGreaterThanGreaterThanToken };
const TESTS = { number: 'isNum', string: 'isStr', function: 'isFn', undefined: 'isU', boolean: 'isBool' };
function equal(l, r, strict) {
  for (const [x, y] of [[l, r], [r, l]]) {
    if (isUndef(y) || isNullLit(y)) {
      const e = ex(x);
      if (e.t === 'b' || e.t === 'i' || e.t === 'l' || e.t === 'uu') return { c: `(${e.c}, false)`, t: 'b', p: e.p };
      return { c: `${!strict ? 'nullish' : isUndef(y) ? 'isU' : 'isNull'}(${conv(e, 'V')})`, t: 'b', p: e.p };
    }
    const T = bare(x), lit = bare(y);
    if (ts.isTypeOfExpression(T) && ts.isStringLiteral(lit) && TESTS[lit.text] && !(ts.isIdentifier(T.expression) && ownGlobal(T.expression))) { const e = ex(T.expression); return { c: `${TESTS[lit.text]}(${conv(e, 'V')})`, t: 'b', p: e.p }; }
  }
  const a = ex(l), b = ex(r);
  const A = a.eq ? { c: a.eq, t: 'l', p: a.p } : a, B = b.eq ? { c: b.eq, t: 'l', p: b.p } : b;
  if (isNumE(a) && isNumE(b) && asInt(A) && asInt(B)) return inOrder([A, B], ['l', 'l'], (x, y) => `(${x} == ${y})`, 'b');
  if (isNumE(a) && isNumE(b)) return inOrder([a, b], ['d', 'd'], (x, y) => `(${x} == ${y})`, 'b');
  if (a.t === 'b' && b.t === 'b') return inOrder([a, b], ['b', 'b'], (x, y) => `((${x}) == (${y}))`, 'b');
  return inOrder([a, b], ['V', 'V'], (x, y) => `same(${x}, ${y})`, 'b');
}
function binary(n) {
  const op = n.operatorToken.kind, l = n.left, r = n.right;
  if (op === K.EqualsToken) return assign(l, () => ex(r), r);
  if (COMPOUND[op]) return change(l, (had) => arith(COMPOUND[op], had, ex(r), l, r));
  if (op === K.QuestionQuestionEqualsToken || op === K.BarBarEqualsToken || op === K.AmpersandAmpersandEqualsToken) return change(l, (had) => ex(r), op);
  switch (op) {
    case K.CommaToken: { const a = ex(l), b = ex(r); return { ...b, c: `((void)(${a.c}), ${b.c})`, p: most(a, b), lit: undefined, bits: b.bits, i: undefined, ix: undefined, eq: undefined, parts: undefined }; }
    case K.EqualsEqualsEqualsToken: case K.EqualsEqualsToken: return equal(l, r, op === K.EqualsEqualsEqualsToken);
    case K.ExclamationEqualsEqualsToken: case K.ExclamationEqualsToken: { const e = equal(l, r, op === K.ExclamationEqualsEqualsToken); return { c: `!${/^\w+\(|^\(/.test(e.c) ? e.c : `(${e.c})`}`, t: 'b', p: e.p }; }
    case K.LessThanToken: case K.GreaterThanToken: case K.LessThanEqualsToken: case K.GreaterThanEqualsToken: {
      const s = { [K.LessThanToken]: '<', [K.GreaterThanToken]: '>', [K.LessThanEqualsToken]: '<=', [K.GreaterThanEqualsToken]: '>=' }[op], a = ex(l), b = ex(r);
      if (isNumE(a) && isNumE(b) && asInt(a) && asInt(b)) return inOrder([a, b], ['l', 'l'], (x, y) => `(${x} ${s} ${y})`, 'b');
      if (isNumE(a) || isNumE(b)) return inOrder([a, b], ['d', 'd'], (x, y) => `(${x} ${s} ${y})`, 'b');
      // (2 is what cannot be compared, and is neither less nor more nor the same)
      return inOrder([a, b], ['V', 'V'], (x, y) => ({ '<': `(order(${x}, ${y}) == -1)`, '>': `(order(${x}, ${y}) == 1)`, '<=': `(order(${x}, ${y}) <= 0)`, '>=': `(order(${y}, ${x}) <= 0)` })[s], 'b');
    }
    case K.InKeyword: return inOrder([ex(l), ex(r)], ['V', 'V'], (k, o) => `hasKey(${o}, ${k})`, 'b', 1);
    case K.InstanceOfKeyword: {
      const e = ex(l), c = bare(r), k = ts.isIdentifier(c) && entOf(symOf(c));
      if (k?.k === 'class') return { c: `instanceOf(${conv(e, 'V')}, G.${k.name}_0proto)`, t: 'b', p: Math.max(1, e.p) };
      if (ts.isIdentifier(c) && /^(Range|Type|Syntax)Error$/.test(c.text)) return { c: `instanceOf(${conv(e, 'V')}, errorNamed("${c.text}"))`, t: 'b', p: Math.max(1, e.p) };
      if (ts.isIdentifier(c) && c.text === 'Error') return { c: `instanceOf(${conv(e, 'V')}, rt().errorProto)`, t: 'b', p: Math.max(1, e.p) };
      if (ts.isIdentifier(c) && TYPED[c.text]) return { c: `isTyped(${conv(e, 'V')}, TypedOf<${TYPED[c.text]}>::k)`, t: 'b', p: e.p };
      return bad(n, `instanceof ${c.getText()}`);
    }
    case K.AmpersandAmpersandToken: case K.BarBarToken: {
      const and = op === K.AmpersandAmpersandToken, a = ex(l), b = ex(r), p = most(a, b);
      if (a.t === 'b' && b.t === 'b') return { c: `(${a.c} ${and ? '&&' : '||'} ${b.c})`, t: 'b', p };
      if (a.t === 'b') return and ? { c: `(${a.c} ? ${conv(b, 'V')} : F)`, t: 'V', p, n: false } : { c: `(${a.c} ? T : ${conv(b, 'V')})`, t: 'V', p, n: false };
      const t = isNumE(a) && isNumE(b) ? 'd' : 'V', x = `t${uid()}`;
      return { c: lam(t, `const ${CT[t]} ${x} = ${conv(a, t)}; return truthy(${x}) ? ${and ? conv(b, t) : x} : ${and ? x : conv(b, t)};`), t, p, n: t === 'V' ? false : undefined };
    }
    case K.QuestionQuestionToken: {
      const a = ex(l), b = ex(r), n1 = numeric(typeOf(n));
      if (b.p === 0) return { c: `orElse(${conv(a, 'V')}, ${conv(b, 'V')})`, t: 'V', p: a.p, n: n1 };
      const x = `t${uid()}`;
      return { c: lam('V', `const V ${x} = ${conv(a, 'V')}; return nullish(${x}) ? ${conv(b, 'V')} : ${x};`), t: 'V', p: most(a, b), n: n1 };
    }
  }
  const e = arith(op, ex(l), ex(r), l, r);
  return e ?? bad(n, `the operator ${K[op]}`);
}

// ---- lists of numbers, looked at once ---------------------------------------------------------------------------------
/**
 * What a name that never changes holds of a typed array, read once beside it: where its numbers lie and how many there are.
 * So that a read in a loop is a read, and does not ask again what it reads from.
 */
const lookOf = (on) => {
  const n = bare(on), v = ts.isIdentifier(n) ? entOf(symOf(n)) : undefined;
  return v?.k === 'var' && kindLooked(v) ? `${v.name}l` : undefined;
};
const kindLooked = (v) => {
  if (v.look === undefined) { const T = v.t === 'V' && !v.boxed && !v.global && !v.writes && !v.isVar && !v.math && !v.fn && ck.getNonNullableType(typeOf(v.decl.name)); v.look = T && cat(T) === 'typed' ? (typedOf(T) ?? false) : false; }
  return v.look;
};
/** Where such a look would stand; `looked` puts it there in a function that has a use for it. */
const lookHere = (v) => (v.k === 'var' && kindLooked(v) ? `/*look ${v.name} ${v.look}*/` : '');
function looked(text) {
  const used = new Set(text.match(/\w+_\d+l\b/g));
  return text.replace(/\/\*look (\w+) (\w+)\*\//g, (_, name, e) => (used.has(`${name}l`) ? `const Look<${e}> ${name}l(${name}); const Held ${name}h(${name}); ` : ''));
}

// ---- setting ----------------------------------------------------------------------------------------------------------
const setVar = (e, v) => ({ ...setVar1(e, v), bits: e.bits });
const setVar1 = (e, v) => {
  if (e.literal !== undefined) throw new Error(`${e.name} is set`);
  if (!e.boxed) return { c: `(${e.name} = ${conv(v, e.t)})`, t: e.t, p: 2 };
  return { c: e.t === 'd' ? `rawNum(unbox(${e.name}) = ${conv(v, 'V')})` : e.t === 'b' ? `truthy(unbox(${e.name}) = ${conv({ c: conv(v, 'b'), t: 'b' }, 'V')})` : `(unbox(${e.name}) = ${conv(v, 'V')})`, t: e.t, p: 2 };
};
/** Sets a property of something, both already code. */
function setProp(o, name, v, on) {
  if (cat(typeOf(on)) === 'array' && name === 'length') return inOrder([o, v], ['V', 'd'], (a, b) => `setLength(${a}, ${b})`, 'u', 2);
  if (isNumE(v)) return inOrder([o, v], ['V', 'd'], (a, b) => `setd(${a}, ${Kv(name)}, ${b}, ${ic()})`, 'd', 2);
  if (v.t === 'b') return inOrder([o, v], ['V', 'b'], (a, b) => `setb(${a}, ${Kv(name)}, ${b}, ${ic()})`, 'b', 2);
  return { ...inOrder([o, v], ['V', 'V'], (a, b) => `setv(${a}, ${Kv(name)}, ${b}, ${ic()})`, 'V', 2) };
}
function setEl(o, k, v, on, kn) {
  const T = typeOf(on), c = cat(T), e = c === 'typed' && typedOf(T);
  const at = asPlace(k), look = e && lookOf(on);
  if (look && at) return inOrder([at, v], ['l', 'd'], (i, x) => `tseti(${look}, ${i}, ${x})`, 'd', 2);
  if (look) return inOrder([k, v], ['d', 'd'], (i, x) => `tset(${look}, ${i}, ${x})`, 'd', 2);
  if (e && at) return inOrder([o, at, v], ['V', 'l', 'd'], (a, i, x) => `tseti<${e}>(${a}, ${i}, ${x})`, 'd', 2);
  if (e) return inOrder([o, k, v], ['V', 'd', 'd'], (a, i, x) => `tset<${e}>(${a}, ${i}, ${x})`, 'd', 2);
  if (k.s !== undefined) return setProp(o, k.s, v, on);
  if (isNumE(k) && c === 'array' && at) return { ...inOrder([o, at, v], ['V', 'l', 'V'], (a, i, x) => `setIdxi(${a}, ${i}, ${x})`, 'V', 2), n: isNumE(v) };
  if (isNumE(k) && c === 'array') return { ...inOrder([o, k, v], ['V', 'd', 'V'], (a, i, x) => `setIdx(${a}, ${i}, ${x})`, 'V', 2), n: isNumE(v) };
  return { ...inOrder([o, k, v], ['V', 'V', 'V'], (a, i, x) => `setKeyV(${a}, ${i}, ${x})`, 'V', 2), n: isNumE(v) };
}
function assign(target, value, from) {
  target = bare(target);
  if (ts.isIdentifier(target)) return setVar(entOf(symOf(target)), value());
  if (ts.isPropertyAccessExpression(target)) return setProp(ex(target.expression), target.name.text, value(), target.expression);
  if (ts.isElementAccessExpression(target)) return setEl(ex(target.expression), ex(target.argumentExpression), value(), target.expression, target.argumentExpression);
  const t = `t${uid()}`, F = bare(from);
  if (ts.isArrayLiteralExpression(target) && ts.isArrayLiteralExpression(F) && !spreads(F.elements) && !spreads(target.elements) && target.elements.length === F.elements.length) {
    // (two names that change places need no array)
    const es = F.elements.map((e) => ex(e)), ns = es.map(() => `t${uid()}`), k = (e) => (isNumE(e) ? 'd' : e.t === 'b' ? 'b' : 'V');
    return { c: lam('u', es.map((e, i) => `const ${CT[k(e)]} ${ns[i]} = ${conv(e, k(e))}; `).join('') + target.elements.map((x, i) => `${assign(x, () => ({ c: ns[i], t: k(es[i]), p: 0 }), x).c};`).join(' ')), t: 'u', p: 2 };
  }
  return { c: lam('V', `const V ${t} = ${conv(value(), 'V')}; ${unpackTo(target, t)} return ${t};`), t: 'V', p: 2, n: false };
}
/** `[a, b.c] = t`: what is in t, given to what stands there already. */
function unpackTo(target, t) {
  if (ts.isArrayLiteralExpression(target)) return target.elements.map((x, i) => { if (ts.isOmittedExpression(x)) return ''; if (ts.isSpreadElement(x)) return `${assign(x.expression, () => ({ c: `arrSlice(${t}, num(${i}.0), U)`, t: 'V', p: 1 }), x).c};`; return `${assign(x, () => ({ c: `idx(${t}, ${i}.0)`, t: 'V', p: 1, n: numeric(typeOf(x)) }), x).c};`; }).join(' ');
  return target.properties.map((p) => { const to = ts.isShorthandPropertyAssignment(p) ? p.name : p.initializer; return `${assign(to, () => ({ c: `get(${t}, ${Kv(nameOf(p.name))}, ${ic()})`, t: 'V', p: 1, n: numeric(typeOf(to)) }), to).c};`; }).join(' ');
}
/** Reads, works out, sets: `+=` and its like, and with `only` those that set only sometimes. */
function change(target, work, only, post) {
  target = bare(target);
  const pre = [], hold = (e, k) => { if (e.p === 0) return { ...e, c: conv(e, k), t: k }; const t = `t${uid()}`; pre.push(`const ${CT[k]} ${t} = ${conv(e, k)};`); return { c: t, t: k, p: 0, n: e.n, m: e.m }; };
  let get, set;
  if (ts.isIdentifier(target)) { const v = entOf(symOf(target)); (get = () => ({ ...readVar(v), p: 1, n: numeric(typeOf(target)) })), (set = (e) => setVar(v, e)); }
  else if (ts.isPropertyAccessExpression(target)) { const o = hold(ex(target.expression), 'V'); (get = () => ({ ...readProp(o, target), n: numeric(typeOf(target)) })), (set = (e) => setProp(o, target.name.text, e, target.expression)); }
  else { const o = hold(ex(target.expression), 'V'), k0 = ex(target.argumentExpression), k = k0.s !== undefined ? k0 : (asPlace(k0) && isNumE(k0) ? hold(asPlace(k0), 'l') : hold(k0, isNumE(k0) ? 'd' : 'V')); (get = () => ({ ...readEl(o, k, target.expression), n: numeric(typeOf(target)) })), (set = (e) => setEl(o, k, e, target.expression)); }
  if (only) {
    const t = `t${uid()}`, had = get(), test = only === K.QuestionQuestionEqualsToken ? `!nullish(${t})` : only === K.BarBarEqualsToken ? `truthy(${t})` : `!truthy(${t})`;
    return { c: lam('V', `${pre.join(' ')} const V ${t} = ${conv(had, 'V')}; if (${test}) return ${t}; return ${conv(set(work()), 'V')};`), t: 'V', p: 2, n: false };
  }
  if (post) { const t = `t${uid()}`; return { c: lam('d', `${pre.join(' ')} const double ${t} = ${conv(get(), 'd')}; ${set(work({ c: t, t: 'd', p: 0 })).c}; return ${t};`), t: 'd', p: 2 }; }
  const e = set(work(get()));
  return pre.length ? { c: lam(e.t, `${pre.join(' ')} ${e.t === 'u' ? '' : 'return '}${e.c};`), t: e.t, p: 2, n: e.n, m: e.m } : e;
}
function step(target, by, post) {
  const v = ts.isIdentifier(bare(target)) && entOf(symOf(bare(target)));
  if (v && wholeOf(v)) return { c: post ? `postAddi(${v.name}, ${by})` : `(${v.name} += ${by})`, t: v.t, p: 2, bits: v.bits };
  if (v && v.t === 'd' && !v.boxed) return { c: post ? `postAdd(${v.name}, ${numLit(by)})` : `(${v.name} += ${numLit(by)})`, t: 'd', p: 2 };
  return change(target, (had) => ({ c: `(${conv({ ...had, n: had.t === 'V' ? had.n : undefined }, 'd')} + ${numLit(by)})`, t: 'd', p: 1 }), undefined, post);
}

// ---- reading ----------------------------------------------------------------------------------------------------------
/** `a?.b.c`: what comes after a missing thing is not looked at. The steps are written one after another in a function of their own. */
function chained(n, f) {
  if (!ts.isOptionalChain(n)) return f();
  if (cx.chain) return f();
  // (one question at the very end needs no function)
  if (n.questionDotToken && ts.isPropertyAccessExpression(n)) { const o = ex(n.expression), c = cat(ck.getNonNullableType(typeOf(n.expression))); const d = declOf(n); if (!d && !['array', 'string', 'map', 'set', 'typed'].includes(c)) return { c: `getq(${conv(o, 'V')}, ${Kv(n.name.text)}, ${ic()})`, t: 'V', p: Math.max(1, o.p), n: false }; }
  const had = cx.chain, steps = (cx.chain = []);
  const e = f();
  cx.chain = had;
  return { c: lam('V', `${steps.join(' ')} return ${conv(e, 'V')};`), t: 'V', p: 2, n: false };
}
/** What a step of a chain stands on: held, and left at once where it is not there. */
function base(n) {
  const chain = cx.chain, e = ts.isOptionalChain(n) || ts.isOptionalChain(bare(n)) ? ex(n) : outside(() => ex(n));
  if (!chain || !n.parent.questionDotToken) return e;
  const t = `t${uid()}`;
  chain.push(`const V ${t} = ${conv(e, 'V')}; if (nullish(${t})) return U;`);
  return { c: t, t: 'V', p: 0, n: e.n, m: e.m };
}
const outside = (f) => { const had = cx.chain; cx.chain = undefined; const r = f(); cx.chain = had; return r; };
/** The class member a property is, where the class is ours. */
function declOf(n) {
  const s = ck.getSymbolAtLocation(n.name), d = s?.valueDeclaration;
  return d && inProgram.has(d.getSourceFile()) && ts.isClassDeclaration(d.parent) && (ts.isMethodDeclaration(d) || ts.isAccessor(d)) ? d : undefined;
}
const isModule = (n) => ts.isIdentifier(n) && !!(symOf(n)?.flags & SF.ValueModule);
function readProp(o, n) {
  const name = n.name.text, T = ck.getNonNullableType(typeOf(n.expression)), c = cat(T), d = declOf(n);
  if (d && overridden.has(d) && ts.isAccessor(d)) return bad(n, 'something worked out when read that another class has its own of');
  if (d && ts.isAccessor(d)) return { c: `${methodName(d)}(${conv(o, 'V')})`, t: abi(fnOf(d)).ret, p: Math.max(1, o.p) };
  if (name === 'length' && ['array', 'string', 'typed', 'found'].includes(c)) return { c: `length(${conv(o, 'V')})`, t: 'd', i: `lengthi(${conv(o, 'V')})`, p: Math.max(1, o.p) };
  if (name === 'size' && (c === 'map' || c === 'set')) return { c: `mapSize(${conv(o, 'V')})`, t: 'd', i: `(int64_t)mapSize(${conv(o, 'V')})`, p: Math.max(1, o.p) };
  return { c: `get(${conv(o, 'V')}, ${Kv(name)}, ${ic()})`, t: 'V', p: Math.max(1, o.p) };
}
function property(n) {
  const l = n.expression;
  if (isModule(l)) { const e = entOf(real(ck.getSymbolAtLocation(n.name))); return e ? readVar(e) : bad(n, 'something of a module'); }
  if (ownGlobal(l) && l.text === 'process') return CONST.undefined; // (there is none in a game)
  if (ownGlobal(l) && l.text === 'Math' && MATHF.has(n.name.text)) return mathValue(n.name.text, n);
  if (ownGlobal(l)) { const k = `${l.text}.${n.name.text}`; if (Object.hasOwn(NUMBERS, k)) return D(NUMBERS[k]); if (inLib(symOf(l)) || !symOf(l)) return l.text === 'arguments' ? readProp(ex(l), n) : bad(n, k); }
  if (ts.isIdentifier(l) && entOf(symOf(l))?.k === 'class') { const d = ck.getSymbolAtLocation(n.name)?.valueDeclaration; return d && ts.isGetAccessor(d) ? { c: `${methodName(d)}()`, t: abi(fnOf(d)).ret, p: 2 } : d && ts.isMethodDeclaration(d) ? { c: fnValue(fnOf(d)), t: 'V', p: 0, n: false } : bad(n, 'something a class itself has'); }
  if (n.name.text === 'length' && lookOf(l)) return { c: `(double)lengthi(${lookOf(l)})`, t: 'd', i: `lengthi(${lookOf(l)})`, p: 1 };
  return readProp(base(l), n);
}
function readEl(o, k, on) {
  const T = ck.getNonNullableType(typeOf(on)), c = cat(T), e = c === 'typed' && typedOf(T);
  const at = isNumE(k) ? asPlace(k) : undefined, look = e && isNumE(k) && lookOf(on);
  if (look && at) return { c: `tgeti(${look}, ${conv(at, 'l')})`, t: 'd', p: Math.max(1, k.p) };
  if (look) return { c: `tget(${look}, ${conv(k, 'd')})`, t: 'd', p: Math.max(1, k.p) };
  if (e && at) return inOrder([o, at], ['V', 'l'], (a, i) => `tgeti<${e}>(${a}, ${i})`, 'd', Math.max(1, o.p, k.p));
  if (e) return inOrder([o, k], ['V', 'd'], (a, i) => `tget<${e}>(${a}, ${i})`, 'd', Math.max(1, o.p, k.p));
  if (k.s !== undefined) return { c: `get(${conv(o, 'V')}, ${Kv(k.s)}, ${ic()})`, t: 'V', p: Math.max(1, o.p) };
  if (at && ['array', 'string', 'typed', 'found'].includes(c)) return inOrder([o, at], ['V', 'l'], (a, i) => `idxi(${a}, ${i})`, 'V', Math.max(1, o.p, k.p));
  if (isNumE(k) && ['array', 'string', 'typed', 'found'].includes(c)) return inOrder([o, k], ['V', 'd'], (a, i) => `idx(${a}, ${i})`, 'V', Math.max(1, o.p, k.p));
  return inOrder([o, k], ['V', 'V'], (a, i) => `getKey(${a}, ${i})`, 'V', Math.max(1, o.p, k.p));
}
const element = (n) => { const o = base(n.expression); return readEl(o, outside(() => ex(n.argumentExpression)), n.expression); };

// ---- calls ------------------------------------------------------------------------------------------------------------
const nameOfMethod = (d) => `${classOf(d.parent).name}_${ts.isGetAccessor(d) ? 'get_' : ts.isSetAccessor(d) ? 'set_' : ''}${clean(nameOf(d.name))}`;
/** The C++ name of a method that is called at a place: one that yields has none, and the place is told. */
const methodName = (d, at) => (d.asteriskToken && at && bad(at, `a call of ${d.parent.name?.text ?? 'a class'}.${nameOf(d.name)}, a method that yields`), nameOfMethod(d));
/** What is gone through one by one: a class that says itself how that is done has no C++ for it here, and a compiler would not notice. */
function through(x) {
  const T = ck.getNonNullableType(typeOf(x)), d = (T.symbol ?? T.aliasSymbol)?.valueDeclaration;
  if (d && ts.isClassLike(d) && inProgram.has(d.getSourceFile())) bad(x, `going through a ${d.name?.text ?? 'class'}, which says itself how that is done`);
  return x;
}
/** Arguments, one by one; three dots before something of a known length are its places. Nothing, where the length is not known. */
function flat(args, pre) {
  const out = [];
  for (const a of args) {
    if (!ts.isSpreadElement(a)) { out.push(ex(a)); continue; }
    const T = typeOf(a.expression), ts1 = T.isUnion() ? T.types : [T], sizes = new Set(ts1.map((t) => (ck.isTupleType(t) && t.target.minLength === t.target.fixedLength && !t.target.hasRestElement ? t.target.fixedLength : -1)));
    if (sizes.size !== 1 || sizes.has(-1)) return undefined;
    const name = `t${uid()}`, e = ex(a.expression);
    out.push({ spreadOf: name, e, first: true });
    for (let i = 0; i < [...sizes][0]; i++) out.push({ c: `idx(${name}, ${i}.0)`, t: 'V', p: 1, n: ck.getTypeArguments(ts1[0])[i] ? ts1.every((t) => numeric(ck.getTypeArguments(t)[i])) : false });
  }
  return out;
}
const listFrom = (args) => conv(arrayLit(args), 'V');
/** A call of a function whose C++ is known: every argument as it takes it. `me` comes before them where it is a method. */
function direct(name, F, args, me, generic) {
  const { params, ret } = abi(F), rest = params.find((p) => p.rest), fixed = rest ? params.length - 1 : params.length;
  let es, tail;
  const cut = args.findIndex(ts.isSpreadElement);
  if (rest && (cut === -1 || cut >= fixed)) (es = args.slice(0, fixed).map(ex)), (tail = args.length > fixed ? arrayLit(args.slice(fixed)) : { c: 'array({})', t: 'V', p: 0 });
  else es = flat(args);
  if (!es) return { c: `callArr(${fnValue(F)}, ${me ? conv(me, 'V') : 'U'}, ${listFrom(args)})`, t: 'V', p: 2, n: ret === 'd' };
  if (rest && !tail) { if (es.some((e) => e.first)) return bad(args[0], 'three dots before a list of any length'); tail = { c: 'array({})', t: 'V', p: 0 }; }
  const lead = es.some((e) => e.first);
  const plain = es.filter((e) => !e.first), use = plain.slice(0, fixed), extra = plain.slice(fixed).filter((e) => e.p === 2);
  const ks = params.filter((p) => !p.rest).map((p) => p.k);
  const build = (...xs) => { const m = me ? [xs.shift()] : []; const ys = ks.map((k, i) => (i < use.length ? xs[i] : NONE[k])); if (rest) ys.push(xs[use.length]); return `${name}(${[...(Array.isArray(generic) ? generic : generic ? [name] : []), ...m, ...ys].join(', ')})`; };
  if (lead || extra.length) {
    // (what the dots stand before is worked out once, in its turn)
    const T = [], held1 = [];
    const kinds = [...ks];
    if (me) { const t = `t${uid()}`; T.push(`const V ${t} = ${conv(me, 'V')};`); held1.push(t); }
    let i = 0;
    for (const e of es) { if (e.first) { T.push(`const V ${e.spreadOf} = ${conv(e.e, 'V')};`); continue; } const k = kinds[i++] ?? 'V'; if (i > fixed) { T.push(`(void)(${e.c});`); continue; } if (e.p === 0) { held1.push(conv(e, k)); continue; } const t = `t${uid()}`; T.push(`const ${CT[k]} ${t} = ${conv(e, k)};`); held1.push(t); }
    if (rest) { const t = `t${uid()}`; T.push(`const V ${t} = ${conv(tail, 'V')};`); held1.push(t); }
    return { c: lam(ret, `${T.join(' ')} ${ret === 'u' ? '' : 'return '}${build(...held1)};`), t: ret, p: 2 };
  }
  return inOrder([...(me ? [me] : []), ...use, ...(rest ? [tail] : [])], [...(me ? ['V'] : []), ...use.map((_, i) => ks[i]), ...(rest ? ['V'] : [])], build, ret, 2);
}
/** A call of a value. */
function indirect(f, me, args) {
  const es = args.some(ts.isSpreadElement) ? undefined : args.map(ex);
  if (!es) { const list = arrayLit(args); return { ...inOrder([f, me, list], ['V', 'V', 'V'], (a, m, l) => `callArr(${a}, ${m}, ${l})`, 'V', 2) }; }
  return inOrder([f, me, ...es], ['V', 'V', ...es.map(() => 'V')], (a, m, ...xs) => `call(${a}, ${m}, {${xs.join(', ')}})`, 'V', 2);
}
/** A function given to one of JavaScript's own: written in place, or a call of it. */
function given(n, [takes, gives]) {
  const f = bare(n), names = [...takes].map((k) => ({ k, c: `a${uid()}` })), head = `[&](${names.map((a) => `${CT[a.k]} ${a.c}`).join(', ')}) -> ${CT[gives]}`;
  if (isFnExpr(f) && fnOf(f).mode === 'inline') return { c: `${head} { ${bodyOf(fnOf(f), names, gives)} }`, p: 0 };
  const e = ts.isIdentifier(f) && entOf(symOf(f)), F = e && fnEnt(e), ret = (x) => (gives === 'u' ? `${x.c};` : `return ${conv(x, gives)};`);
  if (F && (F.mode === 'top' || F.mode === 'lambda') && !F.usesArgs && !abi(F).params.some((p) => p.rest)) {
    const xs = abi(F).params.map((p, i) => (i < names.length ? conv({ c: names[i].c, t: names[i].k, n: p.k === 'd' }, p.k) : NONE[p.k]));
    return { c: `${head} { ${ret({ c: `${F.mode === 'top' ? F.name : e.name}(${[...(F.recursive ? [e.name] : []), ...xs].join(', ')})`, t: abi(F).ret, p: 2, n: false })} }`, p: 0 };
  }
  if (ownGlobal(f)) { const g = { Boolean: (a) => ({ c: conv(a, 'b'), t: 'b' }), Number: (a) => ({ c: `toNum(${conv(a, 'V')})`, t: 'd' }), String: (a) => ({ c: `cat({${conv(a, 'V')}})`, t: 'V' }) }[f.text]; if (g) return { c: `${head} { ${ret(g({ c: names[0].c, t: names[0].k }))} }`, p: 0 }; }
  if (ts.isPropertyAccessExpression(f) && ownGlobal(f.expression) && f.expression.text === 'Math' && MATHS[f.name.text]) return { c: `${head} { ${ret({ c: `${MATHS[f.name.text]}(rawNum(${names[0].c}))`, t: 'd' })} }`, p: 0 };
  if (f.getText() === 'Number.isFinite') return { c: `${head} { ${ret({ c: `isFiniteV(${names[0].c})`, t: 'b' })} }`, p: 0 };
  const v = ex(n), t = `t${uid()}`;
  return { c: `[&, ${t} = ${conv(v, 'V')}](${names.map((a) => `${CT[a.k]} ${a.c}`).join(', ')}) -> ${CT[gives]} { ${ret({ c: `call(${t}, U, {${names.map((a) => conv({ c: a.c, t: a.k }, 'V')).join(', ')}})`, t: 'V', p: 2, n: false })} }`, p: v.p };
}
const O = (c, t, p = 1) => ({ c, t, p });
function call(n) {
  const args = [...n.arguments], f = bare(n.expression);
  const go = () => outside(() => args.map(ex));
  if (f.kind === K.SuperKeyword) return superCall(n, args);
  if (ts.isIdentifier(f) && f.text === '__native') return { c: args[0].text, t: 'V', p: 1, n: false };
  if (isFnExpr(f) && fnOf(f).mode === 'inline') {
    const F = fnOf(f), { params, ret } = abi(F), names = params.map((p) => ({ k: p.k, c: `a${uid()}` })), es = args.map(ex), extra = es.slice(params.length);
    if (params.some((p) => p.rest)) return bad(n, 'three dots in a function called where it stands');
    const body = `[&](${names.map((a) => `${CT[a.k]} ${a.c}`).join(', ')}) -> ${CT[ret]} { ${bodyOf(F, names, ret)} }`, use = es.slice(0, params.length);
    if (extra.some((e) => e.p === 2)) return bad(n, 'more is given than is taken');
    return inOrder(use, use.map((_, i) => params[i].k), (...xs) => `${body}(${params.map((p, i) => xs[i] ?? NONE[p.k]).join(', ')})`, ret, 2);
  }
  if (ts.isIdentifier(f) && !n.questionDotToken) {
    const e = entOf(symOf(f)), F = e && fnEnt(e);
    if (e?.math) return own(`Math.${e.math}`, n, args);
    if (F && (F.mode === 'top' || F.mode === 'lambda')) return outside(() => direct(F.mode === 'top' ? F.name : e.name, F, args, undefined, F.recursive));
    if (F && plainly(F)) return outside(() => direct(`fn_${F.id}_d`, F, args, undefined, [`(Fn*)cell(${readVar(e).c})`, 'U']));
    if (e) return outside(() => indirect(readVar(e), CONST.undefined, args));
    const a = go();
    switch (f.text) {
      case 'Number': return O(`toNum(${conv(a[0], 'V')})`, 'd', a[0].p);
      case 'String': return { ...O(`cat({${conv(a[0], 'V')}})`, 'V', a[0].p), n: false };
      case 'Boolean': return O(conv(a[0], 'b'), 'b', a[0].p);
      case 'parseFloat': return O(`parseFloat_(${conv(a[0], 'V')})`, 'd', a[0].p);
      case 'parseInt': return O(`parseInt_(${conv(a[0], 'V')}, ${a[1] ? conv(a[1], 'V') : 'U'})`, 'd', a[0].p);
      case 'isNaN': return O(`std::isnan(${conv(a[0], 'd')})`, 'b', a[0].p);
      case 'structuredClone': return { ...O(`cloneAll(${conv(a[0], 'V')})`, 'V', 2), n: false };
      case 'Array': return a.length === 1 ? { ...O(`arrOfLength(${conv(a[0], 'd')})`, 'V', a[0].p), n: false } : arrayLit(args);
      case 'isFinite': return O(`std::isfinite(${conv(a[0], 'd')})`, 'b', a[0].p);
    }
    return bad(n, `${f.text}()`);
  }
  if (ts.isPropertyAccessExpression(f)) {
    if (isModule(f.expression)) { const F = fnEnt(entOf(real(ck.getSymbolAtLocation(f.name)))); return direct(F.name, F, args); }
    if (ownGlobal(f.expression)) { const r = own(`${f.expression.text}.${f.name.text}`, n, args); if (r) return r; }
    const d = declOf(f);
    if (f.expression.kind === K.SuperKeyword) return d ? outside(() => direct(methodName(d, n), fnOf(d), args, { c: 'me', t: 'V', p: 0 })) : bad(n, 'super of something not ours');
    if (d && ts.isMethodDeclaration(d) && !overridden.has(d)) {
      if (d.modifiers?.some((m) => m.kind === K.StaticKeyword)) return outside(() => direct(methodName(d, n), fnOf(d), args));
      const o = base(f.expression);
      return outside(() => direct(methodName(d, n), fnOf(d), args, o));
    }
    const T = ck.getNonNullableType(typeOf(f.expression)), c = cat(T), name = f.name.text;
    let o = f.questionDotToken || ts.isOptionalChain(f) ? base(f.expression) : outside(() => ex(f.expression));
    if (n.questionDotToken) {
      if (!cx.chain) return bad(n, 'a question before a call');
      const t = `t${uid()}`, g = `t${uid()}`;
      cx.chain.push(`const V ${t} = ${conv(o, 'V')}; const V ${g} = get(${t}, ${Kv(name)}, ${ic()}); if (nullish(${g})) return U;`);
      return outside(() => indirect({ c: g, t: 'V', p: 0 }, { c: t, t: 'V', p: 0 }, args));
    }
    return outside(() => {
      const r = method(c, name, o, args, n, T);
      if (r) return r;
      if (c !== 'object' && c !== 'any' && c !== 'mixed' && c !== 'function') return bad(n, `${c}.${name}()`);
      if (args.some(ts.isSpreadElement)) { const t = `t${uid()}`; return { c: lam('V', `const V ${t} = ${conv(o, 'V')}; const V f = get(${t}, ${Kv(name)}, ${ic()}); return callArr(f, ${t}, ${listFrom(args)});`), t: 'V', p: 2 }; }
      const es = args.map(ex);
      return inOrder([o, ...es], ['V', ...es.map(() => 'V')], (a, ...xs) => (c === 'object' ? `callProp(${a}, ${Kv(name)}, ${ic()}, {${xs.join(', ')}})` : `callDyn(${a}, ${Kv(name)}, {${xs.join(', ')}})`), 'V', 2);
    });
  }
  if (ts.isElementAccessExpression(f) && !n.questionDotToken) {
    const o = base(f.expression), k = outside(() => ex(f.argumentExpression)), t = `t${uid()}`, g = `t${uid()}`;
    return outside(() => { const r = indirect({ c: g, t: 'V', p: 0 }, { c: t, t: 'V', p: 0 }, args); return { c: lam('V', `const V ${t} = ${conv(o, 'V')}; const V ${g} = ${conv(readEl({ c: t, t: 'V', p: 0 }, k, f.expression), 'V')}; return ${r.c};`), t: 'V', p: 2 }; });
  }
  if (n.questionDotToken) { const e = ex(n.expression), t = `t${uid()}`; cx.chain.push(`const V ${t} = ${conv(e, 'V')}; if (nullish(${t})) return U;`); return outside(() => indirect({ c: t, t: 'V', p: 0 }, CONST.undefined, args)); }
  return outside(() => indirect(ex(n.expression), CONST.undefined, args));
}
/** Math, Object, Array, Number and JSON. */
function own(name, n, args) {
  const f = name.split('.')[1];
  if (name.startsWith('Math.')) {
    if (f === 'max' || f === 'min' || f === 'hypot') {
      const cut = args.findIndex(ts.isSpreadElement), fl = cut >= 0 && f === 'hypot' ? undefined : cut >= 0 ? undefined : args.map(ex);
      if (fl) {
        if (f === 'hypot') return fl.length > 3 || fl.length < 2 ? { c: `hypotOf(${listFrom(args)})`, t: 'd', p: most(...fl) } : inOrder(fl, fl.map(() => 'd'), (...x) => `js::hypot(${x.join(', ')})`, 'd');
        if (fl.length === 1) return O(conv(fl[0], 'd'), 'd', fl[0].p);
        if (!fl.length) return D(f === 'max' ? -Infinity : Infinity);
        return inOrder(fl, fl.map(() => 'd'), (...x) => `${f}2(${x.join(', ')})`, 'd');
      }
      if (f === 'hypot') return { c: `hypotOf(${listFrom(args)})`, t: 'd', p: 2 };
      const list = arrayLit(args);
      return { c: `${f}Of(${f === 'max' ? '-HUGE_VAL' : 'HUGE_VAL'}, ${list.c.startsWith('listOf(') ? `as${list.c.slice(2, 0)}List(${list.c.slice(7)}` : list.c})`, t: 'd', p: list.p };
    }
    const a = args.map(ex);
    if (f === 'atan2' || f === 'pow') return inOrder(a, ['d', 'd'], (x, y) => `js::${f}(${x}, ${y})`, 'd');
    if (f === 'imul') return inOrder(a, ['i', 'i'], (x, y) => `(int32_t)((uint32_t)(${x}) * (uint32_t)(${y}))`, 'i');
    if (MATHS[f]) return O(`${MATHS[f]}(${conv(a[0], 'd')})`, 'd', a[0].p);
    return bad(n, name);
  }
  if (name === 'Array.from') {
    const src = bare(args[0]);
    if (ts.isObjectLiteralExpression(src) && src.properties.length === 1 && nameOf(src.properties[0].name) === 'length') {
      const e = propValue(src.properties[0]);
      if (!args[1]) return { c: `arrOfLength(${conv(e, 'd')})`, t: 'V', p: e.p, n: false };
      return { c: `arrMake(${conv(e, 'd')}, ${given(args[1], CB.map).c})`, t: 'V', p: 2, n: false };
    }
    const e = ex(args[0]);
    return args[1] ? { c: `arrMap(${conv(e, 'V')}, ${given(args[1], CB.map).c})`, t: 'V', p: 2, n: false } : { c: `listOf(${conv(e, 'V')})`, t: 'V', p: Math.max(1, e.p), n: false };
  }
  if (TYPED[name.split('.')[0]] && (f === 'from' || f === 'of')) {
    const E = TYPED[name.split('.')[0]], src = args[0] && bare(args[0]), k = `TypedOf<${E}>::k`;
    if (f === 'of') { const l = arrayLit(args); return { c: `newTyped(${k}, ${conv(l, 'V')}, U, U)`, t: 'V', p: Math.max(1, l.p), n: false }; }
    if (ts.isObjectLiteralExpression(src) && src.properties.length === 1 && nameOf(src.properties[0].name) === 'length') {
      const e = propValue(src.properties[0]);
      return args[1] ? { c: `typedMake<${E}>(${conv(e, 'd')}, ${given(args[1], MADE).c})`, t: 'V', p: 2, n: false } : { c: `newTyped(${k}, arrOfLength(${conv(e, 'd')}), U, U)`, t: 'V', p: e.p, n: false };
    }
    const e = ex(args[0]);
    return args[1] ? { c: `typedFrom<${E}>(${conv(e, 'V')}, ${given(args[1], MADE).c})`, t: 'V', p: 2, n: false } : { c: `newTyped(${k}, ${conv(e, 'V')}, U, U)`, t: 'V', p: Math.max(1, e.p), n: false };
  }
  if (name === 'Object.is') return inOrder([ex(args[0]), ex(args[1])], ['V', 'V'], (a, b) => `isSame(${a}, ${b})`, 'b');
  if (name === 'Object.hasOwn') return inOrder([ex(args[0]), ex(args[1])], ['V', 'V'], (o, k) => `hasOwn(${o}, ${k})`, 'b', 1);
  if (name === 'Object.assign' && ['array', 'typed', 'map', 'set', 'string'].includes(cat(typeOf(args[0])))) return bad(n, `names of its own put on a value of the kind '${cat(typeOf(args[0]))}'`);
  if (name === 'Object.assign') { const t = `t${uid()}`; return { c: lam('V', `const V ${t} = ${val(args[0], 'V')}; ${args.slice(1).map((a) => (ts.isSpreadElement(a) ? `{ const V l = asList(${val(through(a.expression), 'V')}); for (uint32_t i = 0; i < arr(l)->len; i++) spreadInto(${t}, arr(l)->d[i]); }` : `spreadInto(${t}, ${val(a, 'V')});`)).join(' ')} return ${t};`), t: 'V', p: 2, n: false }; }
  const one = { 'Object.keys': 'keysOf', 'Object.values': 'valuesOf', 'Object.entries': 'entriesOf', 'Object.fromEntries': 'fromEntries', 'JSON.stringify': 'jsonText', 'Object.freeze': '' }[name];
  if (one !== undefined) { if (args.length > 1) return bad(n, `${name} with more`); const e = ex(args[0]); return { c: `${one}(${conv(e, 'V')})`, t: 'V', p: Math.max(1, e.p), n: false }; }
  if (name === 'JSON.parse') return { c: `jsonParse(utf8(${val(args[0], 'V')}))`, t: 'V', p: 2, n: false };
  if (name === 'Object.create') return { ...inOrder([ex(args[0]), args[1] ? ex(args[1]) : CONST.undefined], ['V', 'V'], (a, b) => `create(${a}, ${b})`, 'V', 1), n: false };
  if (name === 'String.fromCharCode' && !args.some(ts.isSpreadElement)) return { ...inOrder(args.map(ex), args.map(() => 'd'), (...xs) => `strOfCodes({${xs.join(', ')}})`, 'V'), n: false };
  if (name === 'Array.isArray') { const e = ex(args[0]); return O(`isArr(${conv(e, 'V')})`, 'b', e.p); }
  if (name === 'Array.of') return arrayLit(args);
  if (name === 'ArrayBuffer.isView') { const e = ex(args[0]); return O(`is(${conv(e, 'V')}, TYPED)`, 'b', e.p); }
  if (name === 'Number.isFinite') { const e = ex(args[0]); return O(`isFiniteV(${conv(e, 'V')})`, 'b', e.p); }
  if (name === 'Number.isInteger') { const e = ex(args[0]); return O(`isIntV(${conv(e, 'V')})`, 'b', e.p); }
  if (name === 'Number.isNaN') { const e = ex(args[0]); return O(`isNaNV(${conv(e, 'V')})`, 'b', e.p); }
  return bad(n, `${name}()`);
}
/** What arrays, texts, maps and numbers can do. */
function method(c, name, o, args, n, T) {
  const es = () => args.map(ex), v = (e) => (e ? conv(e, 'V') : 'U');
  /** `fn(o, every argument as said)`: a kind for each, and with a small letter `o` one that may be left out. */
  const F = (fn, ks, t, p = 1) => { if (spreads(args)) return bad(n, `${c}.${name}(...)`); if (args.length > ks.length) return bad(n, `${c}.${name}() with ${args.length}`); const a = es().slice(0, ks.length); return { ...inOrder([o, ...a], ['V', ...a.map((_, i) => ks[i])], (x, ...ys) => `${fn}(${[x, ...[...ks].map((k, i) => ys[i] ?? NONE[k])].join(', ')})`, t, Math.max(p, o.p, ...a.map((e) => e.p))), n: t === 'V' ? undefined : undefined }; };
  const G = (fn, t, more = '') => { const g = given(args[0], CB[name]); return { ...inOrder([o, { c: g.c, t: 'raw', p: g.p }], ['V', 'raw'], (x, y) => `${fn}(${x}, ${y}${more})`, t, 2) }; };
  if (c === 'array' && name === 'next') {
    // (`m.keys().next()`: what a map has kept longest. An iterator that is kept and asked again is not to be had)
    const it = bare(n.expression.expression), on = ts.isCallExpression(it) && ts.isPropertyAccessExpression(it.expression) && !it.arguments.length && it.expression, m = on && cat(typeOf(on.expression));
    if (!on || !['keys', 'values', 'entries'].includes(on.name.text)) return bad(n, 'next() of an iterator that is kept');
    if ((m === 'map' || m === 'set') && on.name.text !== 'entries') return { c: `mapFirst(${val(on.expression, 'V')}, ${m === 'set' || on.name.text === 'keys'})`, t: 'V', p: 2, n: false };
    return { c: `firstOf(${conv(o, 'V')})`, t: 'V', p: 2, n: false };
  }
  if (c === 'array') switch (name) {
    case 'push':
      if (!spreads(args)) { const a = es(); return inOrder([o, ...a], ['V', ...a.map(() => 'V')], (x, ...ys) => `push(${x}, {${ys.join(', ')}})`, 'd', 2); }
      if (args.length === 1) return inOrder([o, ex(through(args[0].expression))], ['V', 'V'], (x, y) => `pushAll(${x}, ${y})`, 'd', 2);
      return inOrder([o, arrayLit(args)], ['V', 'V'], (x, y) => `pushAll(${x}, ${y})`, 'd', 2);
    case 'unshift': return inOrder([o, arrayLit(args)], ['V', 'V'], (x, y) => `arrUnshift(${x}, ${y})`, 'd', 2);
    case 'concat': return inOrder([o, arrayLit(args)], ['V', 'V'], (x, y) => `arrConcat(${x}, ${y})`, 'V', 2);
    case 'pop': return F('arrPop', '', 'V', 2);
    case 'shift': return F('arrShift', '', 'V', 2);
    case 'slice': return F('arrSlice', 'VV', 'V');
    case 'splice': { const a = args.slice(0, 2).map(ex), put = args.length > 2 ? arrayLit(args.slice(2)) : CONST.undefined; if (a.length === 1) a.push(CONST.undefined); return inOrder([o, ...a, put], ['V', 'V', 'V', 'V'], (...x) => `arrSplice(${x.join(', ')})`, 'V', 2); }
    case 'reverse': return F('arrReverse', '', 'V', 2);
    case 'join': return F('arrJoin', 'V', 'V');
    case 'indexOf': return F('arrIndexOf', 'VV', 'd');
    case 'lastIndexOf': return F('arrLastIndexOf', 'VV', 'd');
    case 'includes': return F('arrIncludes', 'V', 'b');
    case 'fill': return F('arrFill', 'VVV', 'V', 2);
    case 'flat': return args.length ? F('arrFlat', 'd', 'V') : { c: `arrFlat(${conv(o, 'V')}, 1.0)`, t: 'V', p: Math.max(1, o.p) };
    case 'entries': return F('arrEntries', '', 'V');
    case 'keys': return F('arrKeys', '', 'V');
    case 'values': return F('asList', '', 'V');
    case 'map': return G('arrMap', 'V'); case 'filter': return G('arrFilter', 'V'); case 'flatMap': return G('arrFlatMap', 'V'); case 'find': return G('arrFind', 'V');
    case 'some': return G('arrSome', 'b'); case 'every': return G('arrEvery', 'b'); case 'findIndex': return G('arrFindIndex', 'd'); case 'forEach': return G('arrEach', 'u');
    case 'sort': return args.length ? G('arrSort', 'V') : F('arrSortText', '', 'V', 2);
    case 'reduce': { if (args.length < 2) return G('arrReduce1', 'V'); const g = given(args[0], CB.reduce), from = ex(args[1]); return inOrder([o, from], ['V', 'V'], (x, y) => `arrReduce(${x}, ${g.c}, ${y})`, 'V', 2); }
  }
  if (c === 'string') switch (name) {
    case 'slice': return F('strSlice', 'dV', 'V'); case 'split': return F('strSplit', 'V', 'V'); case 'startsWith': return F('strStarts', 'VV', 'b'); case 'endsWith': return F('strEnds', 'V', 'b');
    case 'includes': return F('arrIncludes', 'V', 'b'); case 'indexOf': return F('strIndexOf', 'VV', 'd'); case 'lastIndexOf': return F('strLastIndexOf', 'VV', 'd'); case 'replace': case 'replaceAll': return name === 'replaceAll' && !ts.isRegularExpressionLiteral(bare(args[0])) ? bad(n, 'string.replaceAll()') : F('strReplace', 'VV', 'V', 2);
    case 'trim': return F('strTrim', '', 'V'); case 'padStart': return F('strPad', 'dV', 'V'); case 'charCodeAt': return F('strCode', 'd', 'd'); case 'charAt': return F('strAt', 'd', 'V'); case 'toLowerCase': return F('strLower', '', 'V'); case 'toString': return o;
  }
  if (c === 'number') switch (name) { case 'toFixed': return inOrder([o, args[0] ? ex(args[0]) : D(0)], ['d', 'd'], (x, y) => `toFixed(${x}, ${y})`, 'V'); case 'toString': return inOrder([o, args[0] ? ex(args[0]) : CONST.undefined], ['d', 'V'], (x, y) => `numToString(${x}, ${y})`, 'V'); }
  if (c === 'map' || c === 'set') switch (name) {
    case 'get': return F('mapGet', 'V', 'V'); case 'has': return F('mapHas', 'V', 'b'); case 'set': return F('mapSet', 'VV', 'V', 2); case 'add': return F('setAdd', 'V', 'V', 2); case 'delete': return F('mapDelete', 'V', 'b', 2); case 'clear': return F('mapClear', '', 'u', 2);
    case 'keys': return F('mapKeys', '', 'V'); case 'values': return F(c === 'set' ? 'mapKeys' : 'mapValues', '', 'V'); case 'entries': return F('mapEntries', '', 'V');
    case 'forEach': { const g = given(args[0], ['VVV', 'u']); return inOrder([o, { c: g.c, t: 'raw', p: g.p }], ['V', 'raw'], (x, y) => `mapEach(${x}, ${y})`, 'u', 2); }
  }
  if (c === 'regexp') switch (name) { case 'test': return F('regexTest', 'V', 'b'); case 'exec': return F('regexExec', 'V', 'V'); }
  if (c === 'typed') switch (name) {
    case 'fill': return F('typedFill', 'dVV', 'V', 2); case 'set': return F('typedPut', 'VV', 'u', 2); case 'slice': return F('typedSlice', 'VV', 'V'); case 'subarray': return F('typedSub', 'VV', 'V');
    case 'copyWithin': return F('typedMove', 'dVV', 'V', 2); case 'keys': return F('arrKeys', '', 'V'); case 'values': return F('listOf', '', 'V'); case 'indexOf': return F('arrIndexOf', 'VV', 'd'); case 'lastIndexOf': return F('arrLastIndexOf', 'VV', 'd'); case 'includes': return F('arrIncludes', 'V', 'b'); case 'join': return F('arrJoin', 'V', 'V');
    case 'map': case 'filter': case 'some': case 'every': case 'find': case 'findIndex': case 'forEach': case 'reduce': case 'sort': {
      const E = typedOf(T) ?? 'double';
      if (name === 'sort' && !args.length) return F('typedSort', '', 'V', 2);
      const g = given(args[0], TCB[name]), [fn, t] = { map: ['Map', 'V'], filter: ['Filter', 'V'], some: ['Some', 'b'], every: ['Every', 'b'], find: ['Find', 'V'], findIndex: ['FindIndex', 'd'], forEach: ['Each', 'u'], reduce: ['Reduce', 'V'], sort: ['SortBy', 'V'] }[name];
      if (name === 'reduce' && args.length > 1) return inOrder([o, ex(args[1])], ['V', 'V'], (x, y) => `typedReduce<${E}>(${x}, ${g.c}, ${y})`, 'V', 2);
      return inOrder([o, { c: g.c, t: 'raw', p: g.p }], ['V', 'raw'], (x, y) => `typed${fn}${name === 'reduce' ? '1' : ''}<${E}>(${x}, ${y})`, t, 2);
    }
  }
  return undefined;
}
function make(n) {
  const args = [...(n.arguments ?? [])], c = bare(n.expression), k = ts.isIdentifier(c) && entOf(symOf(c));
  if (k?.k === 'class') return { ...newOf(k, args), n: false };
  // (`new (a.constructor)(n)`: another typed array of a's own sort)
  if (ts.isPropertyAccessExpression(c) && c.name.text === 'constructor' && cat(typeOf(c.expression)) === 'typed' && args.length === 1) return { ...inOrder([ex(c.expression), ex(args[0])], ['V', 'V'], (a, b) => `newTyped((TypedKind)typed(${a})->flags, ${b}, U, U)`, 'V', 1), n: false };
  if (!ts.isIdentifier(c)) return bad(n, 'new of something worked out');
  const first = () => (args[0] ? ex(args[0]) : CONST.undefined);
  switch (c.text) {
    case 'Map': case 'WeakMap': { const e = first(); return { c: `newMap(false, ${c.text === 'WeakMap'}, ${conv(e, 'V')})`, t: 'V', p: Math.max(0, e.p), n: false }; }
    case 'Set': case 'WeakSet': { const e = first(); return { c: `newMap(true, ${c.text === 'WeakSet'}, ${conv(e, 'V')})`, t: 'V', p: Math.max(0, e.p), n: false }; }
    case 'RangeError': case 'TypeError': case 'SyntaxError': { const e = first(); return { c: `newError(errorNamed("${c.text}"), ${conv(e, 'V')})`, t: 'V', p: Math.max(1, e.p), n: false }; }
    case 'Error': { const e = first(); return { c: `newError(rt().errorProto, ${conv(e, 'V')})`, t: 'V', p: e.p, n: false }; }
    case 'Array': { if (args.length !== 1) return arrayLit(args); const e = first(); return { c: `arrOfLength(${conv(e, 'd')})`, t: 'V', p: e.p, n: false }; }
    case 'ArrayBuffer': { const e = first(); return { c: `newBuffer(${conv(e, 'd')})`, t: 'V', p: e.p, n: false }; }
  }
  if (TYPED[c.text]) { const es = [0, 1, 2].map((i) => (args[i] ? ex(args[i]) : CONST.undefined)); return { ...inOrder(es, ['V', 'V', 'V'], (a, b, d) => `newTyped(TypedOf<${TYPED[c.text]}>::k, ${a}, ${b}, ${d})`, 'V', Math.max(1, ...es.map((e) => e.p))), n: false }; }
  return bad(n, `new ${c.text}`);
}

// ---- classes ----------------------------------------------------------------------------------------------------------
const ctorOf = (c) => c.node.members.find((m) => ts.isConstructorDeclaration(m) && m.body);
function baseOf(c) { const h = c.node.heritageClauses?.find((x) => x.token === K.ExtendsKeyword)?.types[0]?.expression; return h && (entOf(symOf(h)) ?? { error: h.text === 'Error' || bad(h, `a class made from ${h.text}`) }); }
const NOPARAMS = { usesArgs: false, abi: { params: [], named: [], ret: 'u' } }, MESSAGE = { usesArgs: false, abi: { params: [{ k: 'V' }], named: [], ret: 'u' } };
function ctorFn(c) { const k = ctorOf(c); if (k) return fnOf(k); const b = baseOf(c); return b ? (b.error ? MESSAGE : ctorFn(b)) : NOPARAMS; }
const newOf = (c, args) => { const F = ctorFn(c); return direct(`${c.name}_0new`, { ...F, abi: { ...abi(F), ret: 'V' } }, args); };
function superCall(n, args) {
  const c = classOf(cx.cls), b = baseOf(c), e = b.error ? { c: `put(me, ${Kv('message')}, ${args[0] ? val(args[0], 'V') : Sv('')}, ${ic()})`, t: 'u', p: 2 } : direct(`${b.name}_0ctor`, ctorFn(b), args, { c: 'me', t: 'V', p: 0 });
  return { c: lam('u', `${e.c}; ${fields(c)}`), t: 'u', p: 2 };
}
function fields(c) {
  let s = '';
  for (const m of c.node.members) if (ts.isPropertyDeclaration(m) && !m.modifiers?.some((x) => x.kind === K.StaticKeyword || x.kind === K.DeclareKeyword)) s += `{ const V v = ${m.initializer ? val(m.initializer, 'V') : 'U'}; put(me, ${Kv(nameOf(m.name))}, v, ${ic()}); } `;
  for (const p of ctorOf(c)?.parameters ?? []) if (p.modifiers?.length) s += `put(me, ${Kv(p.name.text)}, ${conv(readVar(varOf(p)), 'V')}, ${ic()}); `;
  return s;
}

// ---- functions --------------------------------------------------------------------------------------------------------
const reads = (k, a) => (k === 'i' || k === 'l' ? `(${CT[k]})rawNum(${a})` : k === 'd' ? `numOf(${a})` : k === 'b' ? `truthy(${a})` : a);
/** The lines of a function: its parameters out of what it is given (`names`, each with what it is held as), and its body. */
function bodyOf(F, names, ret, before = '') {
  const n = F.node, had = cx;
  cx = { ...had, ret, chain: undefined, labels: [] };
  let s = '';
  const ps = abi(F).named;
  ps.forEach((p, i) => {
    let a = names[i];
    if (i === 0 && F.mode !== 'heap' && F.ent?.refs?.some((r) => within(r.node, n))) s += 'mindStack(); ';
    if (F.usesArgs) a = p.rest ? { c: `arrSlice(arguments_, num(${i}.0), U)`, k: 'V' } : { c: `idx(arguments_, ${i}.0)`, k: 'V' };
    if (!a) a = { c: 'U', k: 'V' };
    const isName = ts.isIdentifier(p.node.name), k = isName ? varOf(p.node).t : 'V';
    let e = { c: a.c, t: a.k, n: k === 'd', p: 1 };
    if (p.node.initializer) { const t = `t${uid()}`; s += `const V ${t} = ${conv(e, 'V')}; `; const d = ex(p.node.initializer); e = { c: `(isU(${t}) ? ${conv(d, k)} : ${conv({ c: t, t: 'V', n: k === 'd' }, k)})`, t: k, p: 1 }; }
    s += isName ? declare(varOf(p.node), e) : unpack(p.node.name, e);
  });
  s += before;
  s += varsOf(n);
  if (ts.isBlock(n.body)) s += block(n.body, true) + (ret === 'u' || endsIt(n.body.statements.at(-1)) ? '' : ` return ${NONE[ret]};`);
  else { const e = ex(n.body); s += ret === 'u' ? `${stmtOf(n.body)}` : `return ${conv(e, ret)};`; }
  cx = had;
  return s;
}
const endsIt = (x) => !!x && (ts.isReturnStatement(x) || ts.isThrowStatement(x));
/** `var`s belong to the whole function, wherever they stand. */
function varsOf(fn) {
  let s = '';
  for (const v of varsIn.get(fn) ?? []) s += v.boxed ? `const V ${v.name} = box(U); ` : `${CT[v.t]} ${v.name} = ${NONE[v.t]}; `;
  return s;
}
const signature = (F, me) => { const { params, ret } = abi(F), names = params.map((p) => ({ k: p.k, c: p.all ? 'arguments_' : `a${uid()}` })); return { names, ret, text: [...(me ? ['V me'] : []), ...names.map((a) => `${CT[a.k]} ${a.c}`)].join(', ') }; };
const capsOf = (F) => [...F.free].filter((e) => fnEnt(e) !== F && !(fnEnt(e)?.mode === 'top') && !(fnEnt(e)?.mode === 'lambda'));
/**
 * `function*` that yields nothing: long work that stops between its steps, so that a browser can draw a frame. Here such
 * work has a thread to itself, so all of it is done at the first `next()`, and what comes out is the same.
 */
function running(F, sig) {
  const n = F.node, names = sig.names.map((_, i) => ({ k: 'V', c: `self->caps()[${i}]` }));
  cx.mod.head.push(`static V fn_${F.id}(Fn* self, V me, const V* a, int n);`);
  cx.mod.fns.push(`// ${where(n)}\nstatic V fn_${F.id}(Fn* self, V me, const V* a, int n) {\n${bodyOf(F, names, 'V')}\n}`);
  return `return genOf(fnv(fn_${F.id}, 0, {${sig.names.map((a) => conv({ c: a.c, t: a.k }, 'V')).join(', ')}}));`;
}
/** Whether a closure can be called with its numbers as numbers, where it is known which one it is. */
const plainly = (F) => F.mode === 'heap' && !F.usesArgs && !abi(F).params.some((p) => p.rest);
/** A function made while others run, with what it holds of theirs. */
function closure(F) {
  if (F.mode !== 'heap') throw new Error(`${where(F.node)}: ${F.mode} as a value`);
  if (!F.written) {
    F.written = true;
    const caps = capsOf(F), had = cx, self = [...F.free].find((e) => fnEnt(e) === F);
    // (a method of an object has a `this` of its own)
    F.holdsMe = F.usesThis && ts.isArrowFunction(F.node);
    let s = '';
    caps.forEach((e, i) => { s += `const ${e.boxed ? 'V' : CT[e.k === 'fn' ? 'V' : e.t]} ${e.name} = ${e.boxed ? `self->caps()[${i}]` : reads(e.k === 'fn' ? 'V' : e.t, `self->caps()[${i}]`)}; ${lookHere(e)}`; });
    if (F.holdsMe) s += `me = self->caps()[${caps.length}]; `;
    if (self) s += `const V ${self.name} = ${self.boxed ? 'box(ptr(self))' : 'ptr(self)'}; `;
    const { params } = abi(F), head = `static V fn_${F.id}(Fn* self, V me, const V* a, int n)`;
    if (self) s = `mindStack(); ${s}`;
    cx.mod.head.push(`${head};`);
    if (plainly(F)) {
      const sig = signature(F), typed = `static ${CT[sig.ret]} fn_${F.id}_d(Fn* self, V me${sig.text ? `, ${sig.text}` : ''})`, c = `fn_${F.id}_d(${['self', 'me', ...sig.names.map((p, i) => reads(p.k, `arg(a, n, ${i})`))].join(', ')})`;
      const body = bodyOf(F, sig.names, sig.ret);
      cx.mod.head.push(`${typed};`);
      cx.mod.fns.push(`// ${where(F.node)}\n${typed} {\n${s}${body}\n}\n${head} { ${sig.ret === 'u' ? `${c}; return U;` : `return ${conv({ c, t: sig.ret }, 'V')};`} }`);
    } else {
      const names = params.map((p, i) => ({ k: 'V', c: p.rest ? `restOf(a, n, ${i})` : `arg(a, n, ${i})` }));
      if (F.usesArgs) s += 'const V arguments_ = restOf(a, n, 0); ';
      cx.mod.fns.push(`// ${where(F.node)}\n${head} {\n${s}${bodyOf(F, names, 'V')}\n}`);
    }
    cx = had;
  }
  const caps = capsOf(F).map((e) => (e.boxed ? e.name : conv({ c: e.name, t: e.k === 'fn' ? 'V' : e.t }, 'V')));
  if (F.holdsMe) caps.push('me');
  return { c: `fnv(fn_${F.id}, ${F.node.parameters.length}, {${caps.join(', ')}})`, t: 'V', p: 0, n: false };
}

// ---- statements -------------------------------------------------------------------------------------------------------
const declare = (v, e) => {
  if (v.global || (v.isVar && !v.global)) return `${v.boxed ? setVar(v, e).c : `${v.name} = ${conv(e, v.t)}`}; `;
  if (v.boxed) return v.hoist ? `unbox(${v.name}) = ${conv(v.t === 'b' && e.t !== 'b' ? { c: conv(e, 'b'), t: 'b' } : e, 'V')}; ` : `const V ${v.name} = box(${conv(e, 'V')}); `;
  return `${v.writes ? '' : 'const '}${CT[v.t]} ${v.name} = ${conv(e, v.t)}; ${lookHere(v)}`;
};
/** `const { a, b: [c] } = …` */
function unpack(pattern, e) {
  const t = `t${uid()}`;
  let s = `const V ${t} = ${conv(e, 'V')}; `;
  const arrayLike = ts.isArrayBindingPattern(pattern);
  if (arrayLike && !['array', 'found'].includes(cat(typeOf(pattern)))) s = `const V ${t} = asList(${conv(e, 'V')}); `;
  pattern.elements.forEach((b, i) => {
    if (ts.isOmittedExpression(b) || (ts.isIdentifier(b.name) && varOf(b).math)) return;
    const name = arrayLike ? undefined : b.propertyName ? nameOf(b.propertyName) : nameOf(b.name), T = typeOf(b.name);
    let x = b.dotDotDotToken ? { c: arrayLike ? `arrSlice(${t}, num(${i}.0), U)` : `without(${t}, {${pattern.elements.slice(0, i).map((q) => Kv(nameOf(q.propertyName ?? q.name))).join(', ')}})`, t: 'V', p: 1, n: false } : arrayLike ? { c: `idx(${t}, ${i}.0)`, t: 'V', p: 1, n: numeric(T) } : name === undefined ? { c: `getKey(${t}, ${val(b.propertyName.expression, 'V')})`, t: 'V', p: 1, n: numeric(T) } : { c: name === 'length' ? `num(length(${t}))` : `get(${t}, ${Kv(name)}, ${ic()})`, t: 'V', p: 1, n: numeric(T) };
    if (b.initializer) { const q = `t${uid()}`, k = held(T), d = ex(b.initializer); s += `const V ${q} = ${x.c}; `; x = { c: `(isU(${q}) ? ${conv(d, k)} : ${conv({ c: q, t: 'V', n: k === 'd' }, k)})`, t: k, p: 1 }; }
    s += ts.isIdentifier(b.name) ? declare(varOf(b), x) : unpack(b.name, x);
  });
  return s;
}
function declaration(d) {
  if (ts.isObjectBindingPattern(d.name) && d.initializer && mathOf(d.initializer) === '' && d.name.elements.every((b) => ts.isIdentifier(b.name) && varOf(b).math)) return '';
  if (!ts.isIdentifier(d.name)) return unpack(d.name, ex(d.initializer));
  const v = varOf(d);
  if (v.literal !== undefined) return '';
  if (v.fn?.mode === 'top' || v.math) return '';
  if (v.fn?.mode === 'lambda') return lambda(v.name, v.fn);
  if (!d.initializer) return v.isVar ? '' : v.global ? `${v.name} = ${NONE[v.t]}; ` : v.boxed ? (v.hoist ? `unbox(${v.name}) = U; ` : `const V ${v.name} = box(U); `) : `${CT[v.t]} ${v.name} = ${NONE[v.t]}; `;
  return declare(v, ex(d.initializer));
}
function lambda(name, F) {
  const { names, ret, text } = signature(F);
  return `const auto ${name} = [&](${F.recursive ? `const auto& ${name}${text ? ', ' : ''}` : ''}${text}) -> ${CT[ret]} { ${bodyOf(F, names, ret)} };\n`;
}
/** Whether something does more than set what is there: such a thing may not stand in a `finally`, which C++ runs while an error is on its way. */
const does = (n) => ts.isCallExpression(n) || ts.isNewExpression(n) || ts.isThrowStatement(n) || ts.isReturnStatement(n) || ts.isBreakOrContinueStatement(n) || !!ts.forEachChild(n, does);
const lines = (list) => list.map((s) => st(s)).join('\n');
/** What stands in braces: first the places that functions keep before they are filled, then the functions that are there from the start. */
function opened(n) {
  let s = '';
  for (const e of hoistsIn.get(n) ?? []) s += `const V ${e.name} = box(U); `;
  for (const F of laterFns.get(n) ?? []) s += F.boxed ? `unbox(${F.name}) = ${closure(F).c}; ` : `const V ${F.name} = ${closure(F).c}; `;
  return s;
}
const block = (n, open) => { const s = opened(n) + lines(n.statements); return open ? s : `{ ${s} }`; };
/** An expression that stands alone: what it gives is not asked for. */
function stmtOf(n) {
  const b = bare(n);
  if (ts.isBinaryExpression(b)) {
    const op = b.operatorToken.kind;
    if (op === K.CommaToken) return `${stmtOf(b.left)} ${stmtOf(b.right)}`;
    if (op === K.AmpersandAmpersandToken) return `if (${cond(b.left).c}) { ${stmtOf(b.right)} }`;
    if (op === K.BarBarToken) return `if (!${cond(b.left).c}) { ${stmtOf(b.right)} }`;
  }
  if (ts.isConditionalExpression(b)) return `if (${cond(b.condition).c}) { ${stmtOf(b.whenTrue)} } else { ${stmtOf(b.whenFalse)} }`;
  if (ts.isVoidExpression(b)) return stmtOf(b.expression);
  if (ts.isPostfixUnaryExpression(b)) return `${step(b.operand, b.operator === K.PlusPlusToken ? 1 : -1, false).c};`;
  return `${ex(n).c};`;
}
const loopBody = (n, label) => { const s = ts.isBlock(n) ? block(n, true) : st(n); return label?.next ? `{ { ${s} } ${label.name}_next:; }` : `{ ${s} }`; };
function looped(n, f) {
  const l = ts.isLabeledStatement(n.parent) ? { text: n.parent.label.text, name: `${clean(n.parent.label.text)}_${uid()}` } : undefined;
  if (l) { const find = (x) => { if (ts.isContinueStatement(x) && x.label?.text === l.text) l.next = true; if (ts.isBreakStatement(x) && x.label?.text === l.text) l.out = true; if (!isFn(x)) ts.forEachChild(x, find); }; find(n); cx.labels.push(l); }
  const s = f(l);
  if (l) cx.labels.pop();
  return l?.out ? `${s} ${l.name}_out:;` : s;
}
const live = (n) => { const b = bare(n); if (ts.isCallExpression(b) && ts.isPropertyAccessExpression(b.expression) && !b.arguments.length && !b.questionDotToken) { const k = cat(typeOf(b.expression.expression)); if (['keys', 'values', 'entries'].includes(b.expression.name.text) && ['map', 'set', 'array'].includes(k)) return { on: b.expression.expression, what: b.expression.name.text, k }; } const k = cat(typeOf(n)); return k === 'map' || k === 'set' ? { on: n, what: k === 'map' ? 'entries' : 'keys', k } : undefined; };
function forOf(n) {
  return looped(n, (label) => {
    const list = `l${uid()}`, i = `i${uid()}`, src = live(n.expression);
    const init = n.initializer, d = ts.isVariableDeclarationList(init) ? init.declarations[0] : undefined;
    const set = (e) => (d ? (ts.isIdentifier(d.name) ? declare(varOf(d), { ...e, n: e.n ?? varOf(d).t === 'd' }) : unpack(d.name, e)) : `${assign(init, () => e, init).c}; `);
    const pair = d && ts.isArrayBindingPattern(d.name) && d.name.elements.every((b) => ts.isOmittedExpression(b) || (!b.dotDotDotToken && !b.initializer)) ? d.name.elements : undefined;
    const two = (a, b) => (pair ? pair.map((el, q) => (ts.isOmittedExpression(el) ? '' : ts.isIdentifier(el.name) ? declare(varOf(el), { ...(q ? b : a), n: varOf(el).t === 'd' }) : unpack(el.name, q ? b : a))).join('') : set({ c: `array({${conv(a, 'V')}, ${conv(b, 'V')}})`, t: 'V', p: 1, n: false }));
    if (src && src.k !== 'array') {
      const e = { c: `en${uid()}`, }, k = { c: `${e.c}.k`, t: 'V', p: 1 }, v = { c: src.k === 'set' ? `${e.c}.k` : `${e.c}.v`, t: 'V', p: 1 };
      const head = src.what === 'entries' ? two(k, v) : set(src.what === 'keys' ? k : v);
      return `{ const V ${list} = ${val(src.on, 'V')}; for (uint32_t ${i} = 0; ${i} < map(${list})->used; ${i}++) { const Entry ${e.c} = map(${list})->e[${i}]; if (${e.c}.k.b == HOLE) continue; ${head}${loopBody(n.statement, label)} } }`;
    }
    if (src) {
      const at = { c: `(double)${i}`, t: 'd', p: 1 }, v = { c: `at(${list}, ${i})`, t: 'V', p: 1 };
      return `{ const V ${list} = asList(${val(src.on, 'V')}); for (uint32_t ${i} = 0; ${i} < count(${list}); ${i}++) { ${src.what === 'entries' ? two(at, v) : set(src.what === 'keys' ? at : v)}${loopBody(n.statement, label)} } }`;
    }
    return `{ const V ${list} = asList(${val(through(n.expression), 'V')}); for (uint32_t ${i} = 0; ${i} < count(${list}); ${i}++) { ${set({ c: `at(${list}, ${i})`, t: 'V', p: 1, n: d ? undefined : numeric(typeOf(init)) })}${loopBody(n.statement, label)} } }`;
  });
}
function st(n) {
  switch (n.kind) {
    case K.VariableStatement: return n.modifiers?.some((m) => m.kind === K.DeclareKeyword) ? '' : n.declarationList.declarations.map(declaration).join('');
    case K.ExpressionStatement: return stmtOf(n.expression);
    case K.Block: return block(n);
    case K.EmptyStatement: case K.InterfaceDeclaration: case K.TypeAliasDeclaration: case K.ImportDeclaration: case K.ExportDeclaration: case K.ClassDeclaration: return '';
    case K.FunctionDeclaration: { if (!n.body) return ''; const F = fnOf(n); return F.mode === 'lambda' ? lambda(F.name, F) : ''; }
    case K.IfStatement: return `if (${cond(n.expression).c}) { ${ts.isBlock(n.thenStatement) ? block(n.thenStatement, true) : st(n.thenStatement)} }${n.elseStatement ? ` else ${ts.isIfStatement(n.elseStatement) ? st(n.elseStatement) : `{ ${ts.isBlock(n.elseStatement) ? block(n.elseStatement, true) : st(n.elseStatement)} }`}` : ''}`;
    case K.ReturnStatement: if (!n.expression) return cx.ret === 'u' ? 'return;' : `return ${NONE[cx.ret]};`; return cx.ret === 'u' ? `{ ${stmtOf(n.expression)} return; }` : `return ${val(n.expression, cx.ret)};`;
    case K.ThrowStatement: return `throwV(${val(n.expression, 'V')});`;
    case K.ForOfStatement: return forOf(n);
    case K.ForInStatement: return looped(n, (label) => {
      const list = `l${uid()}`, i = `i${uid()}`, d = ts.isVariableDeclarationList(n.initializer) ? n.initializer.declarations[0] : undefined;
      if (!d) return bad(n, 'for in with a name from before').c + ';';
      return `{ const V ${list} = keysIn(${val(n.expression, 'V')}); for (uint32_t ${i} = 0; ${i} < count(${list}); ${i}++) { ${declare(varOf(d), { c: `at(${list}, ${i})`, t: 'V', p: 1, n: false })}${loopBody(n.statement, label)} } }`;
    });
    case K.ForStatement: return looped(n, (label) => {
      const i = n.initializer ? (ts.isVariableDeclarationList(n.initializer) ? n.initializer.declarations.map(declaration).join('') : stmtOf(n.initializer)) : '';
      const step1 = n.incrementor ? (ts.isPostfixUnaryExpression(bare(n.incrementor)) ? step(bare(n.incrementor).operand, bare(n.incrementor).operator === K.PlusPlusToken ? 1 : -1, false).c : ex(n.incrementor).c) : '';
      return `{ ${i}for (; ${n.condition ? cond(n.condition).c : ''}; ${step1}) ${loopBody(n.statement, label)} }`;
    });
    case K.WhileStatement: return looped(n, (label) => `while (${cond(n.expression).c}) ${loopBody(n.statement, label)}`);
    case K.DoStatement: return looped(n, (label) => `do ${loopBody(n.statement, label)} while (${cond(n.expression).c});`);
    case K.LabeledStatement: return ts.isIterationStatement(n.statement, false) ? st(n.statement) : looped(n.statement, () => `{ ${st(n.statement)} }`);
    case K.ContinueStatement: return n.label ? `goto ${cx.labels.findLast((l) => l.text === n.label.text).name}_next;` : 'continue;';
    case K.BreakStatement: return n.label ? `goto ${cx.labels.findLast((l) => l.text === n.label.text).name}_out;` : 'break;';
    case K.TryStatement: {
      if (n.finallyBlock && does(n.finallyBlock)) return bad(n, 'a finally that does more than set something').c + ';';
      const last = n.finallyBlock ? `const auto f${uid()} = atEnd([&] { ${block(n.finallyBlock, true)} }); ` : '';
      if (!n.catchClause) return `{ ${last}${block(n.tryBlock, true)} }`;
      const c = n.catchClause, e = c.variableDeclaration;
      return `${last ? `{ ${last}` : ''}try ${block(n.tryBlock)} catch (const Thrown& th) { ${e ? declare(varOf(e), { c: 'th.v', t: 'V', p: 1 }) : '(void)th; '}${block(c.block, true)} }${last ? ' }' : ''}`;
    }
    case K.SwitchStatement: {
      const t = `t${uid()}`, c = `t${uid()}`, cs = n.caseBlock.clauses, def = cs.findIndex(ts.isDefaultClause);
      return `{ const V ${t} = ${val(n.expression, 'V')}; const int ${c} = ${cs.map((q, i) => (ts.isDefaultClause(q) ? '' : `same(${t}, ${val(q.expression, 'V')}) ? ${i} : `)).join('')}${def}; switch (${c}) { ${cs.map((q, i) => `case ${i}: { ${lines(q.statements)} }`).join('\n')} } }`;
    }
    case K.ExportAssignment: return bad(n, 'export default of something worked out').c + ';';
  }
  return `${bad(n, `the statement ${K[n.kind]}`).c};`;
}

// ---- writing it down --------------------------------------------------------------------------------------------------
const leftOut = [];
/** What changes while the library works, all of it in one struct: there is one of it, or one for every thread. */
const owned = [];
const header = [], wrappers = [], files = [], protos = [];
/** Functions of a few lines that take and give numbers alone: every file sees them whole, so that a compiler can build them into whoever calls them. */
const smalls = [];
const wrapper = (F, name, me) => {
  const { params, ret } = abi(F), xs = params.map((p, i) => (p.rest ? `restOf(a, n, ${i})` : reads(p.k, `arg(a, n, ${i})`))), c = `${name}(${[...(me ? ['me'] : []), ...xs].join(', ')})`;
  return `V ${name}_w(Fn*, V me, const V* a, int n) { (void)me, (void)a, (void)n; ${ret === 'u' ? `${c}; return U;` : `return ${conv({ c, t: ret }, 'V')};`} }`;
};
const nameOfFn = (F) => (F.mode === 'top' ? F.name : methodName(F.node));
for (const f of modules) {
  const name = moduleName.get(f), mod = { name, ics: 0, head: [], fns: [] };
  cx = { mod, ret: 'u', labels: [] };
  const direct1 = (F, name1, me, cls) => { const sig = signature(F, me); cx = { mod, ret: sig.ret, labels: [], cls }; if (F.node.asteriskToken) cx.ret = 'V'; const s = F.node.asteriskToken ? running(F, sig) : bodyOf(F, sig.names, sig.ret, ''); const text = `${CT[sig.ret]} ${name1}(${sig.text}) {\n${s}\n}`, small = !me && s.length < 900 && 'dbil'.includes(sig.ret) && sig.names.every((a) => a.k !== 'V') && !/\bIC_\b|\bfn_\d/.test(s); header.push(`${small ? 'inline ' : ''}${CT[sig.ret]} ${name1}(${sig.text});`); if (small) smalls.push(`// ${where(F.node)}\ninline ${looked(text)}`); else mod.fns.push(`// ${where(F.node)}\n${text}`); };
  for (const F of fns.values()) if (F.mode === 'top' && F.node.getSourceFile() === f) direct1(F, F.name);
  for (const v of ents.values()) if (v.global && v.decl.getSourceFile() === f && v.literal === undefined && !v.math && v.fn?.mode !== 'top') { owned.push(`${CT[v.t]} ${v.name.slice(2)} = ${NONE[v.t]};`); if (v.t === 'V') protos.push(`root(&${v.name});`); }
  for (const c of classes.values()) {
    if (c.node.getSourceFile() !== f) continue;
    const b = baseOf(c), F = ctorFn(c), own1 = ctorOf(c);
    owned.push(`V ${c.name}_0proto = U;`, `Shape* ${c.name}_0shape = nullptr;`);
    protos.push(`root(&G.${c.name}_0proto); G.${c.name}_0proto = ptr(objOf(${b ? `rootShape((Obj*)cell(${b.error ? 'rt().errorProto' : `G.${b.name}_0proto`}))` : 'rt().plain'}, 8)); G.${c.name}_0shape = rootShape((Obj*)cell(G.${c.name}_0proto));`);
    const sig = signature(F, true), pass = sig.names.map((a) => a.c);
    cx = { mod, ret: 'u', labels: [], cls: c.node };
    let s;
    if (own1) s = bodyOf(F, sig.names, 'u', b ? '' : fields(c));
    else s = `${b ? (b.error ? `put(me, ${Kv('message')}, ${pass[0]}, ${ic()}); ` : `${b.name}_0ctor(${['me', ...pass].join(', ')}); `) : ''}${fields(c)}`;
    header.push(`void ${c.name}_0ctor(${sig.text});`, `V ${c.name}_0new(${sig.names.map((a) => `${CT[a.k]} ${a.c}`).join(', ')});`);
    const room = c.node.members.filter(ts.isPropertyDeclaration).length + (own1?.parameters.filter((p) => p.modifiers?.length).length ?? 0) + (b ? 2 : 0);
    mod.fns.push(`// ${where(c.node)}\nvoid ${c.name}_0ctor(${sig.text}) {\n${s}\n}\nV ${c.name}_0new(${sig.names.map((a) => `${CT[a.k]} ${a.c}`).join(', ')}) { const V me = ptr(objOf(G.${c.name}_0shape, ${Math.max(4, room)})); ${c.name}_0ctor(${['me', ...pass].join(', ')}); return me; }`);
    for (const m of c.node.members) {
      if (!((ts.isMethodDeclaration(m) && m.body) || ts.isAccessor(m))) { if (ts.isPropertyDeclaration(m) && m.modifiers?.some((x) => x.kind === K.StaticKeyword)) bad(m, 'something a class itself has'); continue; }
      if (nameOf(m.name) === undefined || m.asteriskToken) { leftOut.push(`${where(m)} ${m.name.getText()}`); continue; }
      const st1 = m.modifiers?.some((x) => x.kind === K.StaticKeyword);
      direct1(fnOf(m), methodName(m), !st1, c.node);
      if (ts.isMethodDeclaration(m) && !st1) protos.push(`define(G.${c.name}_0proto, ${Kv(nameOf(m.name))}, ${fnValue(fnOf(m))});`);
    }
  }
  cx = { mod, ret: 'u', labels: [] };
  const inits = [];
  for (const s of f.statements) { const c = st(s); if (c.trim()) inits.push(c); }
  // (a long list of lines is cut up, so that no one function is more than a compiler likes to look at; what is not global keeps the rest with it)
  const open = varsOf(f) + opened(f);
  header.push(`void ${name}_init();`);
  mod.fns.push(`void ${name}_init() {\n${open}${inits.join('\n')}\n}`);
  files.push(mod);
}
if (apiName) for (const s of program.getSourceFile(entry.replaceAll('\\', '/')).statements) if (ts.isFunctionDeclaration(s) && s.body && s.modifiers?.some((m) => m.kind === K.ExportKeyword)) fnValue(fnOf(s));
// (values made while the wrappers are written may ask for more)
for (const F of valued.keys()) { const name = nameOfFn(F), st1 = F.node.modifiers?.some((x) => x.kind === K.StaticKeyword); wrappers.push(wrapper(F, name, F.mode === 'method' && !st1)); }

// (in pieces of a few thousand letters, for a compiler may take no longer ones)
const cStr = (s) => { let o = '', n = 0; for (const b of Buffer.from(s, 'utf8')) { if (n && n % 8000 === 0) o += '"\n"'; n++; o += b === 34 || b === 92 ? `\\${String.fromCharCode(b)}` : b >= 32 && b < 127 && b !== 63 ? String.fromCharCode(b) : `\\${b.toString(8).padStart(3, '0')}`; } return `"${o}"`; };
if (problems.size) {
  const list = [...problems].sort((a, b) => b[1].length - a[1].length);
  console.error(`${list.reduce((s, [, w]) => s + w.length, 0)} things have no C++:`);
  for (const [what, w] of list) console.error(`  ${String(w.length).padStart(5)}  ${what}   ${w.slice(0, 3).join('  ')}`);
}
fs.mkdirSync(outDir, { recursive: true });
const put1 = (name, text) => { const p = path.join(outDir, name); if (!fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== text) fs.writeFileSync(p, text); };
const made = '// Made from the TypeScript by native/translate/translate.mjs. A change is made there, not here.\n';
put1('gen.h', `${made}#pragma once
#include <new>
#include "rt.h"
#include "gen_help.h"
#include "clip.h"
namespace gen { inline namespace JS_ABI {
using namespace js;
/** What changes while the library works: its words, the shapes of its objects, what its files keep, and what each place that reads a property saw last. */
struct Own {
V S[${strings.size}];
Str* K[${strings.size}];
Shape* Sh[${Math.max(1, shapes.size)}];
V FV[${Math.max(1, valued.size)}];
V RE[${Math.max(1, regexes.length)}];
${owned.join('\n')}
${files.map((m) => `IC ic_${m.name}[${Math.max(1, m.ics)}];`).join('\n')}
};
#if defined(FLEX_THREADS)
extern constinit thread_local Own* own;
#define G (*gen::own)
#else
extern unsigned char own[];
#define G (*(gen::Own*)gen::own)
#endif
/** Runs the library's own lines, once on each thread that makes something: call it before anything else here, after an Enter. */
void init();
${header.join('\n')}
${smalls.join('\n')}
} }
`);
// (before the words are written down, for it has some of its own)
const api = apiName && apiOf({ ts, ck, file: program.getSourceFile(entry.replaceAll('\\', '/')), name: apiName, made, wrapped: (n) => `${nameOfFn(fnOf(n))}_w`, word: (w) => `G.K[${S(w)}]` });
const words = [...strings.keys()];
put1('tables.cpp', `${made}#include "gen.h"\nnamespace gen { inline namespace JS_ABI {\nstatic const struct { const char* s; uint32_t n; } WORDS[] = {\n${words.map((s) => `{${cStr(s)}, ${Buffer.byteLength(s)}}`).join(',\n')}\n};\nstatic const uint16_t KEYS[] = {${[...shapes.keys()].flatMap((k) => { const ks = JSON.parse(k); return [ks.length, ...ks.map((x) => S(x))]; }).join(', ')}, 0};\n${wrappers.join('\n')}\n#if defined(FLEX_THREADS)\nconstinit thread_local Own* own = nullptr;\n#else\nalignas(Own) unsigned char own[sizeof(Own)];\nstatic bool made = false;\n#endif\nvoid init() {\n#if defined(FLEX_THREADS)\n  if (own) return;\n  own = new Own();\n  atLeave(own, [](void* p) { delete (Own*)p; own = nullptr; });\n#else\n  if (made) return;\n  made = true;\n  new (own) Own();\n  atLeave(nullptr, [](void*) { made = false; });\n#endif\n  for (uint32_t i = 0; i < ${words.length}; i++) G.K[i] = intern(WORDS[i].s, WORDS[i].n), G.S[i] = ptr(G.K[i]);\n  const uint16_t* k = KEYS;\n  for (uint32_t i = 0; i < ${shapes.size}; i++) { Shape* s = rt().plain; for (int n = *k++; n--;) s = shapeWith(s, G.K[*k++]); G.Sh[i] = s; }\n${[...valued.keys()].map((F, i) => `  root(&G.FV[${i}]); G.FV[${i}] = fnv(${nameOfFn(F)}_w, ${F.node.parameters.length}, {});`).join('\n')}\n${regexes.map(([s, f], i) => `  G.RE[${i}] = regex(${cStr(s)}, "${f}");`).join('\n')}\n  ${protos.join('\n  ')}\n${files.map((m) => `  ${m.name}_init();`).join('\n')}\n}\n} }\n`);
/** What a package asks to be kept with whatever is made from it. */
const notices = new Map();
function noticeOf(f) {
  const m = /^(.*\/node_modules\/((?:@[^/]+\/)?[^/]+))\//.exec(f.fileName);
  if (!m) return '';
  if (!notices.has(m[1])) {
    const own = fs.readdirSync(m[1]).find((x) => /^licen[cs]e/i.test(x)), readme = fs.readdirSync(m[1]).find((x) => /^readme/i.test(x)), { version, license } = JSON.parse(fs.readFileSync(`${m[1]}/package.json`, 'utf8'));
    const text = own ? fs.readFileSync(`${m[1]}/${own}`, 'utf8') : readme && /^#+ *licen[cs]e\s*$([\s\S]*)/im.exec(fs.readFileSync(`${m[1]}/${readme}`, 'utf8'))?.[1];
    if (!text) throw new Error(`${m[2]} has no notice to keep`);
    notices.set(m[1], `// Made from ${m[2]} ${version} (${license}), whose notice is kept:\n//\n${text.trim().split(/\r?\n/).map((l) => `// ${l}`.trimEnd()).join('\n')}\n`);
  }
  return notices.get(m[1]);
}
const noticeFor = new Map(modules.map((f) => [moduleName.get(f), Object.keys(written).some((k) => f.fileName.endsWith(k)) ? '' : noticeOf(f)]));
const keep = new Set(['gen.h', 'tables.cpp']);
if (api) keep.add(`${apiName}.h`).add(`${apiName}.cpp`), put1(`${apiName}.h`, api.header), put1(`${apiName}.cpp`, api.source), console.log(`${apiName}.h: ${api.functions} functions, ${api.structs} structs`);
for (const m of files) { keep.add(`${m.name}.cpp`); put1(`${m.name}.cpp`, `${made}${noticeFor.get(m.name)}#include "gen.h"\n#define IC_ G.ic_${m.name}\nnamespace gen { inline namespace JS_ABI {\n${m.head.join('\n')}\n${m.fns.map(looked).join('\n')}\n} }\n#undef IC_\n`); }
for (const f of fs.readdirSync(outDir)) if (f.endsWith('.cpp') && !keep.has(f)) fs.rmSync(path.join(outDir, f));
if (leftOut.length) console.log(`left out, for nothing here can call them: ${leftOut.join(', ')}`);
const modes = {};
for (const F of fns.values()) modes[F.mode] = (modes[F.mode] ?? 0) + 1;
console.log(`${files.length} modules, ${words.length} words, ${shapes.size} shapes, ${[...keep].reduce((s, f) => s + fs.statSync(path.join(outDir, f)).size, 0) >> 10} KB of C++; functions: ${Object.entries(modes).map(([k, v]) => `${k} ${v}`).join(', ')}`);
process.exitCode = problems.size ? 1 : 0;
