// Sky, sun and air. The colours follow from how sunlight scatters in air, dust and ozone (the method of Hillaire 2020, simplified), so the sky, the light on the ground and
// the blue haze over distant land always belong together. The sun stands where it really stands at the place, date and time. Clouds and the moon are made up.
import * as THREE from '../../three.module.js';
import { clamp } from '../core/util.js';
import { U, NOISE, SKY_GLSL } from '../render/materials.js';

// SUN: brightness of sunlight above the air. GAIN and WHITE were chosen by eye: a screen shows far less contrast than the eye sees, and a camera takes some of the blue out of shadows.
const DEG = Math.PI / 180, SUN = 4.5, GAIN = 1.8, WHITE = .88;
export const zoneOf = lon => Math.round(lon / 15); // hours ahead of Greenwich, without the borders of real time zones or summer time
// Height and direction of the sun (formulas of the U.S. weather service NOAA, short form). day: 1 to 365, hour: clock time in the zone above. Answers radians; azimuth runs clockwise from north.
export function sunAt(lat, lon, day, hour) {
  const g = 2 * Math.PI / 365 * (day - 1 + (hour - zoneOf(lon) - 12) / 24), late = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g) - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g));
  const dec = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g) - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g) - .002697 * Math.cos(3 * g) + .00148 * Math.sin(3 * g), minutes = hour * 60 + late + 4 * lon - 60 * zoneOf(lon), a = (minutes / 4 - 180) * DEG, p = lat * DEG;
  const up = Math.asin(clamp(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(a), -1, 1)), az = Math.PI + Math.atan2(Math.sin(a), Math.cos(a) * Math.sin(p) - Math.tan(dec) * Math.cos(p)); return { up, az };
}

// ---------- the air, in kilometres. dust: 1 is a clear day
const AIR = { ray: [5.802e-3, 13.558e-3, 33.1e-3], mie: 3.996e-3, mieLoss: 4.4e-3, ozone: [.65e-3, 1.881e-3, .085e-3], ground: 6360, top: 6460 };
const GLSL = `
const float GR=6360.,TR=6460.;const vec3 RAY=vec3(5.802e-3,13.558e-3,33.1e-3),OZ=vec3(.65e-3,1.881e-3,.085e-3);uniform float dust;
vec2 hit(float r,float m,float R){float q=r*r*(m*m-1.)+R*R;return q<0.?vec2(-1.):vec2(-r*m-sqrt(q),-r*m+sqrt(q));}
void air(float h,out vec3 ray,out float mie,out vec3 loss){h=max(h,0.);ray=RAY*exp(-h/8.);mie=3.996e-3*dust*exp(-h/1.2);loss=ray+vec3(4.4e-3*dust*exp(-h/1.2))+OZ*max(0.,1.-abs(h-25.)/15.);}
vec3 through(float r,float m){if(hit(r,m,GR).x>0.)return vec3(0.);float t=hit(r,m,TR).y;vec3 s=vec3(0.),a,l;float b;for(int i=0;i<16;i++){float q=(float(i)+.5)/16.;q*=q;float w=2.*sqrt(q)/16.*t;float d=q*t,R=sqrt(r*r+d*d+2.*r*m*d);air(R-GR,a,b,l);s+=l*w;}return exp(-s);}
`;
const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: GLSL + 'varying vec2 v;\n' + fragmentShader });

// place: { lat, lon, sea }
export function addSky(stage, place) {
  let plainMaterials = [], windowLight = { opacity: 0 }; // plainMaterials: the original scan, darkened at night. windowLight: the lit windows.
  const shine = () => { const day01 = clamp(now.up / .25); for (const q of plainMaterials) q.color.setScalar(.16 + .84 * day01); windowLight.opacity = U.lamps.value; };
  const { gl } = stage, target = (w, h, type) => new THREE.WebGLRenderTarget(w, h, { type, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
  const many = target(32, 32, THREE.HalfFloatType), view = target(256, 128, THREE.HalfFloatType), probe = target(16, 8, THREE.FloatType), dust = { value: 1 }, sunUp = { value: 0 }, eye = { value: Math.max(.05, (place.sea || 0) / 1000 + .05) }, manyTex = { value: many.texture };
  probe.texture.minFilter = probe.texture.magFilter = THREE.NearestFilter;
  // Light that was scattered more than once, as if it came evenly from all sides
  const manyPass = pass(`void main(){float m=v.x*2.-1.,r=GR+.01+v.y*(TR-GR-.02);vec3 L=vec3(0.),F=vec3(0.);for(int i=0;i<64;i++){float a=6.28318*(float(i/8)+.5)/8.,c=1.-2.*(mod(float(i),8.)+.5)/8.,s=sqrt(1.-c*c);vec3 d=vec3(s*cos(a),c,s*sin(a)),sun=vec3(sqrt(max(0.,1.-m*m)),m,0.);float g=hit(r,c,GR).x,t=g>0.?g:hit(r,c,TR).y;vec3 T=vec3(1.),a1,l;float b;for(int k=0;k<20;k++){float dt=t/20.,q=(float(k)+.5)*dt,R=sqrt(r*r+q*q+2.*r*c*q),mu=(r*m+q*dot(d,sun))/R;air(R-GR,a1,b,l);vec3 S=a1+b,Ts=exp(-l*dt),I=S*through(R,mu)/12.566;L+=T*(I-I*Ts)/l;F+=T*(S-S*Ts)/l;T*=Ts;}if(g>0.){float mu=m;L+=T*through(GR+.01,mu)*max(0.,mu)*.3/3.1416;}}L/=64.;F/=64.;gl_FragColor=vec4(L/(1.-min(F,vec3(.95))),1.);}`, { dust });
  const viewPass = pass(`uniform float up,eye;uniform sampler2D many;void main(){float az=v.x*3.14159,q=v.y*2.-1.,el=sign(q)*q*q*1.5708;vec3 d=vec3(cos(az)*cos(el),sin(el),sin(az)*cos(el)),s=vec3(cos(up),sin(up),0.);float r=GR+eye,m=d.y,c=dot(d,s),g=hit(r,m,GR).x,t=g>0.?g:hit(r,m,TR).y;
    float pr=.0596831*(1.+c*c),k=.8,pm=.1193662*(1.-k*k)*(1.+c*c)/((2.+k*k)*pow(1.+k*k-2.*k*c,1.5));vec3 T=vec3(1.),L=vec3(0.),a,l;float b,last=0.;
    for(int i=0;i<40;i++){float f=(float(i)+1.)/40.,e=f*f*t,dt=e-last,x=last+dt*.5;last=e;float R=sqrt(r*r+x*x+2.*r*m*x),mu=(r*s.y+x*c)/R;air(R-GR,a,b,l);vec3 I=(a*pr+b*pm)*through(R,mu)+(a+b)*texture2D(many,vec2(mu*.5+.5,clamp((R-GR)/(TR-GR),0.,1.))).rgb,Ts=exp(-l*dt);L+=T*(I-I*Ts)/l;T*=Ts;}gl_FragColor=vec4(L*${(SUN * GAIN).toFixed(2)},1.);}`, { dust, up: sunUp, eye, many: manyTex });
  // The average brightness of the sky, read back for the light that falls from it
  const probePass = pass(`${SKY_GLSL}void main(){float y=v.y,a=v.x*6.28318,s=sqrt(1.-y*y);gl_FragColor=vec4(skyAt(vec3(cos(a)*s,y,sin(a)*s)),1.);}`, { dust, skyMap: U.skyMap, sunAt: U.sunAt });
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), paper = new THREE.Scene(), sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), manyPass), numbers = new Float32Array(16 * 8 * 4); sheet.frustumCulled = false; paper.add(sheet); U.skyMap.value = view.texture;
  const run = (material, to) => { sheet.material = material; gl.setRenderTarget(to); gl.render(paper, flat); };

  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { skyMap: U.skyMap, sunAt: U.sunAt, sunLight: U.sunLight, t: U.time, nt: U.night, spots: U.spots }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}',
    fragmentShader: `varying vec3 d;uniform vec3 sunLight;uniform float t,nt;${SKY_GLSL}${NOISE}void main(){vec3 v=normalize(d);vec3 c=skyAt(vec3(v.x,max(v.y,.004),v.z));float s=dot(v,sunAt);c+=sunLight*(smoothstep(.99996,.99999,s)*12.+pow(max(s,0.),1800.)*.35)*smoothstep(-.01,.01,v.y);
      if(v.y>.02){vec2 p=v.xz/(v.y+.12)*1.4+t*.004;float f=ns(p)*.5+ns(p*2.1+3.)*.27+ns(p*4.3+7.)*.15+ns(p*9.)*.08,k=smoothstep(.56,.9,f)*smoothstep(.02,.22,v.y)*.6;vec3 w=sunLight*(.19+.2*pow(max(s,0.),8.))+skyAt(vec3(v.x,.35,v.z))*.75;c=mix(c,w,k);}
      c+=nt*(vec3(.004,.007,.016)*(1.+1.5*(1.-v.y))+step(.9985,hs(floor(v.xz/(v.y+.3)*260.)))*.7*smoothstep(.1,.4,v.y));gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }));
  dome.frustumCulled = false; dome.renderOrder = 1e6; /* last, behind everything */ stage.scene.add(dome);
  const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0x8a7f6c, 1); sun.castShadow = true; gl.shadowMap.autoUpdate = false; sun.shadow.mapSize.set(3072, 3072); sun.shadow.bias = -.0004; sun.shadow.normalBias = .06; stage.scene.add(sun, sun.target, hemi);
  const pmrem = new THREE.PMREMGenerator(gl), envScene = new THREE.Scene(); let envTarget, sunDir = new THREE.Vector3(0, 1, 0), day = 106, hour = 16, haze = -1, now = { up: 0, az: 0 }; const kept = { day: 106, hour: 16, haze: 0 }; envScene.add(dome.clone()); const listeners = new Set();

  // How much sunlight reaches the ground, per colour
  const through = up => { const r = AIR.ground + eye.value, m = Math.sin(up), q = r * r * (m * m - 1) + AIR.top ** 2, T = -r * m + Math.sqrt(q), s = [0, 0, 0]; if (m < 0 && r * r * (m * m - 1) + AIR.ground ** 2 > 0) return [0, 0, 0]; for (let i = 0; i < 40; i++) { const u = (i + .5) / 40, t = u * u * T, h = Math.max(0, Math.sqrt(r * r + t * t + 2 * r * m * t) - AIR.ground), w = 2 * u / 40 * T, a = Math.exp(-h / 8), b = Math.exp(-h / 1.2) * dust.value * AIR.mieLoss, o = Math.max(0, 1 - Math.abs(h - 25) / 15); for (let k = 0; k < 3; k++) s[k] += (AIR.ray[k] * a + b + AIR.ozone[k] * o) * w; } return s.map(v => Math.exp(-v)); };
  const set = () => {
    now = sunAt(place.lat, place.lon, day, hour); const { up, az } = now, v = new THREE.Vector3(Math.sin(az) * Math.cos(up), Math.sin(up), -Math.cos(az) * Math.cos(up)), night = clamp((-up + .0) / .14), moon = night > .6, keep = { target: gl.getRenderTarget(), scissor: gl.getScissorTest() };
    U.night.value = night; U.sunAt.value.copy(v); sunUp.value = up; gl.setScissorTest(false); if (haze !== dust.value) { haze = dust.value; run(manyPass, many); } run(viewPass, view); run(probePass, probe); gl.readRenderTargetPixels(probe, 0, 0, 16, 8, numbers); gl.setRenderTarget(keep.target);
    const sky = [0, 0, 0]; let w = 0; for (let j = 0; j < 8; j++) for (let i = 0; i < 16; i++) { const y = (j + .5) / 8, o = (j * 16 + i) * 4; w += y; for (let k = 0; k < 3; k++) sky[k] += numbers[o + k] * y; } // weighted by how steeply the light falls on flat ground
    const T = through(Math.max(up, -.012)), edge = clamp((up + .012) / .03), light = new THREE.Color(T[0] * SUN, T[1] * SUN, T[2] * SUN).multiplyScalar(edge), most = Math.max(light.r, light.g, light.b, 1e-4); U.sunLight.value.copy(light);
    if (moon) { sun.color.set('#8fa8e0'); sun.intensity = .55; sunDir = new THREE.Vector3(-.5, .75, .5).normalize(); } else { sun.color.setRGB(light.r / most, light.g / most, light.b / most); sun.intensity = most; sunDir = v; }
    const grey = (sky[0] + sky[1] + sky[2]) / 3, ambient = sky.map((s, k) => (s + (grey * 1.08 - s) * WHITE) / w * Math.PI * 2 + night * [.05, .07, .14][k]), bright = Math.max(...ambient, 1e-4), flatSun = Math.max(0, Math.sin(up)); hemi.color.setRGB(...ambient.map(a => a / bright)); hemi.intensity = bright; hemi.groundColor.setRGB(...[.21, .19, .15].map((a, k) => a * (ambient[k] + light.toArray()[k] * flatSun) / bright));
    stage.scene.environmentIntensity = .22; stage.scene.fog.color.setRGB(numbers[0], numbers[1], numbers[2]); U.lamps.value = clamp(night * 1.1 + clamp(1 - up / .12) * .5); shine(); gl.toneMappingExposure = 1.02 + .25 * night;
    const n = pmrem.fromScene(envScene, 0, .1, 10); stage.scene.environment = n.texture; envTarget?.dispose(); envTarget = n; gl.setScissorTest(keep.scissor); for (const f of listeners) f();
  };
  return {
    dome, sun, hemi, get sunDir() { return sunDir; }, get sun01() { return now; }, onChange: f => listeners.add(f),
    // One spot of the sky as a light: y its height (0 to 1), a its direction around. Over many evenly spread spots this adds up to the light of the whole sky above
    spot(y, a) { const o = (Math.min(7, y * 8 | 0) * 16 + (a * 16 | 0) % 16) * 4, L = [numbers[o], numbers[o + 1], numbers[o + 2]], grey = (L[0] + L[1] + L[2]) / 3 * 1.08, s = Math.sqrt(1 - y * y), n = U.night.value; return { to: new THREE.Vector3(Math.cos(a * Math.PI * 2) * s, y, Math.sin(a * Math.PI * 2) * s), light: new THREE.Color(...L.map((v, k) => (v + (grey - v) * WHITE) * 4 * Math.PI + n * [.1, .14, .28][k])) }; },
    // v: any of day, hour and haze. Working out the sky takes a moment, so it is done once for all of them, and not at all when nothing changed.
    put(v) { let changed = !envTarget; for (const k of ['day', 'hour', 'haze']) if (v[k] !== undefined && v[k] !== kept[k]) { kept[k] = v[k]; changed = true; } if (!changed) return; ({ day, hour } = kept); U.haze.value = .6 * Math.exp(kept.haze * .083); dust.value = Math.min(9, U.haze.value); set(); }, // haze: 0 is clear mountain air, 100 thick fog
    // The things that shine or darken with the sky, once they are there
    lights(plain, windows) { plainMaterials = plain; windowLight = windows; shine(); },
  };
}
