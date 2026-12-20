// What this computer has. The installed app can ask the system; a browser only tells a little, and then the rest is a careful guess.
const GB = 2 ** 30;
export const shortName = n => (n.match(/ANGLE \([^,]*, (.*?)( \(0x| Direct3D|, )/)?.[1] || n || 'Unknown').replace(/\((R|TM)\)/g, '').replace(/\s+/g, ' ').trim();

export async function readHardware(gl, gpuName) {
  const c = gl.getContext(), name = shortName(gpuName), own = /nvidia|geforce|rtx|gtx|quadro|radeon (rx|pro)|arc\b.*(a|b)\d{3}/i.test(name), app = await window.desktop?.machine?.().catch(() => null) || null;
  const H = { name, separate: own, cores: app?.cores || navigator.hardwareConcurrency || 4, ram: app?.ram || (navigator.deviceMemory ? navigator.deviceMemory * GB : 0), ramAtMost: !app && navigator.deviceMemory === 8, processor: app?.processor || '', disk: '', largest: c.getParameter(c.MAX_TEXTURE_SIZE), samples: c.getParameter(c.MAX_SAMPLES), vram: 0, vramFrom: '', webgpu: 'not available' };
  const g = app?.gpus?.find(v => name.includes(v.name.replace(/\((R|TM)\)/g, '').trim()) || v.name.replace(/\((R|TM)\)/g, '').includes(name)); if (own && g?.memory) { H.vram = g.memory; H.vramFrom = 'read from the driver'; }
  // Only a line of information, and the graphics process answers late while it is busy starting: nobody waits for it
  setTimeout(() => navigator.gpu?.requestAdapter().then(a => { if (a) H.webgpu = `available (${a.info?.vendor || 'unknown'}${a.info?.architecture ? ' ' + a.info.architecture : ''})`; }, () => {}), 3000);
  return H;
}
// The share of graphics memory the app may fill. A chip without its own memory borrows from the computer, so it gets a part of that.
export function budgetOf(H) {
  if (H.separate && H.vram) return { bytes: Math.max(.35 * GB, Math.min(H.vram * .6, H.vram - 1.2 * GB)), why: `60% of the ${(H.vram / GB).toFixed(0)} GB on the graphics card` };
  if (H.separate) return { bytes: 1.5 * GB, why: 'a graphics card whose memory is not known' };
  if (H.ram) return { bytes: Math.max(.3 * GB, Math.min(2.5 * GB, H.ram * .12)), why: `12% of the computer's ${(H.ram / GB).toFixed(0)} GB, which this graphics chip shares` };
  return { bytes: .6 * GB, why: 'memory not known, so a small share' };
}
