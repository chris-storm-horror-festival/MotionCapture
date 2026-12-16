import assert from 'node:assert';
import * as T from 'three';
import {Rig,kreiskickerRig,landmarkConfidence,handCropRegion,uncropHand,shareForearmTwist,refineLowerBody} from '../rig.js';

const V=(x,y,z)=>new T.Vector3(x,y,z),deg=r=>r*180/Math.PI;

// Palm rest frame comes from the hand mesh axes: thumb side points forward (+Z) in the A-pose, fingers point down.
const rig=new Rig(kreiskickerRig());
for(const side of ['Left','Right']){
  const q=rig.palmRest[side];assert(q,'palm rest '+side);
  const across=V(1,0,0).applyQuaternion(q),forward=V(0,1,0).applyQuaternion(q);
  assert(across.z>.6,'thumb side faces forward '+side);
  assert(forward.y<-.5,'fingers point down '+side);
}
// Left and right palms are mirror images.
const l=V(1,0,0).applyQuaternion(rig.palmRest.Left),r=V(1,0,0).applyQuaternion(rig.palmRest.Right);
assert(Math.abs(l.x+r.x)<.05&&Math.abs(l.z-r.z)<.05,'mirrored palm frames');

// Lower-body landmarks inside the image stay usable with low visibility; outside the image they do not.
assert(landmarkConfidence({x:.5,y:.8,visibility:.15,presence:1},27)>=.55);
assert(landmarkConfidence({x:.5,y:1.04,visibility:.15,presence:1},27)<.2);
assert.equal(landmarkConfidence({x:.5,y:.5,visibility:.15,presence:1},15),.15);

// Hand crop geometry round trip.
const region=handCropRegion({x:.5,y:.5},{x:.45,y:.4},1280,720);
assert(region&&region.size>=96);
const back=uncropHand([{x:.5,y:.5,z:0}],region,1280,720)[0];
assert(Math.abs(back.x*1280-(region.x+region.size/2))<1e-6&&Math.abs(back.y*720-(region.y+region.size/2))<1e-6);

// The untracked-leg fallback pose keeps at least the configured minimum stance width.
const width=q=>{rig.apply(q);return rig.map.LeftFoot.getWorldPosition(V(0,0,0)).distanceTo(rig.map.RightFoot.getWorldPosition(V(0,0,0)));};
const hipWidth=rig.map.LeftUpLeg.getWorldPosition(V(0,0,0)).distanceTo(rig.map.RightUpLeg.getWorldPosition(V(0,0,0)));
assert(rig.neutral&&width(rig.neutral)>=hipWidth*rig.minStance*.97,'neutral stance at least minimum width');
rig.reset();

// Forearm twist sharing keeps the hand's world orientation and moves part of the roll into the forearm.
const fa=rig.map.LeftForeArm,hd=rig.map.LeftHand,axis=rig.axes.get('LeftForeArm');
hd.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(axis,1.2));rig.root.updateMatrixWorld(true);
const before=hd.getWorldQuaternion(new T.Quaternion()),faBefore=fa.quaternion.clone();
const twist=shareForearmTwist(fa,hd,axis,rig.rest.get(hd).q,.5);rig.root.updateMatrixWorld(true);
assert(Math.abs(twist-1.2)<.02,'measured twist');
assert(hd.getWorldQuaternion(new T.Quaternion()).angleTo(before)<1e-4,'hand world orientation preserved');
assert(Math.abs(fa.quaternion.angleTo(faBefore)-.6)<.02,'half of the roll moved to the forearm');
rig.reset();

// Image refinement corrects the frontal direction but keeps the knee's forward depth.
const world=Array.from({length:33},()=>V(0,0,0));
world[11]=V(.15,1.4,0);world[12]=V(-.15,1.4,0);world[23]=V(.1,.9,0);world[24]=V(-.1,.9,0);
world[25]=V(.1,.5,.12);world[27]=V(.1,.1,0);world[26]=V(-.1,.5,.12);world[28]=V(-.1,.1,0);
const lm=world.map(p=>({x:.5+p.x,y:1-p.y*.6,visibility:1,presence:1}));
const refined=refineLowerBody(world,lm,1,1,.5);
assert(Math.abs(refined[25].z-refined[23].z-.12)<.02,'knee depth kept');

console.log('PASS: mesh palm rest frames, low-visibility legs, hand crops, neutral stance fallback, forearm twist sharing, depth-preserving leg refinement.');
