#!/usr/bin/env python3
"""Builds the C++ (native/src) piece by piece and holds it against what Node makes, kind by kind.

  python native/port.py cc land/flow.cpp …            compiles these alone and says what is wrong
  python native/port.py check plant plantOf [--match oak]   builds what these kinds of tests/prints.json need, asks every case of them, says which are other
  python native/port.py dump plant --match '"oak","variant":0'   the same, and of the first few that are other the first number that is, with where it is
A kind is one of `of` in tests/prints.json, a table `table_BIOMES`. What a program needs is found from its includes: `x.h` brings `x.cpp`.
Models come from Node (`native/build-port/models.json`); with --planned from the library's own plan.
Compiled files are kept in native/build-port and made again when they or a header they read has changed."""
import argparse, glob, json, os, re, shutil, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SRC = os.path.join(ROOT, 'native', 'src'); OUT = os.path.join(ROOT, 'native', 'build-port')
CXX = os.environ.get('CXX') or shutil.which('g++') or sys.exit('no g++ here: name a compiler in CXX')
FLAGS = ['-std=c++20', '-O1', '-ffp-contract=off', '-DFLEX_CLIP=flexenv_clip', '-Wall', '-Wextra', '-Wno-unused-parameter', '-Wno-unused-function', '-Wno-missing-field-initializers', '-Wno-parentheses', '-Wno-sign-compare', *(['-Wa,-mbig-obj'] if os.name == 'nt' else [])]
if os.name == 'nt': os.environ['PATH'] = os.path.dirname(CXX) + os.pathsep + os.environ['PATH']
NOWIN = 0x08000000 | 0x00000080 if os.name == 'nt' else 0  # no window, high priority: windowless programs are kept on the slow cores otherwise
SLOTS = 6  # compilers at once, however many use this tool

def run(cmd, **k): return subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace', creationflags=NOWIN, **k)
def obj(rel): return os.path.join(OUT, 'obj', rel[:-4] + '.o')
class Slot:
    """One of a few places that whoever compiles has to take."""
    def __enter__(s):
        d = os.path.join(OUT, 'slots'); os.makedirs(d, exist_ok=True)
        while True:
            for i in range(SLOTS):
                s.p = os.path.join(d, str(i))
                try: os.close(os.open(s.p, os.O_CREAT | os.O_EXCL)); return
                except (FileExistsError, PermissionError):
                    try:
                        if time.time() - os.path.getmtime(s.p) > 300: os.remove(s.p)
                    except OSError: pass
            time.sleep(0.1)
    def __exit__(s, *a):
        try: os.remove(s.p)
        except OSError: pass
def deps(o):
    try: text = open(o[:-2] + '.d', encoding='utf-8', errors='replace').read()
    except OSError: return None
    return [x.replace('\\ ', ' ') for x in re.sub(r'\\\n', ' ', text).split(': ', 1)[1].split()]
def stale(o, src):
    if not os.path.exists(o): return True
    t = os.path.getmtime(o); d = deps(o)
    if os.path.getmtime(os.path.join(OUT, 'pch', 'all.h.gch')) > t: return True  # its headers are in no list of an object's: old ones beside new break the heap
    return d is None or os.path.getmtime(src) > t or any(not os.path.exists(x) or os.path.getmtime(x) > t for x in d if 'build-port' not in x)
def pch():
    g = os.path.join(OUT, 'pch', 'all.h.gch'); os.makedirs(os.path.dirname(g), exist_ok=True)
    heads = [os.path.join(SRC, h) for h in ('all.h', 'base.h', 'fields.h', 'geom.h', 'json.h', 'maths.h', 'model.h', 'noise.h', 'rng.h')]
    if os.path.exists(g) and all(os.path.getmtime(h) <= os.path.getmtime(g) for h in heads): return
    open(os.path.join(OUT, 'pch', 'all.h'), 'w').write('#include "%s"\n' % heads[0].replace('\\', '/'))
    tmp = '%s.%d.tmp' % (g, os.getpid()); r = run([CXX, *FLAGS, '-x', 'c++-header', os.path.join(OUT, 'pch', 'all.h'), '-o', tmp])
    if r.returncode: sys.exit(r.stderr[:6000])
    os.replace(tmp, g)
def compile(rel):
    src = os.path.normpath(os.path.join(SRC, rel)); o = obj(rel); os.makedirs(os.path.dirname(o), exist_ok=True)
    if not stale(o, src): return rel, None
    tmp = '%s.%d.tmp' % (o, os.getpid())
    with Slot(): r = run([CXX, *FLAGS, '-include', os.path.join(OUT, 'pch', 'all.h'), '-MMD', '-MF', o[:-2] + '.d', '-MT', 'x', '-c', src, '-o', tmp])
    if r.returncode:
        for f in (tmp, o):
            if os.path.exists(f): os.remove(f)
        return rel, r.stderr
    os.replace(tmp, o)
    return rel, r.stderr if 'warning' in r.stderr else ''
def many(rels, jobs):
    """Compiles some, says what is wrong with them, and gives those that did not compile."""
    bad = []
    with ThreadPoolExecutor(jobs) as ex:
        for rel, err in ex.map(compile, rels):
            if err: print('--- ' + rel + '\n' + '\n'.join(l for l in err.split('\n')[:400] if not re.search(r'required (from|by)|In instantiation|In file included|^\s+from ', l))[:5000])
            if err is not None and not os.path.exists(obj(rel)): bad.append(rel)
    return bad
def everything(first, jobs):
    """Those files and all that their includes bring, compiled."""
    done, wave, bad = set(), list(first), []
    while wave:
        done.update(wave); bad += many(wave, jobs); nxt = set()
        for rel in wave:
            for h in deps(obj(rel)) or [] if os.path.exists(obj(rel)) else []:
                h = os.path.normpath(h)
                if not h.startswith(os.path.normpath(SRC)) or not h.endswith('.h'): continue
                c = os.path.relpath(h, SRC).replace('\\', '/')[:-2] + '.cpp'
                if c not in done and os.path.exists(os.path.join(SRC, c)): nxt.add(c)
        wave = sorted(nxt)
    return sorted(done), bad
def tsx(*a):
    r = run(['node', os.path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs'), os.path.join(SRC, 'test', 'node.ts'), *a], cwd=ROOT)
    if r.returncode: sys.exit('Node: ' + r.stderr[-3000:])
def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('what', choices=['cc', 'check', 'dump', 'models']); a.add_argument('of', nargs='*')
    a.add_argument('--match', default=''); a.add_argument('--planned', action='store_true'); a.add_argument('--jobs', type=int, default=4); a.add_argument('--parts', type=int, default=3)
    o = a.parse_args(); t0 = time.time(); os.makedirs(OUT, exist_ok=True)
    models = os.path.join(OUT, 'models.json')
    if o.what == 'models': tsx('models', models); return
    pch()
    if o.what == 'cc': sys.exit(1 if many([f.replace('\\', '/').split('native/src/')[-1] for f in o.of], o.jobs) else 0)
    lands = {'land', 'points', 'ground', 'country', 'rim', 'water', 'sheets', 'strew', 'moment', 'derive', 'solids', 'heightfield', 'ways'} & set(o.of)
    missing = [k for k in o.of if not os.path.exists(os.path.join(SRC, 'test', 'makes', k + '.cpp'))]
    if missing: sys.exit('no native/src/test/makes/%s.cpp' % missing[0])
    # (what the precompiled header reads is in nobody's list of includes)
    first = [h + '.cpp' for h in ('base', 'geom', 'json', 'maths', 'noise', 'rng')] + ['test/prints.cpp', 'test/makes.cpp', 'test/planned.cpp' if o.planned else 'test/told.cpp', 'test/lands.cpp' if lands else 'test/nolands.cpp'] + ['test/makes/%s.cpp' % k for k in o.of]
    files, bad = everything(first, o.jobs)
    if bad: sys.exit('does not compile: ' + ', '.join(bad))
    d = os.path.join(OUT, 'as', '-'.join(o.of)[:80] + ('-planned' if o.planned else '')); os.makedirs(d, exist_ok=True)
    reg = os.path.join(d, 'kinds.cpp'); exe = os.path.join(d, 'prints-%d.exe' % os.getpid()); rsp = os.path.join(d, 'link-%d.rsp' % os.getpid())
    open(reg, 'w').write('#include "%s/test/makes.h"\nnamespace env::test {\n%s\nconst List<Named_> MAKES{%s};\n}\n' % (SRC.replace('\\', '/'), '\n'.join('Given make_%s(const Asked&);' % k for k in o.of), ', '.join('{"%s", make_%s}' % (k, k) for k in o.of)))
    open(rsp, 'w').write(' '.join('"%s"' % obj(f).replace('\\', '/') for f in files))
    r = run([CXX, *FLAGS, '-include', os.path.join(OUT, 'pch', 'all.h'), reg, '@' + rsp, *(['-Wl,--stack,33554432', '-static'] if os.name == 'nt' else []), '-o', exe]); os.remove(rsp)
    if r.returncode: sys.exit('\n'.join(sorted({l.split('.text')[-1][:300] for l in r.stderr.split('\n') if 'undefined' in l or 'error' in l or 'multiple' in l}))[:5000] or r.stderr[:4000])
    print('built in %.1f s' % (time.time() - t0)); t0 = time.time()
    if not os.path.exists(models): tsx('models', models)
    cpp = os.path.join(d, 'cpp'); node = os.path.join(d, 'node'); env = {**os.environ, 'FLEX_MODELS': models}
    if o.what == 'dump':
        for p in (cpp, node): shutil.rmtree(p, True); os.makedirs(p)
    parts = 1 if o.what == 'dump' else o.parts
    ps = [subprocess.Popen([exe, os.path.join(ROOT, 'tests', 'prints.json'), str(i), str(parts), o.match, *([cpp] if o.what == 'dump' else [])], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding='utf-8', errors='replace', env=env, creationflags=NOWIN) for i in range(parts)]
    sums = {}; other = 0
    for p in ps:
        out, err = p.communicate()
        if p.returncode not in (0, 1): print('broke off with %s %s' % (hex(p.returncode & 0xffffffff), err[-600:])); other += 1
        for l in out.split('\n'):
            if l.startswith('sum '):
                _, k, n, bad, ms = l.split(); s = sums.setdefault(k, [0, 0, 0]); s[0] += int(n); s[1] += int(bad); s[2] += float(ms); other += int(bad)
            elif l: print(l)
    os.remove(exe)
    for k, (n, bad, ms) in sorted(sums.items()): print('%s: %d cases, %d other, %.1f s' % (k, n, bad, ms / 1000))
    print('%.1f s' % (time.time() - t0))
    if o.what == 'dump' and (which := sorted(f[:-4] for f in os.listdir(cpp))):
        tsx('dump', node, *which)
        for w in which:
            A, B = (open(os.path.join(p, w + '.txt'), encoding='utf-8').read().split('\n') for p in (node, cpp))
            k = next((i for i in range(min(len(A), len(B))) if A[i] != B[i]), min(len(A), len(B))); off = sum(x != y for x, y in zip(A, B))
            print('--- %s: %d lines in Node, %d in C++, %d differ, the first at %d' % (w, len(A), len(B), off, k))
            for i in range(max(0, k - 2), min(k + 4, max(len(A), len(B)))): print('  %s Node %s\n    C++  %s' % ('>' if i == k else ' ', A[i][:200] if i < len(A) else '(over)', B[i][:200] if i < len(B) else '(over)'))
        print('all of it: %s and %s' % (node, cpp))
    sys.exit(1 if other or not sums else 0)
main()
