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
