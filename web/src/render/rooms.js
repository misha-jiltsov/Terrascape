// What is behind a pane of glass: a room with depth that moves as you walk past, curtains, nets, blinds, a plant on the sill, the goods in a shop window, and by night the same room with its light on.
// Nothing of it is built: the shader follows the line of sight into an imagined box behind each pane. All of it is invented, and different for each window through one number (the 4th of 'prov').
// Also the dirt that rain leaves on walls: under sills, below ledges and at the foot.
// The kind of a pane travels where walls have their skin: 0 home, 1 shop, 2 door, 3 office
export const PANE = { home: 0, shop: 1, door: 2, office: 3 };
export const ROOM_VERTEX_HEAD = 'varying vec4 vPane;varying vec3 vAlong;varying float vSeed;';
// vPane: where on the pane (0 to 1) and how large the pane is in metres. A pane that is no piece of its own (old fronts, skylights) has size 0 and gets no room
export const ROOM_VERTEX = `
#ifdef USE_INSTANCING
vPane=vec4(position.xy,length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));vAlong=instanceMatrix[0].xyz;vSeed=prov.w;
#else
vPane=vec4(0.);vAlong=vec3(1.,0.,0.);vSeed=0.;
#endif
`;
// pane: where on the pane and its size, along: the way along the wall, seed: the number of the window, kind: see PANE
export const ROOM_GLSL = `
// answers the colour behind the glass as if evenly lit, and in w how near to the window it is: 1 cloth right behind the pane, 0 the far end of the room
vec4 roomIn(vec4 pane,vec3 along,float s,float kind){vec2 sz=pane.zw,q=pane.xy*sz;vec3 to=normalize(vW-cam),T=normalize(along),N=normalize(cross(dFdx(vW),dFdy(vW)));if(dot(N,to)>0.)N=-N;
vec3 d=vec3(dot(to,T),to.y,max(.1,-dot(to,N)));float a=hs(vec2(s,3.)),b=hs(vec2(s,7.)),c=hs(vec2(s,11.)),e=hs(vec2(s,17.));bool shop=kind>.5&&kind<1.5,door=kind>1.5&&kind<2.5,office=kind>2.5;
vec4 back=vec4(vec3(.5,.47,.42)*(.55+.35*ns(q*9.+s)),.35);if(!door){
float far=shop?4.5:office?5.5:2.8+2.*b,lo=shop?0.:-.8,hi=max(sz.y+.3,lo+2.5),x0=-.4-1.2*a,x1=sz.x+.4+1.2*c;
vec3 k=vec3((d.x>0.?x1-q.x:x0-q.x)/(d.x<0.?min(d.x,-1e-3):max(d.x,1e-3)),(d.y>0.?hi-q.y:lo-q.y)/(d.y<0.?min(d.y,-1e-3):max(d.y,1e-3)),far/d.z);float t=min(k.x,min(k.y,k.z));vec3 p=vec3(q,0.)+d*t;
vec3 paint=mix(vec3(.72,.68,.6),a<.3?vec3(.5,.58,.6):a<.5?vec3(.62,.5,.4):a<.65?vec3(.52,.58,.46):vec3(.76,.74,.7),.7),col;
if(t==k.y)col=d.y>0.?vec3(.8):mix(vec3(.3,.19,.11),vec3(.36,.33,.3),step(.5,c))*(.85+.3*step(.5,fract(p.x*3.)));
else{col=paint*(t==k.z?.9:.75);float u=t==k.z?p.x-x0:p.z+9.;
if(shop){vec2 g=vec2(u/.24,p.y/.42),i=floor(g),f=fract(g);float n=hs(i+s);col=f.y<.1?vec3(.25):n>.2&&f.x>.08&&f.x<.92&&f.y<.35+.6*n?mix(vec3(.75,.7,.6),vec3(hs(i+s+1.),hs(i+s+2.),hs(i+s+3.)),.3)*.8:vec3(.3,.28,.25);if(p.y>2.1)col=paint;}
else if(office)col=p.y<lo+1.1?vec3(.32,.33,.35)*(.8+.4*step(.5,hs(floor(vec2(u/.9,s))))):paint;
else{float w=.9+.5*b;vec2 g=vec2(mod(u+a*2.,2.1)-.5,p.y-lo-1.2);if(g.x>0.&&g.x<w&&g.y>0.&&g.y<.75)col=g.x<.05||g.x>w-.05||g.y<.05||g.y>.7?vec3(.16,.12,.09):mix(vec3(.55,.5,.4),vec3(hs(vec2(s,21.)),hs(vec2(s,23.)),hs(vec2(s,25.))),.5)*(.6+.6*ns(g*6.+s));else if(p.y<lo+.95&&hs(vec2(floor((u+a)/1.4),s))>.35)col=mix(vec3(.26,.17,.1),vec3(.4,.38,.36),c)*(.8+.3*ns(vec2(u*5.,p.y*3.)));}}
col*=mix(1.,.45,p.z/far);float near=.55*exp(-p.z*.75);
// the plant, lamp or goods on and behind the sill
if(shop){vec2 g=q+d.xy*(.55/d.z);float i=floor(g.x/.34),h=.1+(c<.5?.22:.5)*hs(vec2(i,s+5.)),m=abs(g.x/.34-i-.5)*.34,r=hs(vec2(i,s+6.));if(g.y<.22)col=vec3(.62,.6,.56),near=.8;else if(r>.3&&g.y<.22+h&&m<(r>.78?.11-.07*smoothstep(.3*h,h,g.y-.22):.07+.06*fract(r*7.)))col=mix(vec3(.6,.57,.5),vec3(hs(vec2(i,s+7.)),hs(vec2(i,s+8.)),hs(vec2(i,s+9.))),.4)*(.65+2.*(.13-m))*(.8+.35*step(.45,fract((g.y-.22)/h*1.6))),near=.75;}
else if(!office&&e>.72){vec2 g=q+d.xy*(.1/d.z)-vec2(sz.x*(.25+.5*a),0.);float h=.13+.08*c;if(g.y<h&&abs(g.x)<h*.42)col=mix(vec3(.5,.22,.12),vec3(.75,.73,.68),step(.5,b)),near=.8;else{vec2 l=(g-vec2(0.,h+.13))/vec2(.17,.16);if(length(l)<.62+.5*ns(g*38.+s))col=vec3(.1,.2,.05)*(.6+1.1*ns(g*60.)),near=.7;}}
// cloth: curtains left and right (some drawn), nets over the lower half, roller blinds, and slats in offices
if(!shop){vec2 g=q+d.xy*(.07/d.z),u=g/sz;if(office){if(b>.45){float down=1.-(a<.4?1.:.75*a);if(u.y>down&&u.y<1.)col=vec3(.66,.66,.64)*(.55+.45*smoothstep(.1,.6,fract(g.y/.05))),near=.85;}}
else{float wide=b<.16?.55:b<.75?.1+.16*c:0.,edge=min(u.x,1.-u.x)+.02*ns(vec2(g.y*3.,s));vec3 cloth=mix(vec3(.78,.75,.69),c<.25?vec3(.34,.4,.5):c<.4?vec3(.5,.2,.16):c<.55?vec3(.35,.42,.3):vec3(.74,.66,.54),a);
if(e<.3&&(a<.5||u.y<.55)&&u.y<1.)col=mix(col,vec3(.82)*(.8+.2*sin(g.x*70.+2.*ns(g*5.))),.62),near=max(near,.8);
if(e>=.3&&e<.45&&u.y>.35+.5*c)col=mix(vec3(.8,.78,.72),cloth,.4)*(1.-.25*smoothstep(.03,.0,abs(g.y-(.35+.5*c)*sz.y-.02))),near=.9;
if(edge<wide)col=cloth*(.76+.17*sin(g.x*44.+5.*ns(vec2(g.x*5.,s)))+.1*sin(g.x*97.+s)),near=.95;}}
back=vec4(col,near);}return back;}`;
export const ROOM_HEAD = ROOM_VERTEX_HEAD + ROOM_GLSL + 'vec4 roomAt(){return roomIn(vPane,vAlong,floor(vSeed+.5),vSkin);}';
// The light that falls in by day: much right behind the glass, little at the back
export const ROOM_DAY = '(.02+.3*room.w)*(1.-night)*(.35+.65*clamp(sunLight.g*.4,0.,1.))';
// Fades to the plain look of glass where a pane is too far to see into
export const ROOM_FADE = 'smoothstep(95.,55.,distance(vW,cam))*step(.01,vPane.z)';
export const LIT_FRAGMENT = `{float seen=${ROOM_FADE};if(seen>0.){vec4 room=roomAt();diffuseColor.rgb*=mix(vec3(1.),(.25+1.15*room.rgb)*(1.1-.35*room.w)*(hyper>.5?.5:1.),seen);}}`;

// Dirt on walls, as panes that only darken what is behind them. The colour's first number is how much, vSkin which: 0 under a sill, 1 at the foot (counted from below), 2 under a ledge or coping
export const STAIN = { sill: 0, foot: 1, top: 2 };
export const STAIN_OUT = `float far=distance(vW,cam);vec2 q=vPane.xy*vPane.zw;float y=vPane.w-q.y,down=1.-vPane.y,x=q.x+vSeed*3.7,k=0.;
if(vSkin<.5){float side=min(q.x,vPane.z-q.x),ends=exp(-abs(side-.1)*abs(side-.1)/.004);k=.42*exp(-y/.045)+(.1+.9*ends)*smoothstep(.3,.75,ns(vec2(x*17.,y*.7)))*.3*(1.-down)*(1.-down);k*=smoothstep(0.,.05,side);}
else if(vSkin<1.5){float h=q.y;k=(.34*exp(-h/.16)+.2*exp(-h/.5))*(.55+.9*ns(vec2(x*1.7,h*2.)))+.2*smoothstep(.62,.8,ns(vec2(x*9.,h*9.)))*exp(-h/.25);k*=smoothstep(1.,.75,vPane.y);}
else k=.38*exp(-y/.07)+smoothstep(.45,.85,ns(vec2(x*5.,y*.35)))*.26*(1.-down)*(1.-down)+.1*exp(-y/.3);
k*=vColor.r*smoothstep(75.,40.,far);if(prv>.5||seg>.5)k=0.;vec3 left=1.-k*vec3(.93,.98,1.06);gl_FragColor=vec4(hyper>.5?left*left:left,1.);`;
