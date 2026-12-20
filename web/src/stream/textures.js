// Turns what a worker prepared into textures, and gives large pictures of a place their small form.
import * as THREE from '../../three.module.js';

let ready = null; // does this graphics chip read BC1 pictures with screen colours?
export const compresses = gl => ready ??= !!(gl.extensions.has('WEBGL_compressed_texture_s3tc') && gl.extensions.has('WEBGL_compressed_texture_s3tc_srgb'));
export const saved = { pictures: 0, before: 0, after: 0 }; // bytes these pictures would take, and take

export function textureOf(p, anisotropy = 4) {
  let t, full = p.width * p.height * 4 * 4 / 3; if (p.mips) { t = new THREE.CompressedTexture(p.mips, p.width, p.height, THREE.RGB_S3TC_DXT1_Format); t.minFilter = THREE.LinearMipmapLinearFilter; t.bytes = p.mips.reduce((s, m) => s + m.data.length, 0); }
  else { t = new THREE.DataTexture(p.data, p.width, p.height); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.bytes = full; }
  t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anisotropy; t.needsUpdate = true; saved.pictures++; saved.before += full; saved.after += t.bytes; return t;
}
// Hands a texture to the graphics chip now, and lets go of the copy in main memory
export function hand(gl, t) { gl.initTexture(t); if (t.isCompressedTexture) t.mipmaps = []; else t.image = { data: null, width: t.image.width, height: t.image.height }; return t; }
// Replaces the picture of a material by its small form, made in a worker. Uses the same shader, so nothing has to be compiled again.
export async function shrink(gl, pool, materials) {
  if (!compresses(gl)) return; const old = materials[0].map, bitmap = await createImageBitmap(old.image), t = textureOf(await pool.run({ do: 'picture', bitmap, small: true }, [bitmap]), old.anisotropy); hand(gl, t); for (const m of materials) m.map = t; old.dispose(); return t;
}
