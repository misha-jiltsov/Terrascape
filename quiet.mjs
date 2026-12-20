// Long jobs on the graphics card wait while the app is the window in front, or anything else keeps the card busy.
import { execFile } from 'node:child_process';
const run = (cmd, args) => new Promise(r => execFile(cmd, args, { windowsHide: true, timeout: 8000 }, (e, out) => r(e ? '' : out)));
let asked = 0; // the name of the program whose window is in front
const FRONT = `$t = Add-Type -PassThru -Name W -Namespace Q -MemberDefinition '[DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr h, out uint p);'; $p = 0; [void]$t::GetWindowThreadProcessId($t::GetForegroundWindow(), [ref]$p); (Get-Process -Id $p).ProcessName`;
// leave: what to do instead of waiting, for a process that holds much memory
export async function quiet(log = () => {}, leave = null) {
  if (process.env.TERRASCAPE_HURRY || Date.now() - asked < 15000) return; let told = false; for (;;) {
    const app = process.platform === 'win32' && /^Terrascape$/im.test((await run('powershell', ['-NoProfile', '-Command', FRONT])).trim()), load = []; if (!app) for (let i = 0; i < 3; i++) { load.push(+(await run('nvidia-smi', ['--query-gpu=utilization.gpu', '--format=csv,noheader,nounits'])).trim().split('\n')[0] || 0); await new Promise(r => setTimeout(r, 300)); }
    if (!app && Math.min(...load) < 40) { asked = Date.now(); return; } leave?.(); if (!told) { told = true; log(app ? 'waiting: the app is in use' : 'waiting: the graphics card is busy'); } await new Promise(r => setTimeout(r, 20000));
  }
}
