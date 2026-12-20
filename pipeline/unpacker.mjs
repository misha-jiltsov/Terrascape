// A thread that unpacks tiles of a laser scan. It keeps only the points inside a box and hands them over as whole numbers, exactly as the file holds them.
import { parentPort } from 'node:worker_threads';
import { unpack } from './scan.mjs';

parentPort.on('message', async ({ file, box }) => {
  try {
    let n = 0, size = 65536, xyz = new Int32Array(size * 3), marks = new Uint8Array(size * 3), form = null;
    const read = await unpack(Buffer.from(file.buffer, file.byteOffset, file.length), (x, y, z, c, r, rs, X, Y, Z, f) => { form = f; if (x < box[0] || y < box[1] || x > box[2] || y > box[3]) return; if (n === size) { size *= 2; const a = new Int32Array(size * 3), b = new Uint8Array(size * 3); a.set(xyz); b.set(marks); xyz = a; marks = b; } const o = n++ * 3; xyz[o] = X; xyz[o + 1] = Y; xyz[o + 2] = Z; marks[o] = c; marks[o + 1] = r; marks[o + 2] = rs; });
    parentPort.postMessage({ read, n, xyz, marks, form }, [xyz.buffer, marks.buffer]);
  } catch (e) { parentPort.postMessage({ error: e.message }); }
});
