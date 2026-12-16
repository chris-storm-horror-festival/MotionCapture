import assert from 'node:assert/strict';
import * as T from 'three';
import {Rig,referenceRig,kreiskickerRig,kreiskickerBones,roles} from '../rig.js';
const root=referenceRig(),rig=new Rig(root);
assert.equal(rig.bones.length,roles.length);
const p=Array.from({length:33},()=>({x:0,y:0,z:0,visibility:1,presence:1}));
function point(i,x,y,z=0){p[i]={x,y:-y,z:-z,visibility:1,presence:1}}
point(0,0,1.63,.12);point(7,.08,1.59,0);point(8,-.08,1.59,0);
for(const [side,s] of [[0,1],[1,-1]]){
 point(11+side,s*.20,1.39);point(13+side,s*.48,1.39);point(15+side,s*.73,1.39);point(17+side,s*.80,1.36);point(19+side,s*.83,1.40);point(21+side,s*.80,1.42);
 point(23+side,s*.10,.95);point(25+side,s*.10,.50);point(27+side,s*.10,.08);point(29+side,s*.10,.03,-.05);point(31+side,s*.10,.03,.13);
}
function finite(q){assert.equal(q.length,rig.bones.length);for(const x of q){assert(x.every(Number.isFinite));assert(Math.abs(Math.hypot(...x)-1)<1e-5)}}
rig.calibrate(p);
for(let i=0;i<60;i++)finite(rig.pose(p,p,.55,.3,1/30));
const index=rig.bones.indexOf(rig.map.LeftArm),baseline=rig.snapshot()[index];
point(13,.20,1.67);point(15,.20,1.92);point(17,.18,2);point(19,.22,2.03);
for(let i=0;i<60;i++)finite(rig.pose(p,p,.55,.3,1/30));
const q=rig.snapshot()[index];assert(new T.Quaternion().fromArray(q).angleTo(new T.Quaternion().fromArray(baseline))>.6,'Left arm should follow the raised arm');
const armDir=rig.map.LeftForeArm.getWorldPosition(new T.Vector3()).sub(rig.map.LeftArm.getWorldPosition(new T.Vector3())).normalize();
assert(armDir.y>.75,'Left upper arm should point upward');
const held=rig.snapshot()[index];p[13].visibility=0;p[11].visibility=0;
for(let i=0;i<10;i++)finite(rig.pose(p,p,.55,.3,1/30));
assert(new T.Quaternion().fromArray(held).angleTo(new T.Quaternion().fromArray(rig.snapshot()[index]))<1e-5,'Occluded arm must hold its local pose');
rig.resetTracking(true);p[13].visibility=p[11].visibility=1;
finite(rig.pose(p,p,.55,.3,1/30));
assert(rig.metrics.solved>0);
console.log('PASS: reference rig, calibration, raised arm, occlusion hold, reacquisition and normalized finite rotations.');

const original=new Rig(kreiskickerRig());assert.equal(original.bones.length,49);assert.deepEqual(original.names(),kreiskickerBones.map(b=>b[0]));for(let i=0;i<49;i++){const [n,parent,pos,rot]=kreiskickerBones[i],bone=original.bones[i];assert.equal(bone.parent.isBone?bone.parent.name:null,parent<0?null:kreiskickerBones[parent][0]);assert(bone.position.distanceTo(new T.Vector3(...pos))<1e-8);assert(Math.abs(bone.quaternion.dot(new T.Quaternion(...rot)))>0.99999999);}
original.calibrate(p);for(let i=0;i<60;i++){const q=original.pose(p,p,.55,.3,1/30);assert.equal(q.length,49);for(const x of q){assert(x.every(Number.isFinite));assert(Math.abs(Math.hypot(...x)-1)<1e-5);}}
console.log('PASS: original 49-bone Kreiskicker hierarchy, rest transforms and retargeting.');

// Head motion with the original 49-bone rig: rotate the face alone, keep torso fixed.
const hrig=new Rig(kreiskickerRig());
const neutral=p.map(a=>({...a,visibility:1,presence:1}));
const center=new T.Vector3(0,1.59,0);
const faceIndices=[0,7,8];
function headPose(axis,angle){
 const sample=neutral.map(a=>({...a}));
 for(const i of faceIndices){
   const a=neutral[i],point=new T.Vector3(a.x,-a.y,-a.z).sub(center).applyAxisAngle(axis,angle).add(center);
   sample[i]={x:point.x,y:-point.y,z:-point.z,visibility:1,presence:1};
 }
 return sample;
}
hrig.calibrate(neutral);
const settle=(sample)=>{for(let i=0;i<90;i++)hrig.pose(sample,sample,.55,.3,1/30);};
settle(neutral);
const neutralHead=hrig.map.Head.getWorldQuaternion(new T.Quaternion());
const neutralChest=hrig.map.Spine2.getWorldQuaternion(new T.Quaternion());
for(const [axis,key] of [[new T.Vector3(0,1,0),'yaw'],[new T.Vector3(1,0,0),'pitch'],[new T.Vector3(0,0,1),'roll']]){
 settle(headPose(axis,.50));
 const head=hrig.map.Head.getWorldQuaternion(new T.Quaternion());
 assert(head.angleTo(neutralHead)>.30,key+' head movement');
 assert(Math.abs(hrig.headMetrics[key])>20,key+' diagnostic angle');
 assert(hrig.map.Spine2.getWorldQuaternion(new T.Quaternion()).angleTo(neutralChest)<.01,'head must not move torso');
 settle(neutral);
 assert(hrig.map.Head.getWorldQuaternion(new T.Quaternion()).angleTo(neutralHead)<.03,'returns to neutral');
}
settle(headPose(new T.Vector3(0,1,0),.5));
const heldHead=hrig.map.Head.quaternion.clone();
const hidden=neutral.map((a,i)=>({...a,visibility:[0,2,5,7,8,9,10].includes(i)?0:1}));
settle(hidden);
assert(hrig.map.Head.quaternion.angleTo(heldHead)<.0001,'occlusion hold');
assert.equal(hrig.headMetrics.quality,0);
console.log('PASS: original rig head yaw, pitch, roll, neutral return, torso isolation and occlusion hold.');

import {footOrientation} from '../rig.js';
const lowerRig=new Rig(kreiskickerRig()),basePose=neutral.map(a=>({...a}));
lowerRig.calibrate(basePose);
function settleLower(sample){for(let i=0;i<80;i++)lowerRig.pose(sample,sample,.55,.3,1/30);}
settleLower(basePose);const footRest=lowerRig.map.LeftFoot.getWorldQuaternion(new T.Quaternion());
const ankle=new T.Vector3(basePose[27].x,-basePose[27].y,-basePose[27].z);
const footTurn=basePose.map(a=>({...a}));for(const i of [29,31]){const a=basePose[i],b=new T.Vector3(a.x,-a.y,-a.z).sub(ankle).applyAxisAngle(new T.Vector3(0,1,0),.55).add(ankle);footTurn[i]={...a,x:b.x,y:-b.y,z:-b.z};}
settleLower(footTurn);assert(lowerRig.map.LeftFoot.getWorldQuaternion(new T.Quaternion()).angleTo(footRest)>.35,'foot yaw');assert(lowerRig.lowerMetrics.Left.quality>.5);
settleLower(basePose);assert(lowerRig.map.LeftFoot.getWorldQuaternion(new T.Quaternion()).angleTo(footRest)<.04,'foot neutral');
const kneePose=basePose.map(a=>({...a}));kneePose[25].z=-.25;settleLower(kneePose);assert(lowerRig.lowerMetrics.Left.knee>30,'knee bend');
settleLower(basePose);const hip0=lowerRig.map.Hips.getWorldQuaternion(new T.Quaternion());
for(let step=1;step<=12;step++){const angle=step*Math.PI/6,turned=basePose.map(a=>{const b=new T.Vector3(a.x,-a.y,-a.z).applyAxisAngle(new T.Vector3(0,1,0),angle);return {...a,x:b.x,y:-b.y,z:-b.z}});settleLower(turned);if(step===3)assert(lowerRig.map.Hips.getWorldQuaternion(new T.Quaternion()).angleTo(hip0)>1.3,'90 degree hip turn');}
assert(Math.abs(lowerRig.lowerMetrics.turn)>340,'continuous 360 degree turn');assert(lowerRig.map.Hips.getWorldQuaternion(new T.Quaternion()).angleTo(hip0)<.05,'full turn returns to start');console.log('PASS: foot yaw and neutral, knee bend, continuous full-body rotation.');

import {constrainConfidence} from '../rig.js';
const points=basePose.map(a=>new T.Vector3(a.x,-a.y,-a.z)),lengths=Array(10).fill(null),confidence=Array(33).fill(1);
constrainConfidence(points,confidence,lengths,.55);const distorted=points.map(a=>a.clone());distorted[15].add(new T.Vector3(2,0,0));const uncertain=confidence.slice();uncertain[15]=.65;const checked=constrainConfidence(distorted,uncertain,lengths,.55);assert.equal(checked.confidence[15],0);assert(checked.rejected>0);
const partial=new Rig(kreiskickerRig());partial.calibrate(basePose);for(let i=0;i<50;i++)partial.pose(basePose,basePose,.55,.3,1/30);
const obscured=basePose.map((a,i)=>({...a,visibility:[11,12].includes(i)?0:1}));for(let i=0;i<20;i++)partial.pose(obscured,obscured,.55,.3,1/30);assert(partial.metrics.partialTorso);assert(partial.metrics.solved>0);assert(partial.snapshot().every(q=>q.every(Number.isFinite)));console.log('PASS: limb outlier rejection and partial torso recovery.');

import {solveLegIK,updateFootContact} from '../rig.js';
const ih=new T.Vector3(0,1,0),ik=new T.Vector3(0,.55,.12),ia=new T.Vector3(0,.12,0),it=new T.Vector3(.08,.2,.04),sol=solveLegIK(ih,ik,ia,it);assert(sol);assert(sol.ankle.distanceTo(it)<1e-6);assert(Math.abs(sol.knee.distanceTo(ih)-ik.distanceTo(ih))<1e-6);assert(Math.abs(sol.ankle.distanceTo(sol.knee)-ia.distanceTo(ik))<1e-6);const far=solveLegIK(ih,ik,ia,new T.Vector3(0,-5,0));assert(!far.reachable);assert(far.ankle.distanceTo(ih)<ih.distanceTo(ik)+ik.distanceTo(ia));const contact={};for(let i=0;i<30;i++)updateFootContact(contact,{x:.5,y:.9},.95,.9,.7,1/30);assert(contact.locked);assert(!updateFootContact(contact,{x:.5,y:.7},.95,.9,.7,1/30));for(let i=0;i<30;i++)updateFootContact(contact,{x:.5,y:.9},.95,.9,.7,1/30);assert(contact.locked);assert(!updateFootContact(contact,{x:.5,y:.9},.2,.9,.7,1/30));console.log('PASS: two-bone IK target and limb lengths, reach clamp, contact acquisition, lift and occlusion release.');

import {refineLowerBody} from '../rig.js';
const wp=basePose.map(a=>new T.Vector3(a.x,-a.y,-a.z));const lp=wp.map(a=>({x:.5+a.x/4,y:.9-a.y/2,visibility:1,presence:1}));lp[25].x+=.08;lp[27].x+=.13;const refined=refineLowerBody(wp,lp,2,.8,.55);assert(refined[25].x>wp[25].x+.02);assert(refined[27].x>wp[27].x+.02);assert(Math.abs(refined[25].distanceTo(refined[23])-wp[25].distanceTo(wp[23]))<1e-6);assert(refined[26].distanceTo(wp[26])<1e-6);assert(refineLowerBody(wp,lp,2,0)[25].distanceTo(wp[25])<1e-6);console.log('PASS: image-assisted lower-body direction, fixed segment lengths, independent legs and bypass.');

import {torsoPitch,correctedTorsoUp,stanceTarget} from '../rig.js';
const lateral=new T.Vector3(1,0,0),upright=new T.Vector3(0,1,0),tilted=new T.Vector3(0,1,.10).normalize();assert(Math.abs(torsoPitch(correctedTorsoUp(tilted,lateral,0,1),lateral))<.001);const intentional=new T.Vector3(0,1,.7).normalize();assert(torsoPitch(correctedTorsoUp(intentional,lateral,0,1),lateral)>.4);assert(Math.abs(torsoPitch(correctedTorsoUp(tilted,lateral,torsoPitch(tilted,lateral),1),lateral))<.001);const target=stanceTarget(new T.Vector3(0,1,0),new T.Vector3(.35,.1,0),.9,new T.Vector3(0,1,0),.9,new T.Vector3(.1,.1,0),1);assert(Math.abs(target.x-.35)<1e-6);console.log('PASS: calibrated upright neutral, intentional lean preserved, pelvis-relative stance target.');

import {standingFactor,palmFrame} from '../rig.js';
const stanceRig=new Rig(kreiskickerRig());const originalWidth=stanceRig.map.LeftFoot.getWorldPosition(new T.Vector3()).distanceTo(stanceRig.map.RightFoot.getWorldPosition(new T.Vector3()));stanceRig.minStance=2.25;stanceRig.neutralStance();const wideWidth=stanceRig.map.LeftFoot.getWorldPosition(new T.Vector3()).distanceTo(stanceRig.map.RightFoot.getWorldPosition(new T.Vector3()));assert(wideWidth>originalWidth,'wide default stance');stanceRig.reset();assert(Math.abs(stanceRig.map.LeftFoot.getWorldPosition(new T.Vector3()).distanceTo(stanceRig.map.RightFoot.getWorldPosition(new T.Vector3()))-originalWidth)<1e-6,'bind pose unchanged');const u=new T.Vector3(.1,1,0),d=new T.Vector3(.1,.5,0),f=new T.Vector3(.1,0,0),u2=new T.Vector3(-.1,1,0),d2=new T.Vector3(-.1,.5,0),f2=new T.Vector3(-.1,0,0);assert(standingFactor(u,u2,d,d2,f,f2)>.99);assert(standingFactor(u,u2,d,d2,f,new T.Vector3(-.1,.4,0))<.1);const wrist=new T.Vector3(0,0,0),ix=new T.Vector3(.04,.10,0),pk=new T.Vector3(-.04,.10,0),palm=palmFrame(wrist,ix,pk);assert(palm);const qrot=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),.8);const turnedPalm=palmFrame(wrist,ix.clone().applyQuaternion(qrot),pk.clone().applyQuaternion(qrot));assert(Math.abs(palm.angleTo(turnedPalm)-.8)<1e-6);console.log('PASS: wide neutral stance with unchanged bind pose, standing gate and palm axial rotation.');

import {measuredLegTarget,detailedPalm,matchHands} from '../rig.js';
const hh=new T.Vector3(0,1,0),kk=new T.Vector3(0,.5,.5),aa=new T.Vector3(0,0,0),goal=measuredLegTarget(hh,kk,aa,hh,.4,.4);assert(Math.abs(goal.distanceTo(hh)-Math.sqrt(.32))<1e-6,'90 degree knee bend preserved');const straightGoal=measuredLegTarget(hh,new T.Vector3(0,.5,0),aa,hh,.4,.4);assert(Math.abs(straightGoal.distanceTo(hh)-.8)<1e-6);const detailPoints=Array.from({length:21},()=>({x:0,y:0,z:0}));detailPoints[5]={x:.04,y:-.07,z:0};detailPoints[17]={x:-.04,y:-.07,z:0};detailPoints[9]={x:0,y:-.09,z:0};const df=detailedPalm(detailPoints);assert(df);const spun=detailPoints.map(a=>({x:a.x*Math.cos(.8),y:a.y,z:a.x*Math.sin(.8)}));assert(Math.abs(df.angleTo(detailedPalm(spun))-.8)<1e-6);const person={l:Array.from({length:33},()=>({x:.2,y:.4,visibility:1})),size:.2};person.l[16]={x:.8,y:.4,visibility:1};const matched=matchHands([person],{landmarks:[[{x:.8,y:.4}],[{x:.2,y:.4}]],worldLandmarks:[spun,detailPoints]});assert.equal(matched[0].Left,detailPoints);assert.equal(matched[0].Right,spun);console.log('PASS: measured knee angle, separate hand axial rotation and wrist matching.');

import {filterRotation} from '../rig.js';
const zaxis=new T.Vector3(0,0,1),rot=n=>new T.Quaternion().setFromAxisAngle(zaxis,n);let motion=rot(0),state={};for(let i=0;i<60;i++)motion=filterRotation(motion,rot((i%2?1:-1)*.018),state,1/30,.65);assert(motion.angleTo(rot(0))<.025,'stationary jitter suppressed');const initial=motion.clone();motion=filterRotation(motion,rot(1.2),state,1/30,.65);assert(motion.angleTo(initial)<.55,'bounded initial jump');for(let i=0;i<60;i++)motion=filterRotation(motion,rot(1.2),state,1/30,.65);assert(motion.angleTo(rot(1.2))<.04,'intentional rotation retained');assert(filterRotation(rot(0),rot(1),{},1/30,0).angleTo(rot(1))<1e-7,'zero polish bypass');console.log('PASS: post-IK rotation filtering, jitter suppression, bounded jumps and intentional motion.');

import {pelvisUp,limitWrist} from '../rig.js';const pa=new T.Vector3(1,0,0),pu=pelvisUp(new T.Vector3(0,1,.6).normalize(),pa);assert(pu.y>.98);assert(pelvisUp(new T.Vector3(0,-1,0),pa).y>.99);const wr0=new T.Quaternion(),wrBad=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),2.6);assert(limitWrist(wrBad,wr0,new T.Vector3(0,1,0)).angleTo(wr0)<1.301);const wristOK=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),.9);assert(limitWrist(wristOK,wr0,new T.Vector3(0,1,0)).angleTo(wristOK)<1e-6);console.log('PASS: upright pelvic stabilization and wrist swing/twist bounds.');

import {segmentOrientation,anatomicalKneeAcross} from '../rig.js';
{const ar=new T.Vector3(1,0,0),rd=new T.Vector3(.13,-1,0).normalize(),q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),2.95),target=new T.Vector3(.25,-1,.3).normalize();const result=segmentOrientation(rd,ar,target,ar,q);assert(result);const local=rd.clone().applyQuaternion(q.clone().invert());assert(local.applyQuaternion(result).dot(target)>.999999,'segment follows target despite rotated bind axis');assert(segmentOrientation(rd,ar,rd,ar,q).angleTo(q)<1e-6,'rest orientation exact');for(const sign of [-1,1]){const h=new T.Vector3(sign*.1,1,0),k=new T.Vector3(sign*.2,.5,.1),a=new T.Vector3(sign*.25,0,0),cross=anatomicalKneeAcross(h,k,a,ar,.85);assert(cross.dot(ar)>.95,'bilateral stable lateral axis');}}
console.log('PASS: anatomical segment orientation preserves bind axis and stable knee roll.');
