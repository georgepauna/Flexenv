// Ninja for the C++ on Windows. Visual Studio's own builds look through all their projects before they compile one file, for six seconds and more;
// Ninja, which is installed with them, has begun after a third of one. It asks for the compiler in the environment, as `vcvars64.bat` puts it there.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { KEPT, sum } from './reads';

/** What CMake is told and in what environment, or nothing where that is not to be had or another choice was made. */
export function ninja(): { args: string[]; env: NodeJS.ProcessEnv } | null {
  const { env } = process, where = join(env['ProgramFiles(x86)'] ?? '', 'Microsoft Visual Studio/Installer/vswhere.exe'), args = ['-G', 'Ninja', '-DCMAKE_BUILD_TYPE=Release'];
  if (process.platform !== 'win32' || env.CMAKE_GENERATOR || env.CXX || !existsSync(where)) return null;
  const asked = (what: string): string => execFileSync(where, ['-latest', '-products', '*', '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', what], { encoding: 'utf8' }).trim();
  const at = asked('installationPath'), bat = join(at, 'VC/Auxiliary/Build/vcvars64.bat'), beside = join(at, 'Common7/IDE/CommonExtensions/Microsoft/CMake/Ninja');
  if (!at || !existsSync(bat) || !existsSync(join(beside, 'ninja.exe'))) return null;
  // (the script takes seconds, and says the same until the compiler is another)
  const key = sum(at, asked('installationVersion'), env.Path ?? env.PATH ?? ''), file = join(KEPT, 'compiler.json'), had = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as { key: string; more: NodeJS.ProcessEnv }) : null;
  if (had?.key === key) return { args, env: { ...env, ...had.more } };
  const said = spawnSync('cmd.exe', ['/d', '/s', '/c', `"call "${bat}" >nul 2>nul && set"`], { encoding: 'utf8', windowsVerbatimArguments: true, maxBuffer: 1 << 24 }).stdout ?? '';
  const all = Object.fromEntries(said.split(/\r?\n/).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)])), path = Object.keys(env).find((k) => k.toLowerCase() === 'path') ?? 'Path';
  const more: NodeJS.ProcessEnv = { INCLUDE: all.INCLUDE, LIB: all.LIB, LIBPATH: all.LIBPATH, [path]: `${beside};${all[Object.keys(all).find((k) => k.toLowerCase() === 'path')!]}` };
  if (!more.INCLUDE || !more.LIB) return null;
  mkdirSync(KEPT, { recursive: true }), writeFileSync(file, JSON.stringify({ key, more }));
  return { args, env: { ...env, ...more } };
}
