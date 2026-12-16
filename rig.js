import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),Q=()=>new T.Quaternion(),mid=(a,b)=>a.clone().lerp(b,.5);
export const spec=[['Hips',null,[0,.95,0]],['Spine','Hips',[0,.12,0]],['Spine1','Spine',[0,.13,0]],['Spine2','Spine1',[0,.13,0]],['Neck','Spine2',[0,.13,0]],['Head','Neck',[0,.13,0]],['HeadTop_End','Head',[0,.15,0]],...['Left','Right'].flatMap((s,i)=>{const a=i?-1:1;return [[s+'Shoulder','Spine2',[a*.08,.09,0]],[s+'Arm',s+'Shoulder',[a*.12,0,0]],[s+'ForeArm',s+'Arm',[a*.28,0,0]],[s+'Hand',s+'ForeArm',[a*.25,0,0]],[s+'HandEnd',s+'Hand',[a*.12,0,0]],[s+'UpLeg','Hips',[a*.10,-.04,0]],[s+'Leg',s+'UpLeg',[0,-.43,0]],[s+'Foot',s+'Leg',[0,-.42,0]],[s+'ToeBase',s+'Foot',[0,-.05,.14]],[s+'Toe_End',s+'ToeBase',[0,0,.09]]]})];
export const roles=spec.map(x=>x[0]);
export function referenceRig(){const root=new T.Group();root.name='Kreiskicker_Reference';const bones={};for(const [n,p,off] of spec){const b=new T.Bone();b.name='mixamorig:'+n;b.position.fromArray(off);(p?bones[p]:root).add(b);bones[n]=b;}root.updateMatrixWorld(true);const list=Object.values(bones),parts=[];for(const [n,p] of spec){if(!p)continue;const a=bones[p].getWorldPosition(v()),b=bones[n].getWorldPosition(v()),d=b.clone().sub(a);const r=n.includes('Leg')?.048:n.includes('Arm')?.037:n==='Head'?.055:.031;const g=new T.CylinderGeometry(r*.78,r,d.length(),8,1).toNonIndexed();g.applyQuaternion(Q().setFromUnitVectors(v(0,1,0),d.clone().normalize()));g.translate(...a.clone().add(b).multiplyScalar(.5).toArray());const count=g.attributes.position.count,indices=new Uint16Array(count*4),weights=new Float32Array(count*4);for(let i=0;i<count;i++){indices[i*4]=list.indexOf(bones[p]);weights[i*4]=1;}g.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));parts.push(g);}const geo=mergeGeometries(parts);parts.forEach(g=>g.dispose());const mesh=new T.SkinnedMesh(geo,new T.MeshStandardMaterial({color:0x9cb9d0,roughness:.7,metalness:.1}));mesh.name='Reference_Mesh';root.add(mesh);mesh.bind(new T.Skeleton(list));mesh.frustumCulled=false;return root;}
const norm=s=>s.toLowerCase().replace(/^.*[:|]/,'').replace(/^mixamorig\d*/,'').replace(/[^a-z0-9]/g,'');
export function getBones(root){const a=[];root.traverse(o=>{if(o.isBone)a.push(o)});return a;}
export function autoMap(root){const b=getBones(root);return Object.fromEntries(roles.map(r=>[r,b.find(x=>norm(x.name)===norm(r))||null]));}
function basis(right,up){const x=right.clone().normalize(),y=up.clone().addScaledVector(x,-up.dot(x)).normalize(),z=x.clone().cross(y).normalize();if(x.lengthSq()<.5||y.lengthSq()<.5||z.lengthSq()<.5)return null;return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));}
// Head orientation from 3D facial landmarks, independent of body direction.
export function headOrientation(p,conf,threshold=.45){
 const usable=ids=>ids.every(i=>conf[i]>=threshold&&p[i]&&Number.isFinite(p[i].lengthSq()));
 const confidence=ids=>Math.min(...ids.map(i=>conf[i]));
 if(usable([0,7,8])){
   const right=p[7].clone().sub(p[8]),forward=p[0].clone().sub(mid(p[7],p[8]));
   if(right.length()>.025&&forward.length()>.025){
     const up=forward.clone().cross(right);
     if(up.lengthSq()>1e-8){const q=basis(right,up);if(q)return {q,quality:confidence([0,7,8]),method:'Nase / Ohren'};}
   }
 }
 // Fallback when ears are occluded: eye line and eye-to-mouth axis.
 if(usable([2,5,9,10])){
   const right=p[2].clone().sub(p[5]),up=mid(p[2],p[5]).sub(mid(p[9],p[10]));
   if(right.length()>.015&&up.length()>.015){const q=basis(right,up);if(q)return {q,quality:confidence([2,5,9,10])*.9,method:'Augen / Mund'};}
 }
 return null;
}
// A foot's heel-to-toe direction and ankle height define its full 3D orientation.
export function footOrientation(ankle,heel,toe){
 const forward=toe.clone().sub(heel),up=ankle.clone().sub(heel);
 if(forward.length()<.025||up.length()<.015)return null;
 forward.normalize();up.addScaledVector(forward,-up.dot(forward));
 if(up.length()<.01)return null;
 up.normalize();return basis(up.clone().cross(forward),up);
}
function legPlane(hip,knee,ankle){
 const a=knee.clone().sub(hip),b=ankle.clone().sub(knee);
 if(a.length()<.035||b.length()<.035)return null;
 a.normalize();b.normalize();const normal=a.clone().cross(b);
 if(normal.length()<.12)return null;
 return normal.normalize();
}
// Analytic two-bone IK: preserve segment lengths and the measured knee bending plane.
export function solveLegIK(hip,knee,ankle,target,pole=null){
 const a=hip.distanceTo(knee),b=knee.distanceTo(ankle),axis=target.clone().sub(hip),distance=axis.length();
 if(a<1e-5||b<1e-5||distance<1e-5)return null;
 axis.normalize();
 const reach=T.MathUtils.clamp(distance,Math.abs(a-b)+1e-5,a+b-1e-5);
 const along=(a*a-b*b+reach*reach)/(2*reach);
 const bend=pole?pole.clone():knee.clone().sub(hip);bend.addScaledVector(axis,-bend.dot(axis));
 if(bend.lengthSq()<1e-9){
   bend.copy(Math.abs(axis.z)<.8?v(0,0,1):v(1,0,0));bend.addScaledVector(axis,-bend.dot(axis));
 }
 bend.normalize();
 return {knee:hip.clone().addScaledVector(axis,along).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-along*along))),ankle:hip.clone().addScaledVector(axis,reach),reachable:Math.abs(reach-distance)<.001};
}
export function updateFootContact(state,point,quality,ground,scale,dt){
 if(!point||quality<.65||ground===null||scale<.05){state.time=0;state.locked=false;state.previous=null;state.speed=0;return false;}
 const speed=state.previous?Math.hypot(point.x-state.previous.x,point.y-state.previous.y)/Math.max(dt,1/120)/scale:Infinity;
 state.previous={x:point.x,y:point.y};
 state.speed=Number.isFinite(speed)?(state.speed??speed)*.65+speed*.35:1;
 const near=Math.abs(point.y-ground)/scale<(state.locked?.065:.035);
 if(!near||state.speed>(state.locked?.23:.12)){state.locked=false;state.time=0;return false;}
 state.time+=dt;if(state.time>=.12)state.locked=true;return !!state.locked;
}
// Combine visible image-plane joint directions with the model's estimated 3D depth.
// Lower-body landmarks inside the image are usually well predicted even with a low visibility score (e.g. dark trousers,
// feet near the frame edge). Raise their usable confidence moderately; landmarks outside the frame keep their score.
export function landmarkConfidence(a,i){
 if(!a)return 0;const base=T.MathUtils.clamp(Math.min(a.visibility??1,a.presence??1),0,1);
 if(i<23||!Number.isFinite(a.x)||!Number.isFinite(a.y))return base;
 const inside=a.x>=.01&&a.x<=.99&&a.y>=.01&&a.y<=.985;
 return inside?Math.max(base,Math.min(.85,.4+base*1.2)):base;
}
export function refineLowerBody(world,landmarks,aspect,weight=.65,threshold=.55){
 const p=world.map(a=>a.clone());
 if(!(aspect>0)||!landmarks||weight<=0)return p;
 const good=i=>{const a=landmarks[i];return a&&Number.isFinite(a.x)&&Number.isFinite(a.y)&&landmarkConfidence(a,i)>=threshold&&a.x>=-.02&&a.x<=1.02&&a.y>=-.02&&a.y<=1.02;};
 if(![11,12,23,24].every(good))return p;
 const img=i=>v(landmarks[i].x*aspect,-landmarks[i].y,0);
 const torso2=mid(img(11),img(12)).distanceTo(mid(img(23),img(24))),torso3=mid(world[11],world[12]).distanceTo(mid(world[23],world[24]));
 if(torso2<.06||torso3<.12)return p;
 const scale=torso3/torso2;
 for(const i of [0,1]){
   for(const [a,b] of [[23+i,25+i],[25+i,27+i],[27+i,29+i],[27+i,31+i]]){
     const d=world[b].clone().sub(world[a]);
     if(good(a)&&good(b)){
       const xy=img(b).sub(img(a)).multiplyScalar(scale),len=d.length();
       // Foreshortened segments rely more on 3D depth; reject extreme image geometry.
       // The image only corrects the frontal-plane direction; the model's depth (knee and foot forward offset) is kept,
       // otherwise straight standing legs get pressed flat into the image plane.
       if(len>.015&&xy.length()>1e-4&&xy.length()<len*2.1){
         const planar=Math.sqrt(Math.max(0,len*len-d.z*d.z)),dir=xy.clone().setLength(Math.max(planar,len*.08));
         const mix=weight*T.MathUtils.clamp(xy.length()/Math.max(.03,len)*1.6,.15,1);
         d.x=T.MathUtils.lerp(d.x,dir.x,mix);d.y=T.MathUtils.lerp(d.y,dir.y,mix);
         if(d.lengthSq()>1e-8)d.setLength(len);
       }
     }
     p[b].copy(p[a]).add(d);
   }
 }
 return p;
}
// Remove small sagittal tilt errors, preserving lateral tilt and deliberate larger leans.
export function torsoPitch(up,right){
 const x=right.clone().normalize(),vertical=v(0,1,0).addScaledVector(x,-x.y);
 if(vertical.lengthSq()<.1)return 0;
 vertical.normalize();const forward=x.clone().cross(vertical).normalize();
 return Math.atan2(up.dot(forward),up.dot(vertical));
}
export function correctedTorsoUp(up,right,bias=0,strength=.85){
 if(right.lengthSq()<1e-8||up.lengthSq()<1e-8)return up.clone();
 const angle=torsoPitch(up,right),relative=angle-bias,zone=T.MathUtils.degToRad(7);
 const correction=bias+T.MathUtils.clamp(relative,-zone,zone)*strength;
 return up.clone().applyAxisAngle(right.clone().normalize(),-correction);
}
// Pelvis-centered target: use avatar leg proportions, not the person's absolute bone lengths.
export function stanceTarget(sourceHip,sourceAnkle,sourceLength,avatarHip,avatarLength,current,strength){
 if(sourceLength<.05||avatarLength<.05)return current.clone();
 const ratio=avatarLength/sourceLength,relative=sourceAnkle.clone().sub(sourceHip).multiplyScalar(ratio);
 const goal=avatarHip.clone().add(relative);
 const result=current.clone();
 result.x=T.MathUtils.lerp(current.x,goal.x,strength);
 result.z=T.MathUtils.lerp(current.z,goal.z,strength);
 result.y=T.MathUtils.lerp(current.y,goal.y,strength*.25);
 return result;
}
// Neutral stance correction only when both legs are nearly extended at similar heights.
export function standingFactor(leftHip,rightHip,leftKnee,rightKnee,leftAnkle,rightAnkle){
 const legs=[[leftHip,leftKnee,leftAnkle],[rightHip,rightKnee,rightAnkle]];
 const lengths=legs.map(([h,k,a])=>h.distanceTo(k)+k.distanceTo(a)),avg=(lengths[0]+lengths[1])/2;
 if(avg<.05)return 0;
 const extension=Math.min(...legs.map(([h,k,a],i)=>h.distanceTo(a)/Math.max(.001,lengths[i])));
 const vertical=Math.min(...legs.map(([h,k,a],i)=>(h.y-a.y)/Math.max(.001,lengths[i])));
 const level=Math.abs(leftAnkle.y-rightAnkle.y)/avg;
 return T.MathUtils.smoothstep(extension,.91,.985)*T.MathUtils.smoothstep(vertical,.70,.90)*(1-T.MathUtils.smoothstep(level,.035,.15));
}
export function palmFrame(wrist,index,pinky,thumb){
 const forward=mid(index,pinky).sub(wrist),across=index.clone().sub(pinky);
 if(forward.length()<.025||across.length()<.009)return null;
 // Thumb is an additional orientation cue, not a substitute for the palm plane.
 if(thumb){const hint=thumb.clone().sub(pinky);if(hint.dot(across)>0)across.lerp(hint,.20);}
 return basis(across,forward);
}
// Match detailed hand detections to visible body wrists, without relying on mirrored handedness labels.
export function matchHands(people, result, aspect=1){
 const matches=people.map(()=>({})),pairs=[];
 for(let i=0;i<people.length;i++)for(const [side,j] of [['Left',15],['Right',16]]){
   const wrist=people[i]?.l?.[j];if(!wrist||Math.min(wrist.visibility??0,wrist.presence??1)<.35)continue;
   for(let h=0;h<(result?.landmarks?.length||0);h++){
     const a=result.landmarks[h]?.[0],w=result.worldLandmarks?.[h];if(!a||w?.length!==21||!w.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z)))continue;
     const dist=Math.hypot((a.x-wrist.x)*aspect,a.y-wrist.y);
     if(dist<Math.max(.055,Math.min(.15,(people[i].size||.15)*.6)))pairs.push({i,side,h,dist,w});
   }
 }
 const used=new Set();for(const p of pairs.sort((a,b)=>a.dist-b.dist)){if(used.has(p.h)||matches[p.i][p.side])continue;used.add(p.h);matches[p.i][p.side]=p.w;}
 return matches;
}
// Square image region around a wrist (normalized landmarks), shifted along the forearm toward the palm.
// Full-body shots make hands tiny; the hand model finds them far more often in such a crop.
export function handCropRegion(wrist,elbow,width,height,minSize=96){
 if(!wrist||!elbow||!(width>0)||!(height>0)||![wrist.x,wrist.y,elbow.x,elbow.y].every(Number.isFinite))return null;
 const dx=(wrist.x-elbow.x)*width,dy=(wrist.y-elbow.y)*height,fore=Math.hypot(dx,dy),size=Math.max(minSize,fore*2.4);
 const cx=wrist.x*width+dx*.35,cy=wrist.y*height+dy*.35;
 return {x:cx-size/2,y:cy-size/2,size};
}
// Map normalized crop landmarks back to full-frame normalized coordinates (world landmarks are crop-independent).
export function uncropHand(points,region,width,height){return points.map(p=>({...p,x:(region.x+p.x*region.size)/width,y:(region.y+p.y*region.size)/height}));}
export function detailedPalm(points,yaw=Q()){
 if(points?.length!==21)return null;
 const p=points.map(a=>v(a.x,-a.y,-a.z).applyQuaternion(yaw));
 const along=p[9].clone().sub(p[0]),across=p[5].clone().sub(p[17]);
 if(along.length()<.015||across.length()<.012)return null;
 return basis(across,along);
}
// Retarget ankle direction and measured knee bend independently of avatar segment proportions.
export function measuredLegTarget(h,k,a,avatarHip,upper,lower){
 const u=k.clone().sub(h),l=a.clone().sub(k),direction=a.clone().sub(h);
 if(Math.min(u.length(),l.length(),direction.length(),upper,lower)<.015)return null;
 const cosine=T.MathUtils.clamp(u.normalize().dot(l.normalize()),-1,1);
 const reach=Math.sqrt(Math.max(.00001,upper*upper+lower*lower+2*upper*lower*cosine));
 return avatarHip.clone().add(direction.normalize().multiplyScalar(reach));
}
// Final-pose filter: includes IK and wrist corrections, which otherwise bypass the joint filter.
export function filterRotation(previous,target,state,dt,strength=.65){
 const s=T.MathUtils.clamp(strength,0,1),step=T.MathUtils.clamp(dt,1/120,.2);
 const q=target.clone().normalize(),old=previous.clone().normalize();
 if(s===0){state.target=q;state.speed=0;return q;}
 const change=state.target?state.target.angleTo(q):0;
 const speed=change/step;
 state.speed=(state.speed||0)*Math.exp(-step*12)+speed*(1-Math.exp(-step*12));
 state.target=q.clone();
 const error=old.angleTo(q);
 // A small angular deadband removes stationary jitter, while accumulated intentional movement can escape it.
 const dead=T.MathUtils.degToRad(.45+s*1.35);
 if(error<dead&&state.speed<.65)return old;
 const cutoff=1.5+(1-s)*4.5+Math.min(11,state.speed*.85+error*3);
 const gain=1-Math.exp(-2*Math.PI*cutoff*step);
 const maxSpeed=5+(1-s)*7+Math.min(10,state.speed*.7);
 return old.slerp(q,Math.min(1,gain,maxSpeed*step/Math.max(error,1e-8))).normalize();
}
// Lateral torso axes in camera-space, with depth retained at 90° and 270°.
export function turningAxes(raw,l,previous=null,dt=1/30){
 const q=i=>Math.min(l[i]?.visibility??0,l[i]?.presence??1);
 const get=(a,b)=>{const axis=raw[a].clone().sub(raw[b]),length=Math.hypot(axis.x,axis.z),lo=Math.min(q(a),q(b)),hi=Math.max(q(a),q(b));
 if(length<.055||length>.85||hi<.48||lo<.12)return null;
 return {axis:axis.normalize(),quality:lo,weight:Math.max(.15,lo)*hi};};
 let hip=get(23,24),chest=get(11,12);const agreeing=hip&&chest&&hip.axis.dot(chest.axis)>.45;
 if(hip&&chest&&!agreeing){if(hip.weight>=chest.weight)chest=null;else hip=null;}
 const best=hip&&chest?(hip.weight>=chest.weight?hip:chest):(hip||chest);
 if(!best)return null;
 const prev=previous?.axis;
 // A 180° label swap from a single weak pair is not enough evidence of a real turn.
 if(prev&&!agreeing&&best.quality<.55&&prev.dot(best.axis)<-.35)return null;
 const axis=hip&&chest?hip.axis.clone().lerp(chest.axis,chest.weight/(hip.weight+chest.weight)).normalize():best.axis.clone();
 return {hip:(hip||best).axis.clone(),chest:(chest||best).axis.clone(),axis,quality:Math.max(best.quality,agreeing?.58:0),agreeing:!!agreeing};
}
export function neutralPoseKind(p){
 const left=p[15].clone().sub(p[11]),right=p[16].clone().sub(p[12]);
 const horizontal=a=>Math.hypot(a.x,a.z)/Math.max(.001,a.length());
 const outward=left.dot(p[11].clone().sub(p[12]))>0&&right.dot(p[12].clone().sub(p[11]))>0;
 if(outward&&horizontal(left)>.90&&horizontal(right)>.90)return 'T';
 if(outward&&horizontal(left)>.26&&horizontal(right)>.26&&left.y<0&&right.y<0)return 'A';
 return 'Neutral';
}
// Separate shoulder lean from the pelvis in standing/sports capture.
export function pelvisUp(up,right){
 const x=right.clone().normalize(),vertical=v(0,1,0).addScaledVector(x,-x.y);
 if(vertical.lengthSq()<.05)return v(0,1,0);
 vertical.normalize();const u=up.clone().normalize();
 if(u.y<.15)return vertical;
 return vertical.lerp(u,.22).normalize();
}
// Constrain wrist flexion independently of pronation (shared by the forearm).
export function limitWrist(q,rest,axis,maxSwing=1.30,maxTwist=1.75){
 if(!axis||axis.lengthSq()<.5)return q.clone();
 const n=axis.clone().normalize(),delta=q.clone().multiply(rest.clone().invert()).normalize();
 if(delta.w<0)delta.set(-delta.x,-delta.y,-delta.z,-delta.w);
 const projection=delta.x*n.x+delta.y*n.y+delta.z*n.z;
 const twist=Q().set(n.x*projection,n.y*projection,n.z*projection,delta.w);
 if(twist.lengthSq()<1e-10)twist.identity();else twist.normalize();
 const swing=delta.clone().multiply(twist.clone().invert()),angle=Q().angleTo(swing);
 const bounded=angle>maxSwing?Q().slerp(swing,maxSwing/angle):swing;
 const signed=2*Math.atan2(twist.x*n.x+twist.y*n.y+twist.z*n.z,twist.w);
 return bounded.multiply(Q().setFromAxisAngle(n,T.MathUtils.clamp(signed,-maxTwist,maxTwist))).multiply(rest).normalize();
}
// Align a segment with a two-axis anatomical frame. Using the fixed rest frame
// prevents twist accumulation even when the previous IK orientation was wrong.
export function segmentOrientation(restDirection,restAcross,direction,across,restWorld){
 const frame=(d,a)=>{const y=d.clone().normalize(),x=a.clone().addScaledVector(y,-a.dot(y));if(y.lengthSq()<.5||x.lengthSq()<1e-8)return null;return basis(x,y);};
 const source=frame(restDirection,restAcross),target=frame(direction,across);
 return source&&target?target.multiply(source.invert()).multiply(restWorld).normalize():null;
}
export function anatomicalKneeAcross(hip,knee,ankle,lateral,standing=0){
 const upper=knee.clone().sub(hip),lower=ankle.clone().sub(knee);
 const n=upper.clone().cross(lower);if(n.lengthSq()<1e-8)return lateral.clone().normalize();
 n.normalize();if(n.dot(lateral)<0)n.negate();
 return n.lerp(lateral.clone().normalize(),T.MathUtils.clamp(standing,.15,1)).normalize();
}
const primary={Hips:'Spine',Spine:'Spine1',Spine1:'Spine2',Spine2:'Neck',Neck:'Head',Head:'HeadTop_End'};
for(const s of ['Left','Right'])for(const [a,b] of [['Shoulder','Arm'],['Arm','ForeArm'],['ForeArm','Hand'],['Hand','HandEnd'],['UpLeg','Leg'],['Leg','Foot'],['Foot','ToeBase'],['ToeBase','Toe_End']])primary[s+a]=s+b;
const core=[11,12,23,24];
// Reject low-confidence limb-length spikes against robust learned segment lengths.
const segments=[[11,13],[13,15],[12,14],[14,16],[23,25],[25,27],[24,26],[26,28],[29,31],[30,32]];
export function constrainConfidence(points,confidence,lengths,threshold){
 const c=confidence.slice();let rejected=0;
 for(let i=0;i<segments.length;i++){
   const [a,b]=segments[i],len=points[a].distanceTo(points[b]),q=Math.min(c[a],c[b]),ref=lengths[i];
   if(q<Math.max(.35,threshold-.1)||!Number.isFinite(len))continue;
   if(ref&&q<.88&&(len>ref*1.85||len<ref*.42)){const bad=c[a]<c[b]?a:b;c[bad]=0;rejected++;continue;}
   if(q>=.8&&len>.025&&(!ref||len/ref>.65&&len/ref<1.55))lengths[i]=ref?ref*.97+len*.03:len;
 }
 return {confidence:c,rejected};
}
// Symmetric 3x3 eigen decomposition (Jacobi); returns axes sorted by descending variance.
function principalAxes(points){
 const n=points.length,c=v();for(const p of points)c.add(p);c.multiplyScalar(1/n);
 const a=[[0,0,0],[0,0,0],[0,0,0]];for(const p of points){const d=[p.x-c.x,p.y-c.y,p.z-c.z];for(let i=0;i<3;i++)for(let j=0;j<3;j++)a[i][j]+=d[i]*d[j]/n;}
 const e=[[1,0,0],[0,1,0],[0,0,1]];
 for(let sweep=0;sweep<30;sweep++)for(const [p,q] of [[0,1],[0,2],[1,2]]){if(Math.abs(a[p][q])<1e-14)continue;const t=(a[q][q]-a[p][p])/(2*a[p][q]),s=Math.sign(t)||1,tan=s/(Math.abs(t)+Math.sqrt(t*t+1)),cs=1/Math.sqrt(tan*tan+1),sn=tan*cs;
   for(let k=0;k<3;k++){const x=a[k][p],y=a[k][q];a[k][p]=cs*x-sn*y;a[k][q]=sn*x+cs*y;}for(let k=0;k<3;k++){const x=a[p][k],y=a[q][k];a[p][k]=cs*x-sn*y;a[q][k]=sn*x+cs*y;}for(let k=0;k<3;k++){const x=e[k][p],y=e[k][q];e[k][p]=cs*x-sn*y;e[k][q]=sn*x+cs*y;}}
 return [0,1,2].map(i=>({value:a[i][i],axis:v(e[0][i],e[1][i],e[2][i]).normalize()})).sort((x,y)=>y.value-x.value).concat([{center:c}]);
}
// Rest palm frame of an avatar hand. Priority: stored frame (embedded rigs), skinned hand mesh, finger base joints.
// Fingertip bones of auto-rigged meshes are often curled or misplaced, so they are only the last fallback.
export function palmRestFrame(root,bones,rest,map,side){
 const hand=map[side+'Hand'];if(!hand)return null;const r=rest.get(hand);
 const stored=root.userData?.palmFrames?.[side];
 if(stored)return basis(v(...stored.across).applyQuaternion(r.wq),v(...stored.forward).applyQuaternion(r.wq));
 const handBones=new Set(),thumbBones=new Set();hand.traverse(o=>{if(o.isBone){handBones.add(o);if(/thumb/i.test(o.name))thumbBones.add(o);}});
 const restRight=map.LeftUpLeg&&map.RightUpLeg?rest.get(map.LeftUpLeg).wp.clone().sub(rest.get(map.RightUpLeg).wp):v(1,0,0),bodyForward=restRight.clone().cross(v(0,1,0)).normalize();
 const pts=[],thumb=[];
 root.updateMatrixWorld(true);
 root.traverse(m=>{if(!m.isSkinnedMesh||!m.skeleton||!m.geometry?.attributes?.skinIndex)return;const g=m.geometry,si=g.attributes.skinIndex,sw=g.attributes.skinWeight,pos=g.attributes.position;if(!pos||!sw)return;
   const step=Math.max(1,Math.floor(pos.count/40000));
   for(let i=0;i<pos.count;i+=step){let w=0,wt=0;for(let k=0;k<4;k++){const b=m.skeleton.bones[si.getComponent(i,k)],x=sw.getComponent(i,k);if(handBones.has(b))w+=x;if(thumbBones.has(b))wt+=x;}
     if(w<.6)continue;const p=m.getVertexPosition(i,v());m.applyBoneTransform(i,p);p.applyMatrix4(m.matrixWorld);pts.push(p);if(wt>.5)thumb.push(p);}});
 if(pts.length>=24){
   const [a0,a1,a2,{center}]=principalAxes(pts);
   if(a1.value>a2.value*1.15){
     const forward=a0.axis.clone();if(forward.dot(center.clone().sub(r.wp))<0)forward.negate();
     const across=a1.axis.clone();
     let sign=Math.sign(across.dot(bodyForward));
     if(thumb.length>=6){const tc=thumb.reduce((s,p)=>s.add(p),v()).multiplyScalar(1/thumb.length).sub(center),d=tc.dot(across)/Math.max(1e-6,Math.sqrt(a1.value));if(Math.abs(d)>.6)sign=Math.sign(d);}
     if(sign<0)across.negate();
     const q=basis(across,forward);if(q)return q;
   }
 }
 const find=n=>bones.find(b=>norm(b.name)===norm(side+'Hand'+n)),pos=b=>b&&rest.get(b)?.wp;
 const index=pos(find('Index1')),middle=pos(find('Middle1')),pinky=pos(find('Pinky1'))||pos(find('Ring1'));
 if(index&&middle&&pinky){const forward=middle.clone().sub(r.wp),across=index.clone().sub(pinky);if(forward.length()>.02&&across.length()>.01){const q=basis(across,forward);if(q)return q;}}
 const i4=pos(find('Index4')),m4=pos(find('Middle4')),t4=pos(find('Thumb4'));
 if(i4&&m4&&t4){const forward=mid(i4,m4).sub(r.wp),across=t4.clone().sub(mid(i4,m4));if(forward.length()>.02&&across.length()>.008)return basis(across,forward);}
 return null;
}
// Pronation/supination happens along the forearm: share the measured hand roll with the forearm bone.
export function shareForearmTwist(forearm,hand,axisLocal,restHandLocal,amount=.5){
 if(!forearm||!hand||!axisLocal||amount<=0)return 0;
 const handWorld=hand.getWorldQuaternion(Q()),fw=forearm.getWorldQuaternion(Q());
 const relative=hand.quaternion.clone().multiply(restHandLocal.clone().invert());
 const axis=axisLocal.clone().normalize(),p=v(relative.x,relative.y,relative.z),proj=axis.clone().multiplyScalar(p.dot(axis));
 const twist=new T.Quaternion(proj.x,proj.y,proj.z,relative.w);if(twist.lengthSq()<1e-10)return 0;twist.normalize();
 let angle=2*Math.atan2(proj.dot(axis),twist.w);angle=Math.atan2(Math.sin(angle),Math.cos(angle));
 const share=Q().setFromAxisAngle(axis,T.MathUtils.clamp(angle,-2.4,2.4)*amount);
 forearm.quaternion.multiply(share).normalize();forearm.updateWorldMatrix(false,false);
 hand.quaternion.copy(fw.multiply(share).invert().multiply(handWorld)).normalize();hand.updateWorldMatrix(false,true);
 return angle;
}
export class Rig{
 constructor(root,map=autoMap(root)){
   this.root=root;this.bones=getBones(root);this.map=map;this.rest=new Map();this.yaw=Q();
   root.updateMatrixWorld(true);
   for(const b of this.bones)this.rest.set(b,{q:b.quaternion.clone(),p:b.position.clone(),wq:b.getWorldQuaternion(Q()),wp:b.getWorldPosition(v())});
   this.imageAspect=0;this.lowerImageWeight=.65;this.stanceStrength=.9;this.uprightStrength=.9;this.minStance=1.85;this.wristStrength=1;this.forearmTwist=.5;this.palmSeen={};this.palmClock=0;this.detailedHands={};this.palmRest={};this.detailedPalmRest={};this.wristMetrics={Left:0,Right:0};this.pitchBias=0;this.stanceMetrics={width:null,pitch:0};this.kneeNormals={};this.finalFilters=new Map();this.motionStrength=.65;this.standBlend=null;this.floorImage=null;this.floorScale=0;this.contact={Left:{},Right:{}};this.footLockStrength=0;this.segmentLengths=Array(segments.length).fill(null);this.jointHeld=new Map();this.bodyOrientation=null;this.bodyUp=null;this.turnAxis=null;this.footNeutral={};this.lowerMetrics={Left:{quality:0},Right:{quality:0},yaw:0,turn:0,quality:0};this.previousYaw=null;this.turn=0;
   this.headNeutral=Q();this.headNeutralValid=false;this.headMetrics={quality:0,method:'—',yaw:0,pitch:0,roll:0};
   this.byBone=new Map(Object.entries(map).filter(([,b])=>b).map(([r,b])=>[b,r]));
   this.axes=new Map();for(const [role,b] of Object.entries(map)){if(!b)continue;const r=this.rest.get(b);let child=map[primary[role]];
     // Many exported Mixamo rigs omit terminal bones; infer directions from finger children or the preceding segment.
     if(!child&&role.endsWith('Hand'))child=map[role]&&this.bones.find(x=>x.name===role+'Middle4')||b.children.find(x=>x.isBone&&/middle|index/i.test(x.name));
     let axis=child?this.rest.get(child)?.wp.clone().sub(r.wp):null;
     if(!axis||axis.lengthSq()<1e-10){const prev=b.parent&&this.rest.get(b.parent);if(prev&&(/Hand$|Head$|ToeBase$/.test(role)))axis=r.wp.clone().sub(prev.wp);}
     if(axis&&axis.lengthSq()>1e-10)this.axes.set(role,axis.normalize().applyQuaternion(r.wq.clone().invert()));
   }
   // Palm rest frame (across = thumb side, forward = fingers), matching the anatomical axes measured by the trackers.
   for(const side of ['Left','Right']){const q=palmRestFrame(root,this.bones,this.rest,map,side);if(q){this.palmRest[side]=q;this.detailedPalmRest[side]=q.clone();}}
   this.resetTracking();this.reset();
   // Untracked legs fall back to a natural shoulder-width stance instead of the narrow bind pose.
   this.neutralStance();this.neutral=this.snapshot();this.reset();
 }
 reset(){for(const b of this.bones){const r=this.rest.get(b);b.quaternion.copy(r.q);b.position.copy(r.p);}this.root.updateMatrixWorld(true);}
 resetTracking(keepPose=false){this.filtered=null;this.velocity=null;this.valid=null;this.last=keepPose?this.snapshot():null;this.reacquire=keepPose ? .25 : 0;this.previousYaw=null;this.jointHeld.clear();this.bodyOrientation=null;this.bodyUp=null;this.turnAxis=null;this.palmSeen={};this.contact={Left:{},Right:{}};this.kneeNormals={};this.finalFilters.clear();this.standBlend=null;}
 calibrate(world){
   const m=this.map;if(!m.LeftUpLeg||!m.RightUpLeg)throw Error('Hüftknochen fehlen.');
   const p=world.map(a=>v(a.x,-a.y,-a.z));const measured=p[23].clone().sub(p[24]),shoulders=p[11].clone().sub(p[12]);
   measured.y=0;shoulders.y=0;
   const rest=this.rest.get(m.LeftUpLeg).wp.clone().sub(this.rest.get(m.RightUpLeg).wp);rest.y=0;
   if(measured.lengthSq()<.002||shoulders.lengthSq()<.002||rest.lengthSq()<.0001)throw Error('Für Kalibrierung frontal und aufrecht stehen.');
   measured.normalize();shoulders.normalize();if(measured.dot(shoulders)<.65)throw Error('Schultern und Hüfte frontal ausrichten.');
   measured.add(shoulders).normalize();this.calibrationPose=neutralPoseKind(p);this.yaw.setFromUnitVectors(measured,rest.normalize());
   const corrected=p.map(x=>x.applyQuaternion(this.yaw));
   const chestRight=corrected[11].clone().sub(corrected[12]),hipRight=corrected[23].clone().sub(corrected[24]),rawUp=mid(corrected[11],corrected[12]).sub(mid(corrected[23],corrected[24]));
   this.pitchBias=T.MathUtils.clamp(torsoPitch(rawUp,hipRight),-.35,.35);const neutralUp=correctedTorsoUp(rawUp,hipRight,this.pitchBias,this.uprightStrength);
   const chest=basis(chestRight,neutralUp);
   const face=headOrientation(corrected,world.map(x=>Math.min(x.visibility??1,x.presence??1)),.45);
   if(chest&&face){this.headNeutral.copy(chest).invert().multiply(face.q);this.headNeutralValid=true;}
   const pelvis=basis(hipRight,neutralUp);
   if(pelvis)for(const [side,i] of [['Left',0],['Right',1]]){
     if([27+i,29+i,31+i].every(j=>(world[j].visibility??1)>=.55)){
       const foot=footOrientation(corrected[27+i],corrected[29+i],corrected[31+i]);
       if(foot)this.footNeutral[side]=pelvis.clone().invert().multiply(foot);
     }
   }
   this.turn=0;this.segmentLengths=Array(segments.length).fill(null);constrainConfidence(corrected,world.map(x=>Math.min(x.visibility??1,x.presence??1)),this.segmentLengths,.55);this.resetTracking(true);
 }
 calibrateFloor(landmarks){
   if(!landmarks||[0,23,24,29,30,31,32].some(i=>Math.min(landmarks[i]?.visibility??0,landmarks[i]?.presence??1)<.7))return false;
   const ground=(landmarks[29].y+landmarks[30].y+landmarks[31].y+landmarks[32].y)/4,scale=ground-landmarks[0].y;
   if(!Number.isFinite(scale)||scale<.15||scale>1.1)return false;
   this.floorImage=ground;this.floorScale=scale;this.contact={Left:{},Right:{}};return true;
 }
 correctStance(p,conf,threshold,force=false,dt=1/30){
   const strength=T.MathUtils.clamp(this.stanceStrength,0,1),left=this.map.LeftUpLeg,right=this.map.RightUpLeg;
   if(!strength||!left||!right||Math.min(conf[23],conf[24])<threshold)return;
   const sourceHip=mid(p[23],p[24]),avatarHip=mid(left.getWorldPosition(v()),right.getWorldPosition(v()));
   const lateral=left.getWorldPosition(v()).sub(right.getWorldPosition(v()));lateral.y=0;const hipWidth=lateral.length();if(hipWidth<.001)return;lateral.normalize();const forward=lateral.clone().cross(v(0,1,0)).normalize();
   const measuredStand=force?1:([23,24,25,26,27,28].every(i=>conf[i]>=threshold)?standingFactor(p[23],p[24],p[25],p[26],p[27],p[28]):0);
   // Release standing constraints quickly on a real step; engage more gradually.
   this.standBlend=force||this.standBlend===null?measuredStand:T.MathUtils.lerp(this.standBlend,measuredStand,1-Math.exp(-dt*(measuredStand<this.standBlend?22:7)));
   const stand=Math.min(this.standBlend,measuredStand+.12);this.stanceMetrics.standing=stand;
   const targetWidth=hipWidth*this.minStance;
   const restLateral=this.rest.get(left).wp.clone().sub(this.rest.get(right).wp).normalize();
   const aim=(bone,child,from,to,across)=>{
     if(from.lengthSq()<1e-10||to.lengthSq()<1e-10)return;
     const r=this.rest.get(bone),end=this.rest.get(child),world=r&&end?segmentOrientation(end.wp.clone().sub(r.wp),restLateral,to,across,r.wq):null;
     const target=world||Q().setFromUnitVectors(from.normalize(),to.normalize()).multiply(bone.getWorldQuaternion(Q()));
     bone.quaternion.copy((bone.parent?.getWorldQuaternion(Q())||Q()).invert().multiply(target)).normalize();
     bone.updateWorldMatrix(false,true);
   };
   for(const [side,i] of [['Left',0],['Right',1]]){
     if(Math.min(conf[23+i],conf[25+i],conf[27+i])<threshold)continue;
     const hip=this.map[side+'UpLeg'],knee=this.map[side+'Leg'],foot=this.map[side+'Foot'];if(!hip||!knee||!foot)continue;
     const h=hip.getWorldPosition(v()),k=knee.getWorldPosition(v()),a=foot.getWorldPosition(v()),fq=foot.getWorldQuaternion(Q());
     const human=p[23+i].distanceTo(p[25+i])+p[25+i].distanceTo(p[27+i]),avatar=h.distanceTo(k)+k.distanceTo(a);
     const measured=measuredLegTarget(p[23+i],p[25+i],p[27+i],h,h.distanceTo(k),k.distanceTo(a));
     if(!measured)continue;
     const target=a.clone().lerp(measured,strength);
     const reachGoal=Math.min(measured.distanceTo(h),avatar*.996);
     // Pelvis-relative stance width: the person's ankle offset from the pelvis centre, scaled by leg length.
     // Mapping each ankle from its own hip joint narrows the stance, because tracked hip joints sit wider apart than rig hips.
     const sourceLateral=p[23].clone().sub(p[24]);sourceLateral.y=0;
     if(sourceLateral.lengthSq()>1e-6&&human>.05){sourceLateral.normalize();const want=p[27+i].clone().sub(sourceHip).dot(sourceLateral)*avatar/human,have=target.clone().sub(avatarHip).dot(lateral);target.addScaledVector(lateral,(want-have)*strength*.85);}
     if(stand>0){const sign=i?-1:1,offset=target.clone().sub(avatarHip).dot(lateral)*sign;const correction=Math.max(0,targetWidth*.5-offset)*stand*strength;target.addScaledVector(lateral,sign*correction);}
     // In-place animation keeps the pelvis height: while standing, a foot that carries weight stays on the floor; lifted feet and squats keep the measured knee bend.
     if(target.y<h.y-avatar*.3){const other=p[28-i],lowest=Math.min(p[27+i].y,other.y),grounded=conf[28-i]>=threshold?1-T.MathUtils.smoothstep((p[27+i].y-lowest)/Math.max(.05,human),.035,.11):1;
       const floor=this.rest.get(foot).wp.y,dx=target.x-h.x,dz=target.z-h.z;const bend=h.y-Math.sqrt(Math.max(0,reachGoal*reachGoal-dx*dx-dz*dz));
       target.y=T.MathUtils.lerp(target.y,T.MathUtils.lerp(bend,Math.max(floor,h.y-avatar*.996),grounded*stand),strength);}
     const observedPole=p[25+i].clone().sub(p[23+i]);const direction=p[27+i].clone().sub(p[23+i]).normalize();observedPole.addScaledVector(direction,-observedPole.dot(direction));
     let pole=observedPole.lengthSq()<1e-6?forward.clone():observedPole.normalize().lerp(forward,stand*stand).normalize();
     if(stand>.45&&pole.dot(forward)<.15)pole.lerp(forward,.85).normalize();
     const sol=solveLegIK(h,k,a,target,pole);if(!sol)continue;
     const across=anatomicalKneeAcross(h,sol.knee,sol.ankle,lateral,stand);
     aim(hip,knee,k.clone().sub(h),sol.knee.clone().sub(h),across);
     const k2=knee.getWorldPosition(v());aim(knee,foot,foot.getWorldPosition(v()).sub(k2),sol.ankle.clone().sub(k2),across);
     foot.quaternion.copy((foot.parent?.getWorldQuaternion(Q())||Q()).invert().multiply(fq)).normalize();foot.updateWorldMatrix(false,true);
   }
   if(this.map.LeftFoot&&this.map.RightFoot)this.stanceMetrics.width=this.map.LeftFoot.getWorldPosition(v()).distanceTo(this.map.RightFoot.getWorldPosition(v()));
 }
 neutralStance(){const p=Array.from({length:33},()=>v()),c=Array(33).fill(1);for(const [side,i] of [['Left',0],['Right',1]])for(const [role,id] of [['UpLeg',23],['Leg',25],['Foot',27]]){const b=this.map[side+role];if(!b)return;p[id+i].copy(b.getWorldPosition(v()));}this.correctStance(p,c,.5,true);this.root.updateMatrixWorld(true);}
 stabilizeFeet(landmarks,dt){
   const strength=T.MathUtils.clamp(this.footLockStrength,0,1);
   for(const [side,i] of [['Left',0],['Right',1]]){
     const s=this.contact[side],heel=landmarks[29+i],toe=landmarks[31+i];
     const hip=this.map[side+'UpLeg'],knee=this.map[side+'Leg'],foot=this.map[side+'Foot'];
     if(!strength||!hip||!knee||!foot||this.floorImage===null){s.locked=false;s.anchor=null;continue;}
     const q=Math.min(...[23+i,25+i,27+i,29+i,31+i].map(j=>Math.min(landmarks[j]?.visibility??0,landmarks[j]?.presence??1)));
     const point=heel&&toe?{x:(heel.x+toe.x)/2,y:(heel.y+toe.y)/2}:null;
     const flat=heel&&toe&&Math.abs(heel.y-toe.y)<this.floorScale*.07;
     const locked=updateFootContact(s,flat?point:null,q,this.floorImage,this.floorScale,dt);
     if(!locked){s.anchor=null;continue;}
     const h=hip.getWorldPosition(v()),k=knee.getWorldPosition(v()),a=foot.getWorldPosition(v()),fq=foot.getWorldQuaternion(Q());
     if(!s.anchor){s.anchor=a.clone();s.blend=0;}
     s.blend=Math.min(1,(s.blend||0)+dt*7);
     // A stationary ankle is anchored only while the image supports a contact.
     // Release unreachable anchors rather than forcing a distorted stride.
     if(a.distanceTo(s.anchor)>(h.distanceTo(k)+k.distanceTo(a))*.22){s.anchor=null;s.locked=false;s.time=0;continue;}
     const target=a.clone().lerp(s.anchor,strength*s.blend),sol=solveLegIK(h,k,a,target);
     if(!sol)continue;
     const aim=(bone,from,to)=>{
       if(from.lengthSq()<1e-10||to.lengthSq()<1e-10)return;
       const world=Q().setFromUnitVectors(from.normalize(),to.normalize()).multiply(bone.getWorldQuaternion(Q()));
       bone.quaternion.copy((bone.parent?.getWorldQuaternion(Q())||Q()).invert().multiply(world)).normalize();
       bone.updateWorldMatrix(false,true);
     };
     aim(hip,k.clone().sub(h),sol.knee.clone().sub(h));
     const k2=knee.getWorldPosition(v()),a2=foot.getWorldPosition(v());
     aim(knee,a2.sub(k2),sol.ankle.clone().sub(k2));
     foot.quaternion.copy((foot.parent?.getWorldQuaternion(Q())||Q()).invert().multiply(fq)).normalize();
     foot.updateWorldMatrix(false,true);
   }
 }
  targets(world,landmarks,smoothing,dt,threshold){const raw=world.map(a=>v(a.x,-a.y,-a.z));const points=refineLowerBody(raw,landmarks,this.imageAspect,this.lowerImageWeight,Math.max(.45,threshold-.05)).map(p=>p.applyQuaternion(this.yaw));const checked=constrainConfidence(points,landmarks.map((a,i)=>landmarkConfidence(a,i)),this.segmentLengths,threshold);const conf=checked.confidence;this.rejectedLandmarks=checked.rejected;
 if(!this.filtered){this.filtered=points.map(p=>p.clone());this.velocity=points.map(()=>v());this.valid=conf.map(c=>c>=threshold);}
 for(let i=0;i<points.length;i++){
   const lower=i>=23,baseThreshold=lower?Math.max(.42,threshold-.08):threshold;
   const limit=this.valid[i]?Math.max(.25,baseThreshold-.12):baseThreshold;
   if(conf[i]<limit){this.valid[i]=false;conf[i]=0;this.velocity[i].multiplyScalar(.5);continue;}
   const p=this.filtered[i], delta=points[i].clone().sub(p), speed=delta.length()/dt;
   // Adaptive low-pass: faster motion raises bandwidth; low confidence reduces it.
   this.velocity[i].lerp(delta.clone().multiplyScalar(1/dt),1-Math.exp(-dt*12));
   const base=1.2+Math.pow(1-smoothing,2)*16+(lower?2.5:0), cutoff=base+Math.min(30,this.velocity[i].length()*3.5);
   const alpha=(1-Math.exp(-2*Math.PI*cutoff*dt))*(.45+.55*conf[i]);
   // Reject isolated, implausibly large jumps, but allow recovery after occlusion.
   if(this.valid[i]&&speed>18&&conf[i]<.85){this.valid[i]=false;conf[i]=0;continue;}
   p.addScaledVector(delta,this.valid[i]?alpha:Math.min(.8,alpha+.2));this.valid[i]=true;
 }
 const p=this.filtered,hip=mid(p[23],p[24]),chest=mid(p[11],p[12]),head=mid(p[7],p[8]),up=chest.clone().sub(hip),out={},c={};function put(n,a,ids){out[n]=a;c[n]=Math.min(...ids.map(i=>conf[i]));}put('Hips',hip,[23,24]);for(const [n,t] of [['Spine',.30],['Spine1',.60],['Spine2',.90]])put(n,hip.clone().addScaledVector(up,t),core);put('Neck',chest.clone().lerp(head,.40),[11,12,7,8]);put('Head',head,[7,8]);put('HeadTop_End',head.clone().add(head.clone().sub(chest).normalize().multiplyScalar(.15)),[7,8,11,12]);const ids={Left:[11,13,15,19,23,25,27,31,29],Right:[12,14,16,20,24,26,28,32,30]};for(const [s,i] of Object.entries(ids)){const [sh,el,wr,fi,h,k,a,t,heel]=i.map(x=>p[x]);const pinky=s==='Left'?17:18;const palm=mid(fi,p[pinky]);for(const [r,x,ix] of [['Shoulder',chest.clone().lerp(sh,.45),[11,12]],['Arm',sh,[i[0]]],['ForeArm',el,[i[1]]],['Hand',wr,[i[2]]],['HandEnd',palm,[i[3],pinky]],['UpLeg',h,[i[4]]],['Leg',k,[i[5]]],['Foot',a,[i[6]]],['ToeBase',t,[i[7],i[8]]],['Toe_End',t.clone().add(t.clone().sub(heel).normalize().multiplyScalar(.08)),[i[7],i[8]]]])put(s+r,x,ix);}
 return {out,c,p,conf};}

 pose(world,landmarks,threshold=.55,smoothing=.55,dt=1/30){
   dt=T.MathUtils.clamp(dt,1/120,.20);this.palmClock+=dt;const {out:t,c,p,conf}=this.targets(world,landmarks,smoothing,dt,threshold);
   const previous=this.last||this.neutral||this.bones.map(b=>this.rest.get(b).q.toArray());
   this.apply(previous);const metrics={solved:0,held:0,mapped:0},handSolved={};const hipRight=t.LeftUpLeg.clone().sub(t.RightUpLeg),chestRight=t.LeftArm.clone().sub(t.RightArm),bodyUp=t.Spine2.clone().sub(t.Hips);
   let hipsQ=Math.min(conf[23],conf[24]),chestQ=Math.min(conf[11],conf[12]);const coreLimit=Math.max(.35,threshold-.08);
   const raw=world.map(a=>v(a.x,-a.y,-a.z).applyQuaternion(this.yaw)),turn=turningAxes(raw,landmarks,this.turnAxis,dt);
   // Recover yaw directly from 3D torso evidence, rather than lagging filtered wrist/leg points.
   if(turn){this.turnAxis=turn;const blend=turn.agreeing?.85:.65;hipRight.lerp(turn.hip.clone().multiplyScalar(Math.max(.10,hipRight.length())),blend);chestRight.lerp(turn.chest.clone().multiplyScalar(Math.max(.15,chestRight.length())),blend);if(turn.agreeing){hipsQ=Math.max(hipsQ,turn.quality);chestQ=Math.max(chestQ,turn.quality);}else if(Math.max(hipsQ,chestQ)<coreLimit&&turn.quality>=.35){hipsQ=chestQ=Math.max(coreLimit+.04,turn.quality);}}
   else if(this.turnAxis&&Math.max(hipsQ,chestQ)<coreLimit){hipRight.copy(this.turnAxis.hip);chestRight.copy(this.turnAxis.chest);}
   if(hipsQ>=coreLimit&&chestQ>=coreLimit&&bodyUp.lengthSq()>.002)this.bodyUp=bodyUp.clone().normalize();
   const stableUp=(this.bodyUp||bodyUp).clone(),upAxis=hipsQ>=coreLimit?hipRight:chestRight;
   if(stableUp.y<.10){stableUp.y=Math.max(.10,stableUp.y);stableUp.normalize();}
   const fixedUp=correctedTorsoUp(stableUp,upAxis,this.pitchBias,this.uprightStrength);
   this.stanceMetrics.pitch=T.MathUtils.radToDeg(torsoPitch(fixedUp,upAxis));
   let hipsFrame=hipsQ>=coreLimit?basis(hipRight,pelvisUp(fixedUp,hipRight)):null,chestFrame=chestQ>=coreLimit?basis(chestRight,fixedUp):null;
   // Preserve the measured torso twist if only one torso pair remains visible.
   if(hipsFrame&&chestFrame)this.bodyOrientation={hip:hipsFrame.clone(),chest:chestFrame.clone()};
   else if(this.bodyOrientation){
     const old=this.bodyOrientation;
     if(hipsFrame&&!chestFrame)chestFrame=hipsFrame.clone().multiply(old.hip.clone().invert().multiply(old.chest));
     else if(chestFrame&&!hipsFrame)hipsFrame=chestFrame.clone().multiply(old.chest.clone().invert().multiply(old.hip));
   }
   metrics.partialTorso=hipsQ<coreLimit||chestQ<coreLimit;metrics.rejected=this.rejectedLandmarks||0;
   const leftHip=this.map.LeftUpLeg,rightHip=this.map.RightUpLeg,leftArm=this.map.LeftArm,rightArm=this.map.RightArm;
   const restRight=(a,b)=>a&&b?this.rest.get(a).wp.clone().sub(this.rest.get(b).wp):null;
   const restHipRight=restRight(leftHip,rightHip),restChestRight=restRight(leftArm,rightArm);
   const restUp=this.map.Hips&&this.map.Spine2?this.rest.get(this.map.Spine2).wp.clone().sub(this.rest.get(this.map.Hips).wp):null;
   const restHips=restHipRight&&restUp?basis(restHipRight,restUp):null,restChest=restChestRight&&restUp?basis(restChestRight,restUp):null;
   const deltaHip=hipsFrame&&restHips?hipsFrame.clone().multiply(restHips.clone().invert()):null;
   const deltaChest=chestFrame&&restChest?chestFrame.clone().multiply(restChest.clone().invert()):null;
   const lower={};
   const hipQuality=Math.min(conf[23],conf[24]),chestQuality=Math.min(conf[11],conf[12]),limit=Math.max(.35,threshold-.08);
   if(deltaHip&&Math.max(hipQuality,chestQuality)>=limit){
     const fwd=v(0,0,1).applyQuaternion(deltaHip),yaw=Math.atan2(fwd.x,fwd.z);
     if(this.previousYaw!==null)this.turn+=Math.atan2(Math.sin(yaw-this.previousYaw),Math.cos(yaw-this.previousYaw));
     this.previousYaw=yaw;this.lowerMetrics.yaw=T.MathUtils.radToDeg(yaw);this.lowerMetrics.turn=T.MathUtils.radToDeg(this.turn);this.lowerMetrics.quality=Math.max(hipQuality,chestQuality)*(metrics.partialTorso?.7:1);
   }else this.lowerMetrics.quality=0;
   for(const [side,i] of [['Left',0],['Right',1]]){
     const h=p[23+i],k=p[25+i],a=p[27+i],heel=p[29+i],toe=p[31+i],fq=Math.min(conf[27+i],conf[29+i],conf[31+i]),lq=Math.min(conf[23+i],conf[25+i],conf[27+i]);
     const foot=fq>=limit?footOrientation(a,heel,toe):null;
     const footBone=this.map[side+'Foot'],toeBone=this.map[side+'ToeBase'],shinBone=this.map[side+'Leg'],thighBone=this.map[side+'UpLeg'];
     let footWorld=null;
     if(foot&&footBone&&hipsFrame&&restHips&&hipQuality>=limit){
       const r=this.rest.get(footBone);
       // Calibration cancels individual shoe/ankle geometry without changing the original bind pose.
       const relative=hipsFrame.clone().invert().multiply(foot);
       const neutral=this.footNeutral[side];
       if(neutral)footWorld=hipsFrame.clone().multiply(relative).multiply(neutral.clone().invert()).multiply(restHips.clone().invert()).multiply(r.wq);
       else if(toeBone){
         const forward=this.rest.get(toeBone).wp.clone().sub(r.wp),up=restUp?.clone()||v(0,1,0);
         const restFoot=basis(up.clone().cross(forward),up.clone().addScaledVector(forward.clone().normalize(),-up.dot(forward.clone().normalize())));
         if(restFoot)footWorld=foot.clone().multiply(restFoot.invert()).multiply(r.wq);
       }
     }
     let plane=lq>=limit?legPlane(h,k,a):null,restPlane=null;
     if(plane&&thighBone&&shinBone&&footBone){
       restPlane=legPlane(this.rest.get(thighBone).wp,this.rest.get(shinBone).wp,this.rest.get(footBone).wp);
       // A near-straight rest leg has no reliable bending plane; use the rest pelvis lateral axis.
       if(!restPlane&&restHipRight)restPlane=restHipRight.clone().normalize();
       // Choose plane sign using hip orientation so knee roll cannot flip 180 degrees.
       if(restPlane&&deltaHip&&plane.dot(restPlane.clone().applyQuaternion(deltaHip))<0)plane.negate();
       if(this.kneeNormals[side]){if(plane.dot(this.kneeNormals[side])<0)plane.negate();plane=this.kneeNormals[side].clone().lerp(plane,Math.min(1,dt*14)).normalize();}this.kneeNormals[side]=plane.clone();
     }
     const bend=k.clone().sub(h).angleTo(a.clone().sub(k));
     // Heel/toe not usable (out of frame, low light): keep the foot flat on the floor, turned with the pelvis, instead of inheriting the shin swing.
     let flatFoot=false;if(!footWorld&&footBone&&deltaHip){const f=v(0,0,1).applyQuaternion(deltaHip);f.y=0;if(f.lengthSq()>1e-6){footWorld=Q().setFromAxisAngle(v(0,1,0),Math.atan2(f.x,f.z)).multiply(this.rest.get(footBone).wq);flatFoot=true;}}
     lower[side]={footWorld,fq:flatFoot?Math.max(fq,.6):fq,lq,plane,restPlane,flatFoot};
     this.lowerMetrics[side]={quality:footWorld?fq:0,legQuality:lq,knee:lq>=limit?T.MathUtils.radToDeg(bend):null};
   }
   const head=headOrientation(p,conf,Math.max(.35,threshold-.08));
   let deltaHead=null,headQuality=0;
   if(head&&chestFrame&&restChest){
     // Store the neutral face relative to the chest, not to the camera.
     const relative=chestFrame.clone().invert().multiply(head.q).multiply(this.headNeutral.clone().invert());
     const e=new T.Euler().setFromQuaternion(relative,'YXZ');
     e.x=T.MathUtils.clamp(e.x,-.96,.96);e.y=T.MathUtils.clamp(e.y,-1.48,1.48);e.z=T.MathUtils.clamp(e.z,-.79,.79);
     deltaHead=chestFrame.clone().multiply(Q().setFromEuler(e)).multiply(restChest.clone().invert());
     headQuality=head.quality;
     this.headMetrics={quality:headQuality,method:head.method,yaw:T.MathUtils.radToDeg(e.y),pitch:T.MathUtils.radToDeg(e.x),roll:T.MathUtils.radToDeg(e.z)};
   }else this.headMetrics={...this.headMetrics,quality:0,method:'HOLD'};

   for(let i=0;i<this.bones.length;i++){
     const b=this.bones[i],role=this.byBone.get(b),r=this.rest.get(b),next=primary[role],axis=this.axes.get(role);
     if(!role||!next)continue;metrics.mapped++;
     const pq=b.parent?.getWorldQuaternion(Q())||Q(),old=Q().fromArray(previous[i]);
     let desired=null,quality=Math.min(c[role]??0,c[next]??0);
     if(deltaHip&&deltaChest&&['Hips','Spine','Spine1','Spine2'].includes(role)){
       const amount={Hips:0,Spine:.30,Spine1:.65,Spine2:1}[role];
       desired=pq.clone().invert().multiply(deltaHip.clone().slerp(deltaChest,amount)).multiply(r.wq);
       quality=metrics.partialTorso?Math.max(hipsQ,chestQ)*.85:Math.min(hipsQ,chestQ);
     }
     const side=role.startsWith('Left')?'Left':role.startsWith('Right')?'Right':null,leg=side?lower[side]:null;
     if(side&&/Hand$/.test(role)&&this.palmRest[side]){
       const j=side==='Left'?0:1,confidence=Math.min(conf[15+j],conf[17+j],conf[19+j]);this.wristMetrics[side]=confidence;
       let detail=detailedPalm(this.detailedHands[side],this.yaw);const seen=this.palmSeen[side];
       // The hand model occasionally confuses palm and back of the hand; ignore sudden flips unless they persist.
       if(detail&&seen&&this.palmClock-seen.t<.20&&detail.angleTo(seen.q)>2.2){if(seen.pending&&seen.pending.angleTo(detail)<.65){seen.pending=null;}else{seen.pending=detail.clone();detail=null;}}if(detail)this.palmSeen[side]={q:detail.clone(),t:this.palmClock};
       else if(seen&&this.palmClock-seen.t<.12&&conf[15+j]>=.35){detail=seen.q.clone();}
       const frame=detail||(confidence>=Math.max(.42,threshold-.07)?palmFrame(p[15+j],p[19+j],p[17+j],conf[21+j]>=threshold?p[21+j]:null):null);if(detail)this.wristMetrics[side]=1;
       if(frame){handSolved[side]=true;const target=frame.multiply(this.palmRest[side].clone().invert()).multiply(r.wq);desired=pq.clone().invert().multiply(target);quality=detail?Math.max(.82,confidence):confidence;const inherited=pq.clone().multiply(old);const dir=mid(p[19+j],p[17+j]).sub(p[15+j]).normalize();if(!detail&&axis&&dir.lengthSq()>.5){const aligned=Q().setFromUnitVectors(axis.clone().applyQuaternion(inherited).normalize(),dir).multiply(inherited);desired=pq.clone().invert().multiply(aligned.slerp(target,this.wristStrength));}}
     }
     if(leg&&/Foot$/.test(role)&&leg.footWorld){desired=pq.clone().invert().multiply(leg.footWorld);quality=leg.fq;}
     // The pose model measures one toe landmark, not individual toe joints.
     // Keep the toe joint's rest rotation; foot rotation carries the whole shoe.
     if(leg&&/ToeBase$/.test(role)){desired=r.q.clone();quality=leg.fq;}
     if(role==='Head'||role==='Neck'){
       if(deltaHead&&headQuality>=Math.max(.35,threshold-.08)){
         const d=role==='Neck'&&deltaChest?deltaChest.clone().slerp(deltaHead,.30):deltaHead;
         desired=pq.clone().invert().multiply(d).multiply(r.wq);quality=headQuality;
       }
       // Keep the last local head/neck orientation if the face is obscured.
     }
     if(role!=='Head'&&role!=='Neck'&&!(leg&&/Foot$/.test(role)&&leg.fq<limit)&&!(/Hand$/.test(role)&&this.palmRest[side]&&this.wristMetrics[side]<Math.max(.42,threshold-.07))&&!desired&&axis&&t[next]&&t[role]){
       const d=t[next].clone().sub(t[role]);if(d.lengthSq()>1e-7){
         d.normalize();
         // Start from the preceding local pose, rather than a rest-axis flip every frame.
         const inherited=pq.clone().multiply(old),current=axis.clone().applyQuaternion(inherited).normalize();
         const aligned=Q().setFromUnitVectors(current,d).multiply(inherited);
         // Anchor unconstrained twist softly to the rest orientation to avoid accumulated roll drift.
         const neutral=pq.clone().multiply(r.q),neutralDir=axis.clone().applyQuaternion(neutral).normalize();
         const stable=Q().setFromUnitVectors(neutralDir,d).multiply(neutral);
         aligned.slerp(stable,1-Math.exp(-dt*1.5));
         // Measured palm/foot planes constrain axial roll where the landmarks are reliable.
         const isLeft=role.startsWith('Left'),sideIndex=isLeft?0:1;
         let across=null,restAcross=null,rollQuality=0;
         if(/Hand$/.test(role)){
           const ii=19+sideIndex,pi=17+sideIndex;across=p[ii].clone().sub(p[pi]);rollQuality=Math.min(conf[ii],conf[pi],quality);
           // Use the rest finger spread if present, otherwise don't invent wrist roll.
           const index=b.children.find(x=>x.isBone&&/index/i.test(x.name)),pinky=b.children.find(x=>x.isBone&&/pinky|little/i.test(x.name));
           if(index&&pinky&&this.rest.has(index)&&this.rest.has(pinky))restAcross=this.rest.get(index).wp.clone().sub(this.rest.get(pinky).wp).applyQuaternion(r.wq.clone().invert());
         }else if(/Foot$/.test(role)){
           const heel=p[29+sideIndex],ankle=p[27+sideIndex];across=ankle.clone().sub(heel);rollQuality=Math.min(conf[29+sideIndex],conf[27+sideIndex],quality);
           if(restUp)restAcross=restUp.clone().applyQuaternion(r.wq.clone().invert());
         }
         if(leg&&/^(Left|Right)(UpLeg|Leg)$/.test(role)&&leg.plane&&leg.restPlane&&this.stanceStrength<.01){
           across=leg.plane.clone();restAcross=leg.restPlane.clone().applyQuaternion(r.wq.clone().invert());rollQuality=leg.lq;
         }
         if(across&&restAcross&&rollQuality>=threshold){
           const from=restAcross.applyQuaternion(aligned);from.addScaledVector(d,-from.dot(d));across.addScaledVector(d,-across.dot(d));
           if(from.lengthSq()>1e-6&&across.lengthSq()>1e-6){from.normalize();across.normalize();const angle=Math.atan2(d.dot(from.clone().cross(across)),T.MathUtils.clamp(from.dot(across),-1,1));aligned.premultiply(Q().setFromAxisAngle(d,T.MathUtils.clamp(angle,-1.2,1.2)*.65));}
         }
         desired=pq.clone().invert().multiply(aligned);
       }
     }
     if(desired&&quality>=Math.max(.25,threshold-(leg&&/UpLeg$|Leg$/.test(role)?.14:.08))){
       const angle=old.angleTo(desired.normalize()),speed=angle/dt,cutoff=1.6+(1-smoothing)*8+Math.min(17,speed*.85);
       const gain=(1-Math.exp(-dt*cutoff*2*Math.PI))*(.5+.5*quality);
       const held=this.jointHeld.get(b)||0, recovering=held>0?Math.max(0,held-dt):0;this.jointHeld.set(b,recovering);
       const maxStep=(this.reacquire>0||recovering>0?10:28)*dt;
       b.quaternion.copy(old.slerp(desired,Math.min(1,gain,maxStep/Math.max(angle,1e-6)))).normalize();metrics.solved++;
     }else{b.quaternion.copy(old);this.jointHeld.set(b,.18);metrics.held++;}
     b.updateWorldMatrix(false,false);
   }
   this.root.updateMatrixWorld(true);
   // A leg without usable landmarks (out of frame, hidden behind a desk) relaxes into the natural neutral stance instead of freezing.
   if(this.neutral)for(const [side,i] of [['Left',0],['Right',1]]){if(Math.min(conf[23+i],conf[25+i],conf[27+i])>=Math.max(.25,threshold-.14))continue;const k=1-Math.exp(-dt*2.5);
     for(const r of ['UpLeg','Leg','Foot','ToeBase']){const b=this.map[side+r],idx=b?this.bones.indexOf(b):-1;if(idx>=0)b.quaternion.slerp(Q().fromArray(this.neutral[idx]),k).normalize();}}
   this.root.updateMatrixWorld(true);
   // Remove accumulated forearm roll, then give the forearm a fixed share of the measured palm roll (less candy-wrap twisting at the wrist).
   for(const side of ['Left','Right']){const fa=this.map[side+'ForeArm'],hd=this.map[side+'Hand'],axis=this.axes.get(side+'ForeArm');if(!handSolved[side]||!fa||!hd||!axis||!(this.forearmTwist>0))continue;
     const hw=hd.getWorldQuaternion(Q()),pw=fa.parent?.getWorldQuaternion(Q())||Q(),neutral=pw.clone().multiply(this.rest.get(fa).q),dir=axis.clone().applyQuaternion(fa.getWorldQuaternion(Q())).normalize();
     const stable=Q().setFromUnitVectors(axis.clone().applyQuaternion(neutral).normalize(),dir).multiply(neutral);
     fa.quaternion.copy(pw.invert().multiply(stable)).normalize();fa.updateWorldMatrix(false,false);hd.quaternion.copy(fa.getWorldQuaternion(Q()).invert().multiply(hw)).normalize();hd.updateWorldMatrix(false,true);
     this.wristMetrics[side+'Twist']=T.MathUtils.radToDeg(shareForearmTwist(fa,hd,axis,this.rest.get(hd).q,this.forearmTwist));}
   this.root.updateMatrixWorld(true);
   this.correctStance(p,conf,Math.max(.45,threshold-.08),false,dt);this.stabilizeFeet(landmarks,dt);
   for(const side of ['Left','Right']){const hand=this.map[side+'Hand'],axis=this.axes.get(side+'ForeArm');if(hand&&axis)hand.quaternion.copy(limitWrist(hand.quaternion,this.rest.get(hand).q,axis));}
   // Filter the actual exported rotations after all IK corrections, not just the input pose.
   for(let i=0;i<this.bones.length;i++){const b=this.bones[i],role=this.byBone.get(b);if(!role)continue;const state=this.finalFilters.get(b)||{};const old=Q().fromArray(previous[i]);const strength=this.motionStrength*(/Hand$/.test(role)?.65:/Hips|Spine/.test(role)?.55:.85);const next=filterRotation(old,b.quaternion,state,dt,strength);const cap=/Hand$/.test(role)?9:/Hips|Spine/.test(role)?8:/Foot$|Leg$/.test(role)?12:16;const angle=old.angleTo(next);b.quaternion.copy(old.slerp(next,Math.min(1,cap*dt/Math.max(angle,1e-8)))).normalize();this.finalFilters.set(b,state);}
   this.root.updateMatrixWorld(true);
   this.reacquire=Math.max(0,this.reacquire-dt);this.metrics=metrics;this.last=this.snapshot();return this.last;
 }
 snapshot(){return this.bones.map(b=>b.quaternion.toArray());}
 apply(q){this.bones.forEach((b,i)=>{if(q[i])b.quaternion.fromArray(q[i]).normalize()});this.root.updateMatrixWorld(true);}
 names(){return this.bones.map(b=>b.name);}
}
export function mixFrame(a,b,t){return a.map((q,i)=>Q().fromArray(q).slerp(Q().fromArray(b[i]),t).toArray());}
export function averageFrames(frames,window){const half=Math.floor(window/2);return frames.map((f,i)=>{let q=frames[Math.max(0,i-half)].q,n=1;for(let j=Math.max(0,i-half)+1;j<=Math.min(frames.length-1,i+half);j++)q=mixFrame(q,frames[j].q,1/++n);return {...f,q};});}

// Extracted from Kreiskicker Gold 0.6 VAR Mobile Test 0.2 / assets/field/field_mixamo.glb.
// Local rest transforms rounded to 9 decimal places. Identical source joints in generic_field and keeper_soccer_pack.
export const kreiskickerBones=[["Hips",-1,[0.001835277,0.943814754,-0.042052399],[0,0,0,1]],["Spine",0,[0,0.10695827,-0.014850497],[-0.068926236,0,0,0.997621759]],["Spine1",1,[0,0.125981628,-1e-9],[-1.5e-8,0,0,1]],["Spine2",2,[0,0.143979072,1e-9],[0,0,0,1]],["Neck",3,[0,0.161976506,2.5e-8],[0.068926251,0,0,0.997621758]],["Head",4,[0,0.055370092,0.016905963],[0,0,0,1]],["HeadTop_End",5,[0,0.248493552,0.075871684],[0,0,0,1]],["LeftShoulder",3,[0.066201935,0.141461107,-0.003762455],[-0.553411897,-0.430447817,0.585963027,-0.406321645]],["LeftArm",7,[0,0.138704162,2e-9],[0.212805995,0.082555004,-0.018047666,0.973433388]],["LeftForeArm",8,[0,0.217377558,0],[-0.01092162,-0.051843008,0.205852947,0.977147678]],["LeftHand",9,[0,0.23697753,-3e-9],[-0.286132444,0.851550359,0.180008577,-0.400733232]],["LeftHandThumb1",10,[-0.032190171,0.055139975,0.01825153],[0.13597409,0.030268202,0.215165789,0.966591209]],["LeftHandThumb2",11,[-0.004608859,0.052924472,-3e-9],[-0.106365639,0,0,0.994327084]],["LeftHandThumb3",12,[-0.000329268,0.041210283,-3e-9],[-0.104963912,0,0,0.994476032]],["LeftHandThumb4",13,[0.004938124,0.030615697,2e-9],[2e-9,0,0,1]],["LeftHandIndex1",10,[-0.008340927,0.012909576,-0.013353683],[0.143664363,0.047422724,0.309849788,0.938671798]],["LeftHandIndex2",15,[-0.008083569,0.099928173,3e-9],[-0.390951405,0,0,0.92041132]],["LeftHandIndex3",16,[0.009432789,0.044865669,0],[0.333325736,0,0,0.942811728]],["LeftHandIndex4",17,[-0.001349219,0.041574371,-1e-9],[9e-9,0,0,1]],["LeftHandMiddle1",10,[0.008340925,0.0708851,0.003031656],[-0.113819593,-0.014841146,0.12844263,0.985051944]],["LeftHandMiddle2",19,[0.00150064,0.027560986,0],[0.056280707,0,0,0.998414985]],["LeftHandMiddle3",20,[0.000187081,0.026871703,2e-9],[0.115524831,0,0,0.993304592]],["LeftHandMiddle4",21,[-0.001687719,0.020711067,0],[0,0,0,1]],["RightShoulder",3,[-0.06620193,0.14121209,-0.001968953],[0.562067178,-0.423809288,0.579217891,0.411063025]],["RightArm",23,[0,0.138704178,2e-9],[0.213677627,-0.145645747,0.032235016,0.96544813]],["RightForeArm",24,[0,0.217661349,1e-9],[-0.026283642,0.11452123,-0.22214363,0.967908191]],["RightHand",25,[-3e-9,0.237130612,-4e-9],[0.009856956,0.133175246,-0.09228781,0.986737125]],["RightHandThumb1",26,[0.002846128,0.032853325,0.023032596],[0.303540682,0.014539975,0.045583638,0.951616401]],["RightHandThumb2",27,[0.004778633,0.031822157,0],[-0.026568383,0,0,0.999646998]],["RightHandThumb3",28,[0.000119132,0.038990059,0],[-0.169319185,0,0,0.985561268]],["RightHandThumb4",29,[-0.00489777,0.035349282,2e-9],[-3e-9,0,0,1]],["RightHandIndex1",26,[0.011585088,0.119045218,-0.00121727],[0.060841756,0.005391568,0.088105541,0.994236705]],["RightHandIndex2",31,[0.000484582,0.027278488,1e-9],[0.085588172,0,0,0.9963306]],["RightHandIndex3",32,[-0.000395048,0.026996451,0],[-0.02626241,0,0,0.999655083]],["RightHandIndex4",33,[-0.000089535,0.019014275,0],[-1.5e-8,0,0,1]],["RightHandMiddle1",26,[-0.01158509,0.029118674,0.006455951],[-0.108717842,-0.00874138,0.079667289,0.990836587]],["RightHandMiddle2",35,[0.004060908,0.082060487,3e-9],[0.264060789,0,0,0.964506039]],["RightHandMiddle3",36,[-0.002527002,0.046900397,-1e-9],[-0.019587018,0,0,0.999808156]],["RightHandMiddle4",37,[-0.001533905,0.041970968,-2e-9],[-8e-9,0,0,1]],["LeftUpLeg",0,[0.087247352,-0.059377909,-0.002606738],[-0.000174087,-0.002779265,0.998040131,-0.062515136]],["LeftLeg",39,[-1e-9,0.436773891,0],[-0.057370031,0.001846333,-0.032113202,0.997834662]],["LeftFoot",40,[-1e-9,0.35931914,-1e-9],[0.511563469,-0.072560095,0.043410334,0.85507508]],["LeftToeBase",41,[0,0.165961164,-4e-9],[0.295199763,0.020409398,-0.006307442,0.955196719]],["LeftToe_End",42,[0,0.06932817,0],[1e-9,0,0,1]],["RightUpLeg",0,[-0.087247347,-0.059377909,-0.001925208],[0.000244813,-0.003908444,0.998036405,0.062513981]],["RightLeg",44,[-2e-9,0.436780398,0],[-0.054337955,-0.001749071,0.032124511,0.99800418]],["RightFoot",45,[-1e-9,0.359158819,-1e-9],[0.507634987,0.073731233,-0.043658609,0.857300619]],["RightToeBase",46,[0,0.164715011,6e-9],[0.297653784,-0.020475707,0.006385652,0.954432917]],["RightToe_End",47,[0,0.068423226,0],[1e-9,0,0,1]]];
export function kreiskickerRig(){
 const root=new T.Group();root.name='Kreiskicker_Gold_Original_Rig';root.userData.kreiskickerOriginal=true;
 // Palm axes in hand-bone space, measured from the skinned hand mesh of field_mixamo.glb (fingertip bones there are not usable).
 root.userData.palmFrames={Left:{forward:[-.4992,.8639,.0674],across:[.8015,.4308,.4147]},Right:{forward:[-.1251,.9863,.1072],across:[.7536,.0242,.6569]}};
 const list=[];for(const [name,parent,position,rotation] of kreiskickerBones){const b=new T.Bone();b.name=name;b.position.fromArray(position);b.quaternion.fromArray(rotation).normalize();(parent<0?root:list[parent]).add(b);list.push(b);}
 root.updateMatrixWorld(true);const parts=[];
 for(let i=1;i<list.length;i++){const parent=kreiskickerBones[i][1],a=list[parent].getWorldPosition(v()),b=list[i].getWorldPosition(v()),d=b.clone().sub(a);if(d.lengthSq()<1e-12)continue;const finger=/Hand(?:Thumb|Index|Middle)/.test(list[i].name),radius=finger?.009:list[i].name.includes('Leg')?.045:list[i].name.includes('Arm')?.033:.025;
 const g=new T.CylinderGeometry(radius*.78,radius,d.length(),8,1).toNonIndexed();g.applyQuaternion(Q().setFromUnitVectors(v(0,1,0),d.clone().normalize()));g.translate(...a.clone().add(b).multiplyScalar(.5).toArray());const n=g.attributes.position.count,indices=new Uint16Array(n*4),weights=new Float32Array(n*4);for(let j=0;j<n;j++){indices[j*4]=parent;weights[j*4]=1;}g.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));parts.push(g);}
 const geometry=mergeGeometries(parts);parts.forEach(g=>g.dispose());const mesh=new T.SkinnedMesh(geometry,new T.MeshStandardMaterial({color:0x9cb9d0,roughness:.65}));mesh.name='RigPreview_NotOriginalMesh';root.add(mesh);mesh.bind(new T.Skeleton(list));mesh.frustumCulled=false;return root;
}
