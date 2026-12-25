import { spawn } from 'node:child_process';

/**
 * Windows takes a run without a window for background work, and may keep all of it on a processor's slow cores while the fast
 * ones idle, until tests run out of their time. A process can be marked as not being that, but its children do not take the
 * mark over: so a helper beside the run marks it and its workers as they come. (Elsewhere there is nothing to do.)
 */
export default function fullSpeed(): (() => void) | undefined {
  if (process.platform !== 'win32') return;
  const code = `
Add-Type 'using System; using System.Runtime.InteropServices;
public static class Speed {
  [StructLayout(LayoutKind.Sequential)] struct State { public uint Version, Control, On; }
  [DllImport("kernel32.dll")] static extern bool SetProcessInformation(IntPtr process, int what, ref State state, int size);
  // 4 is ProcessPowerThrottling, 1 its speed: under our control, and off
  public static void Full(IntPtr process) { var s = new State { Version = 1, Control = 1, On = 0 }; SetProcessInformation(process, 4, ref s, 12); }
}'
while (Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue) {
  foreach ($p in Get-CimInstance Win32_Process -Filter 'ProcessId=${process.pid} or ParentProcessId=${process.pid}') { try { [Speed]::Full((Get-Process -Id $p.ProcessId -ErrorAction Stop).Handle) } catch {} }
  Start-Sleep -Milliseconds 1000
}`;
  const helper = spawn('powershell', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(code, 'utf16le').toString('base64')], { stdio: 'ignore', windowsHide: true });
  // (where it cannot run, the tests do all the same)
  helper.on('error', () => {});
  helper.unref();
  return () => void helper.kill();
}
