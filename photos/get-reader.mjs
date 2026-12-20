// Downloads the better photo reader (find-parts-vl.mjs) into TERRASCAPE_MODELS, telling how far it is: PROGRESS download <bytes> <of>. Started by the app only when the user turns the reader on
import { load, SIZE } from './find-parts-vl.mjs';
const got = {}; let last = 0; await load(p => { if (p.status === 'progress' && p.file) { got[p.file] = p.loaded || 0; const n = Object.values(got).reduce((a, b) => a + b, 0); if (Date.now() - last > 500) { last = Date.now(); console.log(`PROGRESS download ${Math.round(n)} ${Math.max(SIZE, n)}`); } } });
console.log(`PROGRESS download ${SIZE} ${SIZE}`); console.log('ready'); process.exit(0);
