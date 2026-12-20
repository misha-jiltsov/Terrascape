// The Hyper-real mode: off unless chosen. The place is drawn into a picture that keeps its full range of light, and the steps below finish it before it reaches the screen:
// - three shadow maps, one inside the other, so shadows are sharp at your feet and still there far away (the materials pick the right one, see render/materials.js)
// - corners, kerbs and the ground under cars get less light from the sky (ambient occlusion, worked out from the distances in the picture)
// - windows mirror the street where it is in view; where it is not, the sky they already mirror stays
// - bright things glow a little, the exposure follows the light as in a camera, and the colours are fitted to the screen like film
// All of it is worked out from the picture itself, so it knows no place.
import * as THREE from '../../three.module.js';
import { U } from './materials.js';

U.hyper = { value: 0 };
const STEPS = 5; // sizes of the glow
const VIEW = `varying vec2 v;uniform sampler2D depth;uniform vec2 lens,range;
float far(vec2 u){float d=texture2D(depth,u).r;return range.x*range.y/(range.y-d*(range.y-range.x));}
vec3 spot(vec2 u){float z=far(u);return vec3((u*2.-1.)*lens*z,-z);}
vec3 facing(vec2 u,vec3 p,vec2 px){vec3 l=p-spot(u-vec2(px.x,0.)),r=spot(u+vec2(px.x,0.))-p,d=p-spot(u-vec2(0.,px.y)),t=spot(u+vec2(0.,px.y))-p;return normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(d.z)<abs(t.z)?d:t));}
float grain(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}`;

export function createHyper(gl, scene, sky) {
  const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), paper = new THREE.Scene(), sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); sheet.frustumCulled = false; paper.add(sheet);
  const pass = (uniforms, fragmentShader, toneMapped = false) => new THREE.ShaderMaterial({ uniforms, fragmentShader, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', depthTest: false, depthWrite: false, toneMapped });
  const shared = { depth: { value: null }, lens: { value: new THREE.Vector2() }, range: { value: new THREE.Vector2() }, size: { value: new THREE.Vector2() }, half2: { value: new THREE.Vector2() } };
  // how much of the sky each spot sees, within about a metre and a half. x: that part, y: the distance, so that blurring stays on one surface
  const corners = pass(shared, `${VIEW}uniform vec2 size,half2;void main(){float z=far(v);if(z>180.){gl_FragColor=vec4(1.,z,0.,1.);return;}vec3 p=spot(v),n=facing(v,p,1./size);p+=n*(.004*z+.01);float R=1.5+z*.012,turn=grain(gl_FragCoord.xy)*6.2832,reach=min(R/(z*lens.y*2.),.22),sum=0.;
for(int i=0;i<14;i++){float k=(float(i)+.5)/14.,a=turn+float(i)*2.39996;vec2 u=v+vec2(cos(a)*half2.y/half2.x,sin(a))*reach*k*k;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)continue;vec3 d=spot(u)-p;float l=length(d);sum+=max(0.,dot(d/max(l,1e-3),n)-.1)*smoothstep(R,R*.25,l);}
gl_FragColor=vec4(mix(clamp(1.-sum*2.5/14.,0.,1.),1.,smoothstep(90.,180.,z)),z,0.,1.);}`);
  const soften = pass({ map: { value: null }, half2: shared.half2 }, 'varying vec2 v;uniform sampler2D map;uniform vec2 half2;void main(){vec2 c=texture2D(map,v).rg;float s=0.,w=0.;for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec2 q=texture2D(map,v+vec2(i,j)/half2).rg;float k=exp(-abs(q.y-c.y)/(.02*c.y+.05));s+=q.x*k;w+=k;}gl_FragColor=vec4(s/w,c.y,0.,1.);}');
  const shade = pass({ ...shared, map: { value: null }, corner: { value: null }, open: { value: 0 } }, `${VIEW}uniform sampler2D map,corner;uniform vec2 size,half2;uniform float open;void main(){vec4 c=texture2D(map,v);vec3 col=max(c.rgb,0.);float z=far(v);
if(open<.5&&z<200.){vec2 g=v*half2-.5,f=fract(g);g=(floor(g)+.5)/half2;float s=0.,w=0.;for(int j=0;j<2;j++)for(int i=0;i<2;i++){vec2 q=texture2D(corner,g+vec2(i,j)/half2).rg;float k=(i==0?1.-f.x:f.x)*(j==0?1.-f.y:f.y)*exp(-abs(q.y-z)/(.02*z+.05))+1e-4;s+=q.x*k;w+=k;}float o=s/w,l=dot(col,vec3(.25,.6,.15));col*=mix(o,1.,.35*smoothstep(.3,1.4,l));}
float F=1.-c.a;if(F>.04&&z<150.){vec3 p=spot(v),n=facing(v,p,1./size),r=reflect(normalize(p),n);p+=n*(.03+.006*z);float t=.3+.02*z,was=0.;bool hit=false;vec2 u=v;for(int i=0;i<36;i++){float k=t;vec3 q=p+r*k;if(q.z>-.1)break;u=(q.xy/-q.z/lens)*.5+.5;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)break;float d=-q.z-far(u);if(d>0.&&d<.35+.12*k){float a=was,b=k;for(int j=0;j<5;j++){float m=(a+b)*.5;vec3 e=p+r*m;vec2 w=(e.xy/-e.z/lens)*.5+.5;if(-e.z-far(w)>0.){b=m;u=w;}else a=m;}hit=true;break;}was=k;t=t*1.14+.06;if(t>90.)break;}
if(hit){vec2 e=smoothstep(vec2(0.),vec2(.1),u)*smoothstep(vec2(0.),vec2(.1),1.-u);col=mix(col,min(texture2D(map,u).rgb,4.),min(1.,F*1.25)*e.x*e.y);}}
gl_FragColor=vec4(col,1.);}`);
  const down = pass({ map: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }, 'varying vec2 v;uniform sampler2D map;uniform vec2 px;uniform float first;vec3 g(float x,float y){vec3 c=texture2D(map,v+vec2(x,y)*px).rgb;return first>.5?min(c,vec3(14.))/(1.+dot(min(c,vec3(14.)),vec3(.12))):c;}void main(){vec3 c=g(0.,0.)*.125+(g(-1.,-1.)+g(1.,-1.)+g(-1.,1.)+g(1.,1.))*.125+(g(-2.,0.)+g(2.,0.)+g(0.,-2.)+g(0.,2.))*.0625+(g(-2.,-2.)+g(2.,-2.)+g(-2.,2.)+g(2.,2.))*.03125;gl_FragColor=vec4(c,1.);}');
  const up = pass({ map: { value: null }, px: { value: new THREE.Vector2() } }, 'varying vec2 v;uniform sampler2D map;uniform vec2 px;vec3 g(float x,float y){return texture2D(map,v+vec2(x,y)*px).rgb;}void main(){gl_FragColor=vec4((g(0.,0.)*4.+(g(-1.,0.)+g(1.,0.)+g(0.,-1.)+g(0.,1.))*2.+g(-1.,-1.)+g(1.,-1.)+g(-1.,1.)+g(1.,1.))/16.,1.);}'); up.transparent = true; up.blending = THREE.CustomBlending; up.blendSrc = THREE.OneFactor; up.blendDst = THREE.OneFactor;
  // a little sharper, the glow on top, then film
  const FILM = { map: { value: null }, glow: { value: null }, small: { value: null }, size: shared.size, toneMappingExposure: { value: 1 } }, FILM_SHADER = end => `varying vec2 v;uniform sampler2D map,glow,small;uniform vec2 size;void main(){vec2 p=1./size;float m=0.;for(int j=0;j<4;j++)for(int i=0;i<4;i++)m+=log(dot(texture2D(small,(vec2(i,j)+.5)/4.).rgb,vec3(.25,.65,.1))+.004);float eye=clamp(pow(.2/exp(m/16.),.5),.85,3.2);vec3 c=texture2D(map,v).rgb,a=(texture2D(map,v+vec2(p.x,0.)).rgb+texture2D(map,v-vec2(p.x,0.)).rgb+texture2D(map,v+vec2(0.,p.y)).rgb+texture2D(map,v-vec2(0.,p.y)).rgb)*.25;c=max(c+(c-a)*.22,min(c,a)*.7);c=mix(c,texture2D(glow,v).rgb/${STEPS}.,.09)*eye;vec2 q=v-.5;c*=1.-.28*dot(q,q);float l=dot(c,vec3(.25,.65,.1));c=max(mix(vec3(l),c,1.1),0.);c*=.9*pow(max(l,.02)/.18,.12);gl_FragColor=vec4(c,1.);\n${end}\ngl_FragColor.rgb+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;}`;
  const finish = pass(FILM, FILM_SHADER('#include <tonemapping_fragment>\n#include <colorspace_fragment>'), true), develop = pass(FILM, '#include <tonemapping_pars_fragment>\n' + FILM_SHADER('gl_FragColor=sRGBTransferOETF(vec4(ACESFilmicToneMapping(gl_FragColor.rgb),1.));')); // develop: the same into a picture to keep, where the engine leaves colours alone
  const blend = pass({ map: { value: null }, before: { value: null }, part: { value: 1 } }, 'varying vec2 v;uniform sampler2D map,before;uniform float part;void main(){vec4 c=texture2D(map,v);c.rgb=clamp(c.rgb,0.,40.);gl_FragColor=part>=1.?c:mix(texture2D(before,v),c,part);}');

  // the two wider shadow maps. They are lights like the sun, and a material takes each spot's light from one of the three
  const wider = [[4, 4096, .12], [15, 2048, .4]].map(([k, px, normalBias]) => { const l = new THREE.DirectionalLight(0xffffff, 1); l.castShadow = true; l.visible = false; l.shadow.mapSize.set(px, px); l.shadow.bias = -.0005; l.shadow.normalBias = normalBias; l.k = k; scene.add(l, l.target); return l; });
  let T = null, W = 0, H = 0, S = 4; const make = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, ...o });
  const drop = () => { if (T) { T.full.depthTexture.dispose(); for (const t of [T.full, T.a, T.b, T.done, ...T.glow]) t.dispose(); } T = null; W = H = 0; };
  const fit = (w, h, samples = 4) => {
    if (w === W && h === H && samples === S) return; drop(); W = w; H = h; S = samples; const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2), depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType); depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter;
    T = { full: make(w, h, { samples, depthBuffer: true, depthTexture }), a: make(hw, hh, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), b: make(hw, hh, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), done: make(w, h), glow: Array.from({ length: STEPS }, (_, i) => make(Math.max(1, w >> i + 1), Math.max(1, h >> i + 1))) }; shared.size.value.set(w, h); shared.half2.value.set(hw, hh);
  };
  const run = (m, to) => { sheet.material = m; gl.setRenderTarget(to); gl.render(paper, eye); };
  // everything after the place itself is drawn. map: the picture, open: without the dark corners, because the light already knows them
  const steps = (cam, map, open) => {
    shared.depth.value = T.full.depthTexture; shared.range.value.set(cam.near, cam.far); const t = Math.tan(cam.fov * Math.PI / 360); shared.lens.value.set(t * cam.aspect, t);
    if (!open) { run(corners, T.a); soften.uniforms.map.value = T.a.texture; run(soften, T.b); } shade.uniforms.open.value = +open; shade.uniforms.map.value = map; shade.uniforms.corner.value = T.b.texture; run(shade, T.done);
    let from = T.done; T.glow.forEach((g, i) => { down.uniforms.map.value = from.texture; down.uniforms.px.value.set(1 / from.width, 1 / from.height); down.uniforms.first.value = i ? 0 : 1; run(down, g); from = g; });
    for (let i = STEPS - 1; i > 0; i--) { up.uniforms.map.value = T.glow[i].texture; up.uniforms.px.value.set(1 / T.glow[i].width, 1 / T.glow[i].height); run(up, T.glow[i - 1]); }
    FILM.map.value = T.done.texture; FILM.glow.value = T.glow[0].texture; FILM.small.value = T.glow[STEPS - 1].texture;
  };
  const show = ({ x, bottom, w, h }) => { const tone = gl.toneMapping; gl.setRenderTarget(null); gl.setScissorTest(true); gl.setViewport(x, bottom, w, h); gl.setScissor(x, bottom, w, h); gl.toneMapping = THREE.ACESFilmicToneMapping; sheet.material = finish; gl.render(paper, eye); gl.toneMapping = tone; };
  return {
    wider,
    // place(light, R): puts a shadow map of half width R in front of the viewer, see render/viewer.js
    shadows(on) { for (const l of wider) { if (l.visible !== on) { l.visible = on; if (!on) { l.shadow.map?.dispose(); l.shadow.map = null; } } } if (!on) drop(); },
    light() { for (const l of wider) { l.color.copy(sky.sun.color); l.intensity = sky.sun.intensity; l.shadow.radius = 1.4; } },
    get bytes() { return W * H * (8 * 4 + 4 * 4 + 8 + 8 + 4 + 4 + 4) ; },
    draw(cam, { x, bottom, w, h }) {
      const r = gl.getPixelRatio(); fit(Math.max(2, Math.round(w * r)), Math.max(2, Math.round(h * r))); const reset = gl.info.autoReset, clear = gl.autoClear;
      gl.setScissorTest(false); gl.setRenderTarget(T.full); gl.render(scene, cam); gl.info.autoReset = false; gl.shadowMap.needsUpdate = false;
      gl.autoClear = false; steps(cam, T.full.texture, false); show({ x, bottom, w, h }); gl.autoClear = clear; gl.info.autoReset = reset;
    },
    // A photo: the same view drawn many times, each time from a slightly different point of a pixel, with the sun at another spot of its disc and one other spot of the sky as the only light of the sky, all with shadows. The average has
    // soft shadows that widen with distance, and every corner gets exactly the light of the sky it can see. Light that bounces off the ground is still an estimate, and walls do not light each other.
    // width: of the photo in pixels. rect: where the preview goes. onStep(i, count) answers false to stop. Answers { w, h, pixels } from the bottom row up, or null
    async photo(cam, rect, { width, count, onStep }) {
      const w = Math.min(width, gl.capabilities.maxTextureSize), h = Math.round(w * rect.h / rect.w), sun = sky.sun, lights = [sun, ...wider], kept = lights.map(l => l.position.clone()), hemi = sky.hemi.color.clone(), clear = gl.autoClear, reset = gl.info.autoReset, ratio = cam.aspect;
      const one = new THREE.DirectionalLight(0xffffff, 1), o = one.shadow.camera, R = Math.min(140, wider[1].shadow.camera.right); one.castShadow = true; one.shadow.mapSize.set(4096, 4096); one.shadow.bias = -.0006; one.shadow.normalBias = .12; one.shadow.radius = 2; o.left = o.bottom = -R; o.right = o.top = R; o.near = 1; o.far = 800 + R * 2; one.target.position.copy(wider[0].target.position);
      const aim = (l, dir, far) => { l.position.copy(l.target.position).addScaledVector(dir, far); l.updateMatrixWorld(); l.target.updateMatrixWorld(); }, sums = [0, 1].map(() => make(w, h, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })), right = new THREE.Vector3(), upward = new THREE.Vector3(), dir = new THREE.Vector3(), real = sky.sunDir.clone().normalize(); let out = null, keep = null, stopped = false;
      right.crossVectors(real, Math.abs(real.y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize(); upward.crossVectors(right, real);
      try {
        scene.add(one, one.target); sky.hemi.color.set(0); fit(w, h, 0); cam.aspect = w / h; aim(one, real, 400); gl.setRenderTarget(T.full); gl.setScissorTest(false); await gl.compileAsync(scene, cam);
        for (let i = 0; i < count; i++) {
          // spots that fill a square evenly, however many there are
          const a = (.5 + i * .7548776662) % 1, b = (.5 + i * .5698402910) % 1, c = (.5 + i * .6180339887) % 1, e = (.5 + i * .8191725134) % 1, f = (.5 + i * .6710436067) % 1, r = Math.sqrt(c) * .0065, t = (i * .4142135624 % 1) * Math.PI * 2;
          dir.copy(real).addScaledVector(right, Math.cos(t) * r).addScaledVector(upward, Math.sin(t) * r).normalize(); lights.forEach((l, k) => aim(l, dir, kept[k].distanceTo(l.target.position)));
          const s = sky.spot(e, f); one.color.copy(s.light); one.intensity = 1; if (s.to.y < .06) { s.to.y = .06; s.to.normalize(); } aim(one, s.to, 400 + R);
          cam.setViewOffset(w, h, a - .5, b - .5, w, h); cam.updateMatrixWorld(); gl.autoClear = true; gl.info.autoReset = false; gl.setScissorTest(false); gl.shadowMap.needsUpdate = true; gl.setRenderTarget(T.full); gl.render(scene, cam); gl.shadowMap.needsUpdate = false;
          gl.autoClear = false; blend.uniforms.map.value = T.full.texture; blend.uniforms.before.value = sums[1].texture; blend.uniforms.part.value = 1 / (i + 1); run(blend, sums[0]); sums.reverse();
          if (i % 4 === 3 || i === count - 1 || !i) { steps(cam, sums[1].texture, true); show(rect); } gl.info.reset();
          if (onStep(i + 1, count) === false) { stopped = true; break; } await new Promise(requestAnimationFrame);
        }
        if (!stopped) { steps(cam, sums[1].texture, true); keep = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }); FILM.toneMappingExposure.value = gl.toneMappingExposure; run(develop, keep); const pixels = new Uint8ClampedArray(w * h * 4); await gl.readRenderTargetPixelsAsync(keep, 0, 0, w, h, pixels); out = { w, h, pixels }; }
      } finally {
        cam.clearViewOffset(); cam.aspect = ratio; cam.updateProjectionMatrix(); sky.hemi.color.copy(hemi); scene.remove(one, one.target); one.shadow.map?.dispose(); one.dispose(); for (const s of sums) s.dispose(); keep?.dispose(); lights.forEach((l, k) => { l.position.copy(kept[k]); l.updateMatrixWorld(); }); drop(); gl.autoClear = clear; gl.info.autoReset = reset; gl.setRenderTarget(null); gl.setScissorTest(true);
      }
      return out;
    },
  };
}
