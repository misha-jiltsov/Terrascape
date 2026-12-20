// The material of trunks and limbs: photographed bark in true size, with its colour from the kind of tree. Pale bark (planes, birches) is smooth instead: it flakes off in patches or carries dark dashes.
// For shapes of makeTrunk, drawn as instances that are a trunk's radius wide and its height high.
import * as THREE from '../../three.module.js';
import { INVENTED } from '../data/provenance.js';
import { tag } from '../render/materials.js';
import { L, SURF_HEAD, SURF_RELIEF } from '../render/surfaces.js';

export const barkMaterial = () => tag(new THREE.MeshStandardMaterial({ roughness: 1 }), '.45,.35,.2', [INVENTED, INVENTED], { key: 'bark',
  vertexHead: 'varying vec2 vB;', vertex: '{float r=length(instanceMatrix[0].xyz),h=length(instanceMatrix[1].xyz);vB=vec2(uv.x>1.5?uv.x-2.:uv.x*max(1.,floor(r*5.7+.5)),uv.y*h);}', // a whole number of pictures around the trunk, so that no seam shows
  fragmentHead: 'varying vec2 vB;' + SURF_HEAD,
  fragment: `{float pale=step(.2,diffuseColor.r),birch=step(.5,diffuseColor.r);if(pale>.5){float s=ns(vec2(vB.x*7.+vW.x*.5,vB.y*5.));diffuseColor.rgb*=mix(mix(vec3(.62,.64,.5),vec3(1.12,1.1,.98),smoothstep(.38,.6,s)),vec3(1.-.75*smoothstep(.66,.74,ns(vec2(vB.x*5.,vB.y*26.)))),birch);}
if(texOn>.5){vec3 b=surfO(${L.bark}.,vec2(vB.x*1.1,vB.y),vec2(0.));diffuseColor.rgb*=mix(b,vec3(1.+.25*(b.g-1.)),pale);tK=mix(1.,.3,pale);vec3 n=worldOf(vNormal);tT=normalize(cross(vec3(0.,1.,0.),n)+vec3(1e-4,0.,0.));tB=normalize(cross(n,tT));}}`,
  replace: { '#include <normal_fragment_maps>': '#include <normal_fragment_maps>\n' + SURF_RELIEF } });
