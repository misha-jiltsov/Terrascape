// Sky, stars and the blue edge of the planet. The colour comes from how much air lies along each line of sight, thinning out with height
// as in reality (half as dense every 6 km). One simplification: the whole Earth is in daylight at once.
import * as THREE from '../../three.module.js';

export const AIR = 'const vec3 BETA=vec3(5.8e-6,13.5e-6,33.1e-6);const float THICK=8500.;vec3 glow(vec3 through){return 1.-exp(-2.2*(1.-through));}';
export function createAir() {
  const uniforms = { corner: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, up: { value: new THREE.Vector3() }, night: { value: 0 } };
  const material = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms,
    vertexShader: 'uniform mat4 corner;varying vec3 ray;void main(){vec4 a=corner*vec4(position.xy,1.,1.);ray=a.xyz/a.w;gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader: `varying vec3 ray;uniform vec3 eye;uniform float night;${AIR}
      float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      void main(){ // lengths in km from the centre of the Earth
        vec3 d=normalize(ray);float r=length(eye),b=dot(eye,d),top=6378.+90.,q=b*b-r*r+top*top;vec3 c=vec3(0.);float bright=0.;
        if(q>0.){float s=sqrt(q),t0=max(0.,-b-s),t1=-b+s;if(t1>0.){float near=-b;if(near<t0||near>t1)near=t0; // sample densest where the line comes closest to the ground
          float sum=0.;for(int i=0;i<8;i++){float u=(float(i)+.5)/8.;float w=u*u*(t1-near);sum+=exp(-max(0.,length(eye+d*(near+w))-6378.)/8.5)*2.*u*(t1-near)/8.;if(near>t0){w=u*u*(near-t0);sum+=exp(-max(0.,length(eye+d*(near-w))-6378.)/8.5)*2.*u*(near-t0)/8.;}}
          c=glow(exp(-BETA*sum*1000.))*(1.-.82*night);bright=max(c.r,max(c.g,c.b));}}
        vec3 p=d*210.,cell=floor(p);float k=h3(cell);if(k>.9965){float m=length(fract(p)-.5);c+=vec3(.85,.9,1.)*smoothstep(.32,.0,m)*(k-.9965)*260.*max(0.,1.-bright*2.5);}
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }` });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = -10;
  const view = new THREE.Matrix4();
  return { mesh, uniforms, update(cam) { view.copy(cam.matrixWorld).setPosition(0, 0, 0); uniforms.corner.value.copy(view).multiply(cam.projectionMatrixInverse); uniforms.eye.value.copy(cam.position).multiplyScalar(.001); } };
}
