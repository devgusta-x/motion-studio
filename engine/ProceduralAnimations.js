// Procedural demo library (inspired by Mixamo-style motion — original code).
// Each def: pose(t, out) writes DELTA euler (rad) / pos-delta (m) / scale per
// LOGICAL bone. Poses are layered: primary cycle + anticipation/follow-through
// segments + secondary motion (child bones lag proximal bones in phase).
// Sampling turns deltas into absolute local transforms on the rest pose
// (BoneMasking.js), so clips work on the default rig and mapped imports.
const S=Math.sin, C=Math.cos, TAU=Math.PI*2, D=Math.PI/180;
const put=(o,b,rx=0,ry=0,rz=0,dx=0,dy=0,dz=0,sx=1,sy=1,sz=1)=>{o[b]={e:[rx,ry,rz],p:[dx,dy,dz],s:[sx,sy,sz]}};
const clamp01=v=>Math.max(0,Math.min(1,v));
const ss=v=>{v=clamp01(v);return v*v*(3-2*v)};
const seg=(t,a,b)=>ss((t-a)/(b-a));                       // smooth ramp a->b
const pulse=(t,a,b,c,d)=>seg(t,a,b)*(1-seg(t,c,d));       // up a-b, down c-d
const lerp=(a,b,f)=>a+(b-a)*f;
const osc=(t,per,ph=0)=>S(TAU*t/per+ph);
const backout=x=>{x=clamp01(x);const c=1.70158;return 1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2)}; // overshoot ease
// shaped swing: sharp forward, soft back (leg swing / arm pump)
const shaped=p=>S(p)+0.35*S(2*p);
// knee flexion that peaks mid-swing (not at extremes)
const kneeBend=p=>Math.pow(Math.max(0,S(p-0.6)),1.4);
export const PROCEDURAL=[
{id:'idle',name:'Idle',category:'Idle',duration:4,fps:30,icon:'person-standing',pose:(t,o)=>{ // breathing + weight shift + micro head moves + lagged arms
  const br=osc(t,4), brLag=osc(t,4,-0.7), shift=osc(t,4,Math.PI/2);
  put(o,'Hips',1.5*D*br,2*D*shift,2.5*D*shift,0.012*shift,0.006*br,0);
  put(o,'Spine1',2*D*br,0,1*D*shift,0,0,0,1,0.99+0.012*(br+1)/2,1);
  put(o,'Spine2',2.5*D*br,-2*D*shift,1.5*D*shift,0,0.004*br,0,1,0.985+0.02*(br+1)/2,1.01);
  put(o,'Neck',-1.5*D*br,3*D*osc(t,8),1*D*osc(t,8,1.2)); put(o,'Head',2*D*osc(t,8,0.6)+1*D*br,5*D*osc(t,8,0.4),2*D*osc(t,8,1.6));
  put(o,'LeftShoulder',0,0,4*D+2*D*brLag); put(o,'RightShoulder',0,0,-4*D-2*D*brLag);
  put(o,'LeftArm',2*D*brLag,0,5*D); put(o,'RightArm',2*D*brLag,0,-5*D);
  put(o,'LeftForeArm',-5*D+2*D*osc(t,4,-1.2)); put(o,'RightForeArm',-5*D+2*D*osc(t,4,-1.2));
  put(o,'LeftUpLeg',0,0,2*D); put(o,'RightUpLeg',0,0,-2*D); put(o,'LeftLeg',2*D); put(o,'RightLeg',2*D);}},
{id:'walk',name:'Walk',category:'Locomoção',duration:1,fps:30,icon:'footprints',pose:(t,o)=>{ // full gait: pelvis sway/roll/yaw, counter-rotation, shaped knee, ankle+toe, elbow lag
  const p=TAU*t, s=S(p), c=C(p), s2=shaped(p), s2b=shaped(p+Math.PI);
  put(o,'Hips',4*D,4*D*s,3*D*c,0.02*s,0.028*Math.abs(c)-0.012,0);
  put(o,'Spine',2*D,0,1*D*c); put(o,'Spine1',2*D,-2*D*s,1*D*c); put(o,'Spine2',5*D,-5*D*s,2*D*c);
  put(o,'Neck',-3*D,2*D*s,0); put(o,'Head',1*D*c,-1*D*s,-2*D*c); // head stabilised against pelvis
  put(o,'LeftUpLeg',-40*D*s2,0,2.5*D); put(o,'LeftLeg',48*D*kneeBend(p)); put(o,'LeftFoot',-14*D*S(p-0.5)+10*D*Math.max(0,S(p+2.2))); put(o,'LeftToeBase',16*D*Math.max(0,S(p+2.0)));
  put(o,'RightUpLeg',40*D*s2b,0,-2.5*D); put(o,'RightLeg',48*D*kneeBend(p+Math.PI)); put(o,'RightFoot',14*D*S(p+Math.PI-0.5)+10*D*Math.max(0,S(p+Math.PI+2.2))); put(o,'RightToeBase',16*D*Math.max(0,S(p+Math.PI+2.0)));
  put(o,'LeftArm',28*D*s2,0,6*D); put(o,'RightArm',-28*D*s2,0,-6*D);
  put(o,'LeftForeArm',-16*D-10*D*Math.max(0,S(p-0.8))); put(o,'RightForeArm',-16*D-10*D*Math.max(0,S(p+Math.PI-0.8)));
  put(o,'LeftHand',-8*D*S(p-1.3)); put(o,'RightHand',8*D*S(p+Math.PI-1.3)); // wrist follow-through lag
  put(o,'LeftShoulder',-2*D*s,0,3*D*c); put(o,'RightShoulder',2*D*s,0,3*D*c);}},
{id:'run',name:'Run',category:'Locomoção',duration:0.8,fps:30,icon:'zap',pose:(t,o)=>{ // flight phase bounce (sharper), forward lean oscillation, high knees, pumped elbows
  const p=TAU*t/0.8, s=S(p), c=C(p), fl=Math.pow(Math.abs(c),1.5);
  put(o,'Hips',12*D+4*D*c,5*D*s,3.5*D*c,0.015*Math.abs(s),0.055*fl-0.03,0);
  put(o,'Spine',4*D*c); put(o,'Spine2',12*D+3*D*c,-7*D*s,2*D*c); put(o,'Neck',-9*D+2*D*c,3*D*s); put(o,'Head',-4*D+3*D*S(p-0.9),2*D*s,-2*D*S(p-0.6));
  put(o,'LeftUpLeg',-62*D*shaped(p),0,3*D); put(o,'LeftLeg',82*D*kneeBend(p)); put(o,'LeftFoot',-22*D*S(p-0.7)); put(o,'LeftToeBase',20*D*Math.max(0,S(p+1.8)));
  put(o,'RightUpLeg',62*D*shaped(p+Math.PI),0,-3*D); put(o,'RightLeg',82*D*kneeBend(p+Math.PI)); put(o,'RightFoot',22*D*S(p+Math.PI-0.7)); put(o,'RightToeBase',20*D*Math.max(0,S(p+Math.PI+1.8)));
  put(o,'LeftArm',48*D*shaped(p),0,9*D); put(o,'RightArm',-48*D*shaped(p),0,-9*D);
  put(o,'LeftForeArm',-62*D-14*D*Math.max(0,S(p-0.7))); put(o,'RightForeArm',-62*D-14*D*Math.max(0,S(p+Math.PI-0.7)));
  put(o,'LeftHand',-16*D*S(p-1.2)); put(o,'RightHand',16*D*S(p+Math.PI-1.2));}},
{id:'jump',name:'Jump',category:'Locomoção',duration:1.4,fps:30,loop:false,icon:'arrow-up-from-line',pose:(t,o)=>{ // anticipation crouch -> explosion -> tuck -> land absorb -> recover (segmented)
  const u=t/1.4, crouch=pulse(u,0,0.22,0.30,0.42), air=pulse(u,0.30,0.40,0.62,0.72), land=pulse(u,0.68,0.78,0.88,1.0);
  const dy=-0.30*crouch+0.80*air-0.26*land;
  put(o,'Hips',14*D*crouch-8*D*air+12*D*land,0,0,0,dy,-0.06*crouch);
  put(o,'Spine',12*D*crouch-6*D*air+12*D*land); put(o,'Spine2',10*D*crouch-12*D*air+10*D*land); put(o,'Head',-10*D*crouch+10*D*air-8*D*land); put(o,'Neck',-4*D*crouch+4*D*air);
  for(const sd of ['Left','Right']){ const sg=sd==='Left'?1:-1;
    put(o,sd+'UpLeg',(-48*D*crouch-30*D*air-44*D*land),0,sg*5*D); put(o,sd+'Leg',(62*D*crouch+68*D*air+60*D*land)); put(o,sd+'Foot',(-22*D*air+18*D*crouch+14*D*land)); put(o,sd+'ToeBase',18*D*air);
    put(o,sd+'Arm',(-160*D*air+55*D*crouch-35*D*land),0,sg*(20*D*air+6*D)); put(o,sd+'ForeArm',(-18*D*crouch-12*D*land)); put(o,sd+'Hand',(-25*D*air)); }}},
{id:'walk-backward',name:'Walk Backward',category:'Locomoção',duration:1,fps:30,icon:'undo-2',pose:(t,o)=>{ // reversed gait: toe-first strike, head glances back over shoulder
  const p=-TAU*t, s=S(p), c=C(p);
  put(o,'Hips',3*D,-4*D*s,2.5*D*c,0.018*s,0.026*Math.abs(c)-0.012,0);
  put(o,'Spine2',4*D+2*D*c,5*D*s); put(o,'Spine1',2*D,2*D*s); put(o,'Neck',0,-8*D*ss(osc(t,2)+1)+4*D); put(o,'Head',0,-14*D*ss(osc(t,2)+1)+6*D);
  put(o,'LeftUpLeg',-38*D*shaped(p),0,2.5*D); put(o,'LeftLeg',44*D*kneeBend(p)); put(o,'LeftFoot',14*D*S(p-0.5)-8*D*Math.max(0,S(p+2)) ); put(o,'LeftToeBase',-10*D*Math.max(0,S(p+1.6))); // toe reaches back first
  put(o,'RightUpLeg',38*D*shaped(p+Math.PI),0,-2.5*D); put(o,'RightLeg',44*D*kneeBend(p+Math.PI)); put(o,'RightFoot',-14*D*S(p+Math.PI-0.5)-8*D*Math.max(0,S(p+Math.PI+2))); put(o,'RightToeBase',-10*D*Math.max(0,S(p+Math.PI+1.6)));
  put(o,'LeftArm',-26*D*shaped(p),0,6*D); put(o,'RightArm',26*D*shaped(p),0,-6*D);
  put(o,'LeftForeArm',-18*D-8*D*Math.max(0,S(p+Math.PI-0.8))); put(o,'RightForeArm',-18*D-8*D*Math.max(0,S(p-0.8)));}},
{id:'breathing',name:'Breathing',category:'Corpo',duration:4.5,fps:30,icon:'wind',pose:(t,o)=>{ // inhale-expand, hold, exhale-collapse; clavicles lag chest; arms hang-sway
  const u=(t%4.5)/4.5, inh=seg(u,0,0.32)*(1-seg(u,0.42,0.62)), exh=1-seg(u,0.62,0.95), vol=ss(inh)+0.25*ss(seg(u,0.32,0.42))*(1-seg(u,0.62,0.95));
  const v=Math.max(0,Math.min(1,vol)), lag=S(TAU*u-0.8);
  put(o,'Spine',3*D*v-1*D*(1-v)); put(o,'Spine1',3*D*v,0,0,0,0,0,0.98+0.04*v,0.97+0.045*v,0.99+0.025*v);
  put(o,'Spine2',4*D*v-1.5*D*(1-v),0,0,0,0.006*v,0,1,0.97+0.055*v,1.005+0.03*v);
  put(o,'Neck',-3*D*v); put(o,'Head',3*D*v-2*D*(1-v)+1.5*D*lag,0,0,0,0.005*v,0);
  put(o,'LeftShoulder',-1*D*v,0,3*D+4*D*lag); put(o,'RightShoulder',-1*D*v,0,-3*D-4*D*lag);
  put(o,'LeftArm',2*D*lag,0,4*D+2*D*v); put(o,'RightArm',2*D*lag,0,-4*D-2*D*v);
  put(o,'LeftForeArm',-6*D+3*D*osc(t,4.5,-1.4)); put(o,'RightForeArm',-6*D+3*D*osc(t,4.5,-1.4));}},
{id:'looking-around',name:'Looking Around',category:'Corpo',duration:5,fps:30,icon:'eye',pose:(t,o)=>{ // stepwise gaze targets with holds (smoothstep transitions), neck/head/spine chain lag
  const u=t/5; const yawT=[0,45,45,-30,-55,0,35,0];
  const idx=Math.min(yawT.length-2,Math.floor(u*(yawT.length-1))), f=u*(yawT.length-1)-idx;
  const yaw=lerp(yawT[idx],yawT[idx+1],ss(clamp01((f-0.25)/0.5)))*D;
  const pitch=8*D*S(TAU*t/2.5+1);
  put(o,'Neck',pitch*0.3,yaw*0.35,2*D*S(TAU*t/5)); put(o,'Head',pitch,yaw,3*D*S(TAU*t/5+0.7));
  put(o,'Spine2',2*D,yaw*0.22,0); put(o,'Spine1',2*D,yaw*0.10,1*D*S(TAU*t/5+1.4));
  put(o,'LeftShoulder',0,yaw*0.06,2*D); put(o,'RightShoulder',0,yaw*0.06,-2*D);}},
{id:'head-nod',name:'Head Nod',category:'Corpo',duration:2.5,fps:30,icon:'arrow-down-up',pose:(t,o)=>{ // anticipation up, double nod, settle
  const n1=pulse(t,0.15,0.3,0.45,0.62), n2=pulse(t,0.75,0.9,1.05,1.3);
  put(o,'Head',(-8*D*seg(t,0,0.18)*(1-seg(t,0.18,0.3))+24*D*n1+20*D*n2),0,1.5*D*osc(t,2.5));
  put(o,'Neck',(-3*D*seg(t,0,0.2)+9*D*n1+7*D*n2)); put(o,'Spine2',(-1*D+5*D*n1+4*D*n2)); put(o,'Spine1',3*D*(n1+n2)*0.6);
  put(o,'LeftShoulder',0,0,2*D*(n1+n2)); put(o,'RightShoulder',0,0,-2*D*(n1+n2));}},
{id:'stretching',name:'Stretching',category:'Corpo',duration:4,fps:30,icon:'move-vertical',pose:(t,o)=>{ // overhead reach, side bends alternating, rise on toes, spine wave lag
  const u=t/4, e=seg(u,0.05,0.3)*(1-seg(u,0.85,1)), side=S(TAU*u*2);
  put(o,'Hips',-4*D*e,0,3*D*side*e,0,0.02*e+0.004*osc(t,2),0);
  put(o,'Spine',-5*D*e,0,4*D*side*e); put(o,'Spine1',-6*D*e,0,5*D*side*e); put(o,'Spine2',-9*D*e,0,6*D*side*e+2*D*osc(t,2,-0.8));
  put(o,'Head',-10*D*e,3*D*side*e,4*D*side*e,0,0.012*e,0); put(o,'Neck',-4*D*e,0,2*D*side*e);
  put(o,'LeftArm',-168*D*e,0,(16*D*e+5*D)+6*D*side*e); put(o,'RightArm',-168*D*e,0,(-16*D*e-5*D)+6*D*side*e);
  put(o,'LeftForeArm',(-12*D*e-10*D*side*e)); put(o,'RightForeArm',(-12*D*e+10*D*side*e));
  put(o,'LeftHand',-18*D*e); put(o,'RightHand',-18*D*e);
  put(o,'LeftFoot',22*D*e); put(o,'RightFoot',22*D*e); put(o,'LeftToeBase',14*D*e); put(o,'RightToeBase',14*D*e); // tiptoes
  put(o,'LeftUpLeg',-3*D*e,0,3*D); put(o,'RightUpLeg',-3*D*e,0,-3*D);}},
{id:'arm-swing',name:'Arm Swing',category:'Braços',duration:1.6,fps:30,icon:'move-horizontal',pose:(t,o)=>{ // big alternating swings, shoulder girdle, elbow+wrist lag chain
  const p=TAU*t/1.6, s=shaped(p);
  put(o,'LeftArm',42*D*s,0,11*D); put(o,'RightArm',-42*D*s,0,-11*D);
  put(o,'LeftForeArm',-14*D-13*D*Math.max(0,S(p-0.9))); put(o,'RightForeArm',-14*D-13*D*Math.max(0,S(p+Math.PI-0.9)));
  put(o,'LeftHand',-14*D*S(p-1.5)); put(o,'RightHand',14*D*S(p+Math.PI-1.5));
  put(o,'Spine2',0,-6*D*s,1.5*D*C(p)); put(o,'Spine1',1*D,-2*D*s); put(o,'Head',0,3*D*s);
  put(o,'LeftShoulder',0,0,3*D*C(p)); put(o,'RightShoulder',0,0,3*D*C(p));}},
{id:'punch',name:'Punch',category:'Combate',duration:1.6,fps:30,loop:false,icon:'target',pose:(t,o)=>{ // wind-up coil -> cross snap (overshoot) -> recoil -> guard bounce
  const coil=pulse(t,0.1,0.3,0.55,0.8), jab=pulse(t,0.85,1.0,1.15,1.45);
  const cross=pulse(t,0.32,0.44,0.58,0.85);
  put(o,'Hips',4*D*cross,-6*D*cross+8*D*coil,0,0.02*cross,-0.02*cross,0.05*cross);
  put(o,'Spine1',0,(-10*D*cross+6*D*coil-12*D*jab)); put(o,'Spine2',5*D*cross,(-16*D*cross+10*D*coil-14*D*jab));
  put(o,'Neck',0,8*D*cross); put(o,'Head',2*D*cross,12*D*cross-8*D*jab);
  // right cross: chamber -> snap extension -> recoil
  put(o,'RightArm',(-90*D*cross-30*D*coil),0,-6*D); put(o,'RightForeArm',(-92*D*(1-cross)-20*D*coil)-4*D); put(o,'RightHand',-18*D*cross);
  // left jab after cross
  put(o,'LeftArm',(-88*D*jab-24*D*coil),0,8*D); put(o,'LeftForeArm',(-90*D*(1-jab)-24*D*cross)-4*D); put(o,'LeftHand',-18*D*jab);
  put(o,'LeftUpLeg',8*D*cross); put(o,'RightUpLeg',-10*D*cross); put(o,'LeftLeg',10*D*cross); put(o,'RightLeg',8*D*cross);}},
{id:'guard-stance',name:'Guard Stance',category:'Combate',duration:2.5,fps:30,icon:'shield',pose:(t,o)=>{ // bouncing footwork, feints, slips (head ducks side to side), guard pumps
  const b=osc(t,0.9), f1=Math.max(0,osc(t,1.3,0.6)), f2=Math.max(0,osc(t,1.7,2.2));
  put(o,'Hips',7*D,4*D*b,2*D*osc(t,1.8),0.02*osc(t,1.8),-0.13+0.014*Math.abs(b),0);
  put(o,'Spine2',9*D,-8*D*b,3*D*osc(t,1.8)); put(o,'Spine1',3*D,0,2*D*osc(t,1.8,1));
  put(o,'Neck',-5*D,5*D*b); put(o,'Head',-3*D+6*D*f2,7*D*b-6*D*f1,7*D*f2-5*D*f1,0,-0.015*f2,0); // slips
  put(o,'LeftArm',(-40*D-10*D*f1),0,11*D); put(o,'LeftForeArm',(-74*D-8*D*f2));
  put(o,'RightArm',(-40*D-10*D*f2),0,-11*D); put(o,'RightForeArm',(-74*D-8*D*f1));
  put(o,'LeftShoulder',0,0,5*D*b); put(o,'RightShoulder',0,0,-5*D*b);
  put(o,'LeftUpLeg',-17*D+5*D*osc(t,1.8),0,9*D); put(o,'LeftLeg',23*D); put(o,'LeftFoot',-6*D);
  put(o,'RightUpLeg',12*D-5*D*osc(t,1.8),0,-9*D); put(o,'RightLeg',19*D); put(o,'RightFoot',-6*D);}},
{id:'wave',name:'Wave',category:'Interações',duration:2.6,fps:30,icon:'hand',pose:(t,o)=>{ // overshoot raise, forearm wave with lag, head tilt, free arm akimbo-ish
  const e=backout(clamp01(t/0.55))*(t<2.1?1:1-seg(t,2.1,2.5));
  put(o,'RightArm',-155*D*e,0,-16*D*e-4*D); put(o,'RightForeArm',(-14-26*S(TAU*t/0.65-0.7)*e)*D); put(o,'RightHand',-20*D*S(TAU*t/0.65-1.4)*e);
  put(o,'RightShoulder',0,0,-8*D*e); put(o,'Head',1*D*e,9*D*e,7*D*e); put(o,'Neck',0,4*D*e,3*D*e);
  put(o,'Spine2',-2*D*e,-4*D*e,2*D*e);
  put(o,'LeftArm',5*D,0,9*D); put(o,'LeftForeArm',-38*D); put(o,'LeftHand',-8*D);}},
{id:'leg-movement',name:'Leg Movement',category:'Pernas',duration:1.6,fps:30,icon:'footprints',pose:(t,o)=>{ // alternating march with toe point, balance arms, hip sway
  const p=TAU*t/1.6, s=S(p);
  put(o,'LeftUpLeg',-38*D*Math.max(0,s)-4*D,0,3*D); put(o,'LeftLeg',52*D*Math.max(0,s)); put(o,'LeftFoot',-20*D*Math.max(0,s)+8*D*Math.max(0,-s)); put(o,'LeftToeBase',16*D*Math.max(0,s));
  put(o,'RightUpLeg',-38*D*Math.max(0,-s)-4*D,0,-3*D); put(o,'RightLeg',52*D*Math.max(0,-s)); put(o,'RightFoot',-20*D*Math.max(0,-s)+8*D*Math.max(0,-s)); put(o,'RightToeBase',16*D*Math.max(0,-s));
  put(o,'Hips',2*D,3*D*s,3*D*s,0.022*s,0.016*Math.abs(C(p)),0);
  put(o,'LeftArm',18*D*s,0,10*D); put(o,'RightArm',-18*D*s,0,-10*D); put(o,'LeftForeArm',-14*D); put(o,'RightForeArm',-14*D);
  put(o,'Spine2',3*D,-3*D*s);}},
{id:'kick',name:'Kick',category:'Combate',duration:1.5,fps:30,loop:false,icon:'rocket',pose:(t,o)=>{ // chamber (wind-up) -> snap extension + hip pop -> recoil to chamber -> recover
  const chamber=pulse(t,0.08,0.28,0.95,1.3), snap=pulse(t,0.28,0.42,0.58,0.95);
  put(o,'Hips',-5*D*snap+6*D*chamber,16*D*snap-8*D*chamber,0,0,-0.035*snap,0.07*snap+0.02*chamber);
  put(o,'Spine',-9*D*snap-6*D*chamber); put(o,'Spine2',-12*D*snap+14*D*snap,14*D*snap-6*D*chamber);
  put(o,'Head',7*D*snap,-12*D*snap+6*D*chamber); put(o,'Neck',4*D*snap);
  put(o,'RightUpLeg',(-88*D*snap-42*D*chamber),0,-4*D); put(o,'RightLeg',(8*D*snap+78*D*chamber)); put(o,'RightFoot',-28*D*snap+10*D*chamber); put(o,'RightToeBase',-14*D*snap);
  put(o,'LeftLeg',10*D*snap+14*D*chamber); put(o,'LeftFoot',-8*D*snap); // support leg bends, then absorbs
  put(o,'LeftArm',(34*D*snap-20*D*chamber),0,22*D*snap); put(o,'RightArm',(-26*D*snap-30*D*chamber),0,-28*D*snap);
  put(o,'LeftForeArm',-34*D*snap); put(o,'RightForeArm',(-12*D*snap-40*D*chamber));}},
{id:'crouch',name:'Crouch',category:'Pernas',duration:2.6,fps:30,icon:'arrow-down-to-line',pose:(t,o)=>{ // staggered fold: hips back/down, knees out, spine folds segment by segment, hold bob, rise
  const u=t/2.6, down=seg(u,0.05,0.38)*(1-seg(u,0.75,0.98)), bob=down*osc(t,1.3)*0.012;
  put(o,'Hips',16*D*down,0,0,0,-0.36*down+bob,-0.10*down);
  put(o,'Spine',8*D*seg(u,0.15,0.45)*(1-seg(u,0.75,0.98))); put(o,'Spine1',14*D*down); put(o,'Spine2',16*D*down);
  put(o,'Head',-12*D*down+3*D*osc(t,1.3,-0.8)); put(o,'Neck',-5*D*down);
  put(o,'LeftUpLeg',-62*D*down,0,9*D); put(o,'LeftLeg',88*D*down); put(o,'LeftFoot',-26*D*down); put(o,'LeftToeBase',10*D*down);
  put(o,'RightUpLeg',-62*D*down,0,-9*D); put(o,'RightLeg',88*D*down); put(o,'RightFoot',-26*D*down); put(o,'RightToeBase',10*D*down);
  put(o,'LeftArm',-34*D*down,0,9*D); put(o,'RightArm',-34*D*down,0,-9*D); put(o,'LeftForeArm',-22*D*down); put(o,'RightForeArm',-22*D*down);}},
{id:'pointing',name:'Pointing',category:'Interações',duration:2.4,fps:30,icon:'mouse-pointer-click',pose:(t,o)=>{ // sequential aim: torso turns, head leads, arm extends with overshoot, hold pulse, retract
  const e=backout(clamp01(t/0.55))*(t<1.9?1:1-seg(t,1.9,2.3)), headE=seg(t,0,0.3)*(1-seg(t,1.9,2.3));
  put(o,'Spine2',3*D*e,-11*D*e,0); put(o,'Spine1',1*D*e,-5*D*e);
  put(o,'Neck',0,9*D*headE); put(o,'Head',1*D*e,16*D*headE,0);
  put(o,'LeftArm',-88*D*e,0,7*D); put(o,'LeftForeArm',-3*D*e); put(o,'LeftHand',-10*D*e-4*D*osc(t,0.8)*e);
  put(o,'LeftShoulder',-8*D*e,0,4*D);
  put(o,'RightArm',(6*D*e+2*D),0,-6*D); put(o,'RightForeArm',-14*D); put(o,'RightHand',-6*D*e);
  put(o,'Hips',2*D*e,-4*D*e,0,0.01*e,0,0.015*e);}},
{id:'greeting',name:'Greeting',category:'Interações',duration:2.8,fps:30,loop:false,icon:'hand-metal',pose:(t,o)=>{ // bow with arm sweep, rise, then handshake/wave pulses
  const bow=pulse(t,0.25,0.7,1.15,1.6), talk=pulse(t,1.6,1.9,2.3,2.7);
  put(o,'Spine',10*D*bow); put(o,'Spine1',14*D*bow); put(o,'Spine2',20*D*bow+3*D*talk); put(o,'Head',16*D*bow+2*D*osc(t,0.9,-0.6)*talk);
  put(o,'LeftArm',(-38*D*bow-55*D*talk),0,14*D*bow); put(o,'LeftForeArm',(-25*D*bow-8*D+ -14*D*S(TAU*t/0.55)*talk)); put(o,'LeftHand',-12*D*talk*S(TAU*t/0.55-0.8));
  put(o,'RightArm',(-14*D*bow),0,-8*D); put(o,'RightForeArm',-10*D);}},
{id:'hands-on-hips',name:'Hands on Hips',category:'Interações',duration:3,fps:30,icon:'person-standing',pose:(t,o)=>{ // akimbo stance, impatient glances with holds, hip pops, toe tap
  const pat=osc(t,3), tap=Math.max(0,osc(t,0.75));
  put(o,'LeftArm',-12*D,0,36*D); put(o,'LeftForeArm',-112*D); put(o,'LeftHand',-26*D);
  put(o,'RightArm',-12*D,0,-36*D); put(o,'RightForeArm',-112*D); put(o,'RightHand',-26*D);
  put(o,'LeftShoulder',0,0,9*D); put(o,'RightShoulder',0,0,-9*D);
  put(o,'Hips',2*D,4*D*pat,3*D*pat,0.018*pat,-0.01,0);
  put(o,'Spine2',3*D,-3*D*pat,2*D*pat); put(o,'Head',1*D,-14*D*ss(osc(t,3)+0.2),2*D*pat);
  put(o,'LeftFoot',0,0,0); put(o,'RightFoot',-14*D*tap); put(o,'RightToeBase',16*D*tap); put(o,'RightLeg',4*D*tap);}},
{id:'dance',name:'Dance',category:'Movimentos especiais',duration:4,fps:30,icon:'music',pose:(t,o)=>{ // hip-hop groove: bounce, hip circles/sway, arm pumps + crosses, side steps, head bob (2-beat)
  const beat=TAU*t/1.0, bounce=Math.abs(S(beat)), sway=S(beat*0.5);
  put(o,'Hips',5*D,8*D*sway,5*D*S(beat*0.5+1.2),0.035*sway,-0.05+0.03*bounce,0.01*S(beat));
  put(o,'Spine1',4*D*bounce,4*D*sway,3*D*S(beat+0.6)); put(o,'Spine2',6*D*bounce,-6*D*sway,4*D*S(beat+1.0));
  put(o,'Head',5*D*S(beat-0.7),10*D*sway,5*D*S(beat+0.4));
  const pumpL=Math.max(0,S(beat)), pumpR=Math.max(0,S(beat+Math.PI));
  put(o,'LeftArm',(-35*D-50*D*pumpL),-15*D*pumpL,18*D+10*D*pumpR); put(o,'LeftForeArm',(-55*D-25*D*pumpL));
  put(o,'RightArm',(-35*D-50*D*pumpR),15*D*pumpR,-18*D-10*D*pumpL); put(o,'RightForeArm',(-55*D-25*D*pumpR));
  put(o,'LeftHand',-14*D*S(beat-1)); put(o,'RightHand',14*D*S(beat+Math.PI-1));
  put(o,'LeftUpLeg',(-14*D-10*D*pumpL),0,6*D); put(o,'LeftLeg',(22*D+10*D*bounce)); put(o,'LeftFoot',-8*D*bounce);
  put(o,'RightUpLeg',(-14*D-10*D*pumpR),0,-6*D); put(o,'RightLeg',(22*D+10*D*bounce)); put(o,'RightFoot',-8*D*bounce);}},
{id:'throw',name:'Throw',category:'Combate',duration:1.8,fps:30,loop:false,icon:'send-horizontal',pose:(t,o)=>{ // coil back (arm cocked) -> explosive uncoil -> follow-through fold -> recover
  const coil=seg(t,0.05,0.42)*(1-seg(t,0.5,0.62)), rel=pulse(t,0.45,0.58,0.75,1.15), follow=pulse(t,0.62,0.8,1.1,1.55);
  put(o,'Hips',5*D*rel+10*D*follow,-14*D*coil+10*D*rel,0,0.02*rel,-0.02*follow,0.04*rel);
  put(o,'Spine1',(-6*D*coil+8*D*rel+12*D*follow)); put(o,'Spine2',(-14*D*coil+16*D*rel+14*D*follow));
  put(o,'Neck',0,(-10*D*coil+12*D*rel)); put(o,'Head',0,(-14*D*coil+16*D*rel));
  // right arm: cocked back high -> whip forward-down -> follow across body
  put(o,'RightArm',(55*D*coil-105*D*rel-40*D*follow),0,(-55*D*coil-20*D*follow));
  put(o,'RightForeArm',(-95*D*coil-8*D*rel-25*D*follow)); put(o,'RightHand',-15*D*rel);
  put(o,'LeftArm',(-35*D*coil+20*D*rel),0,18*D*coil); put(o,'LeftForeArm',(-40*D*coil-10*D*rel));
  put(o,'RightUpLeg',(-24*D*coil+16*D*rel),0,-4*D); put(o,'LeftUpLeg',(22*D*coil-14*D*rel),0,4*D);
  put(o,'RightLeg',18*D*coil+10*D*follow); put(o,'LeftLeg',14*D*coil+10*D*follow);}},
{id:'clap',name:'Clap',category:'Interações',duration:2,fps:30,icon:'hand',pose:(t,o)=>{ // rhythmic claps: forearms rotate together, bounce, head nod on beat
  const cl=Math.pow(Math.abs(S(TAU*t/0.5)),1.3), beat=Math.abs(S(TAU*t/0.5));
  put(o,'LeftArm',-52*D,0,6*D); put(o,'RightArm',-52*D,0,-6*D);
  put(o,'LeftForeArm',(-28*D-30*D*cl)); put(o,'RightForeArm',(-28*D-30*D*cl));
  put(o,'LeftHand',-16*D*S(TAU*t/0.5-0.9)); put(o,'RightHand',-16*D*S(TAU*t/0.5-0.9));
  put(o,'Hips',2*D,0,0,0,-0.015+0.012*beat,0); put(o,'Spine2',4*D+2*D*beat); put(o,'Head',6*D*beat,2*D*osc(t,2));}},
{id:'celebrate',name:'Celebrate',category:'Movimentos especiais',duration:2.4,fps:30,icon:'party-popper',pose:(t,o)=>{ // arms shoot up (overshoot), little hops, fist pumps alternating, joyful lean back
  const e=backout(clamp01(t/0.45))*(1-seg(t,2.0,2.35)), hop=Math.pow(Math.abs(S(TAU*t/0.8)),1.5);
  put(o,'Hips',-6*D*e,0,2*D*osc(t,0.8)*e,0,0.09*hop*e-0.01,0);
  put(o,'Spine2',-8*D*e-3*D*hop*e); put(o,'Spine1',-4*D*e); put(o,'Head',-10*D*e+4*D*hop*e,3*D*osc(t,1.6)*e);
  put(o,'LeftArm',(-165*D*e-18*D*hop*e*Math.max(0,S(TAU*t/0.8))),0,(22*D*e)); put(o,'LeftForeArm',(-16*D*e-14*D*hop*e*Math.max(0,S(TAU*t/0.8))));
  put(o,'RightArm',(-165*D*e-18*D*hop*e*Math.max(0,-S(TAU*t/0.8))),0,(-22*D*e)); put(o,'RightForeArm',(-16*D*e-14*D*hop*e*Math.max(0,-S(TAU*t/0.8))));
  put(o,'LeftUpLeg',(-6*D*e),0,5*D); put(o,'RightUpLeg',(-6*D*e),0,-5*D); put(o,'LeftLeg',(10*D*hop*e)); put(o,'RightLeg',(10*D*hop*e));}},
{id:'sit-stand',name:'Sit to Stand',category:'Corpo',duration:2.6,fps:30,loop:false,icon:'armchair',pose:(t,o)=>{ // seated idle -> lean forward -> stand (hips rise, legs extend staggered) -> settle sway
  const stand=seg(t,0.7,1.5)*(1-seg(t,2.3,2.6)), sit=1-stand, lean=pulse(t,0.4,0.7,1.5,1.9);
  put(o,'Hips',22*D*sit-6*D*lean,0,0,0,-0.46*sit+0.02*lean,-0.16*sit+0.05*lean);
  put(o,'Spine',10*D*sit+16*D*lean); put(o,'Spine1',12*D*sit+14*D*lean); put(o,'Spine2',10*D*sit+10*D*lean);
  put(o,'Head',6*D*sit-4*D*lean-2*D*stand*osc(t,2.6,-1)); put(o,'Neck',3*D*sit);
  put(o,'LeftUpLeg',-88*D*sit,0,5*D); put(o,'RightUpLeg',-88*D*sit,0,-5*D);
  put(o,'LeftLeg',86*D*sit+8*D*lean); put(o,'RightLeg',86*D*sit+8*D*lean);
  put(o,'LeftFoot',2*D*sit-10*D*lean); put(o,'RightFoot',2*D*sit-10*D*lean);
  put(o,'LeftArm',(-38*D*sit-30*D*lean),0,8*D); put(o,'RightArm',(-38*D*sit-30*D*lean),0,-8*D);
  put(o,'LeftForeArm',(-18*D*sit-8*D*lean)); put(o,'RightForeArm',(-18*D*sit-8*D*lean));}},
];
export const CATEGORIES=['Todas','Locomoção','Combate','Idle','Corpo','Braços','Pernas','Interações','Movimentos especiais','Personalizadas'];
export function sampleProcedural(def,t){const o={};def.pose(((t%def.duration)+def.duration)%def.duration,o);return o;}
