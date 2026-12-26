#!/usr/bin/env python3
"""
Whose the fingerprints are that differ between two states of the repository: whose.py FROM TO (commits; or `.` for the files as they lie here).
A fingerprint is of this look if it was asked for by its name or by what only it has (`facets` and whatever begins so); every other one that differs is named.
"""
import collections, json, subprocess, sys
def cases(at):
    t = open('tests/prints.json').read() if at == '.' else subprocess.check_output(['git', 'show', f'{at}:tests/prints.json'], text=True)
    return {json.dumps({k: v for k, v in c.items() if k != 'gives'}, sort_keys=True): c['gives'] for c in json.loads(t)['cases']}
a, b = (cases(r) for r in sys.argv[1:3]); own = lambda k: '"faceted"' in k or json.loads(k)['of'].startswith('facet')
kinds = {'other than before': [k for k in a if k in b and a[k] != b[k]], 'gone': [k for k in a if k not in b], 'new': [k for k in b if k not in a]}
print(f'{len(a)} and {len(b)} fingerprints; {sum(k in b and a[k] == b[k] for k in a)} are the same')
for what, keys in kinds.items():
    print(f'{what}: {len(keys)}, of this look {sum(map(own, keys))}', *(f'\n  not of it: {k}' for k in keys if not own(k)))
