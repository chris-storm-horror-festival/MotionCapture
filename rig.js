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
const primary={Hips:'Spine',Spine:'Spine1',Spine1:'Spine2',Spine2:'Neck',Neck:'Head',Head:'HeadTop_End'};
for(const s of ['Left','Right'])for(const [a,b] of [['Shoulder','Arm'],['Arm','ForeArm'],['ForeArm','Hand'],['Hand','HandEnd'],['UpLeg','Leg'],['Leg','Foot'],['Foot','ToeBase'],['ToeBase','Toe_End']])primary[s+a]=s+b;
const core=[11,12,23,24];
export class Rig{
 constructor(root,map=autoMap(root)){
   this.root=root;this.bones=getBones(root);this.map=map;this.rest=new Map();this.yaw=Q();
   root.updateMatrixWorld(true);
   for(const b of this.bones)this.rest.set(b,{q:b.quaternion.clone(),p:b.position.clone(),wq:b.getWorldQuaternion(Q()),wp:b.getWorldPosition(v())});
   this.byBone=new Map(Object.entries(map).filter(([,b])=>b).map(([r,b])=>[b,r]));
   this.axes=new Map();for(const [role,b] of Object.entries(map)){if(!b)continue;const r=this.rest.get(b);let child=map[primary[role]];
     // Many exported Mixamo rigs omit terminal bones; infer directions from finger children or the preceding segment.
     if(!child&&role.endsWith('Hand'))child=b.children.find(x=>x.isBone&&/index|middle/i.test(x.name));
     let axis=child?this.rest.get(child)?.wp.clone().sub(r.wp):null;
     if(!axis||axis.lengthSq()<1e-10){const prev=b.parent&&this.rest.get(b.parent);if(prev&&(/Hand$|Head$|ToeBase$/.test(role)))axis=r.wp.clone().sub(prev.wp);}
     if(axis&&axis.lengthSq()>1e-10)this.axes.set(role,axis.normalize().applyQuaternion(r.wq.clone().invert()));
   }
   this.resetTracking();this.reset();
 }
 reset(){for(const b of this.bones){const r=this.rest.get(b);b.quaternion.copy(r.q);b.position.copy(r.p);}this.root.updateMatrixWorld(true);}
 resetTracking(keepPose=false){this.filtered=null;this.velocity=null;this.valid=null;this.last=keepPose?this.snapshot():null;this.reacquire=keepPose ? .25 : 0;}
 calibrate(world){
   const m=this.map;if(!m.LeftUpLeg||!m.RightUpLeg)throw Error('Hüftknochen fehlen.');
   const p=world.map(a=>v(a.x,-a.y,-a.z));const measured=p[23].clone().sub(p[24]),shoulders=p[11].clone().sub(p[12]);
   measured.y=0;shoulders.y=0;
   const rest=this.rest.get(m.LeftUpLeg).wp.clone().sub(this.rest.get(m.RightUpLeg).wp);rest.y=0;
   if(measured.lengthSq()<.002||shoulders.lengthSq()<.002||rest.lengthSq()<.0001)throw Error('Für Kalibrierung frontal und aufrecht stehen.');
   measured.normalize();shoulders.normalize();if(measured.dot(shoulders)<.65)throw Error('Schultern und Hüfte frontal ausrichten.');
   measured.add(shoulders).normalize();this.yaw.setFromUnitVectors(measured,rest.normalize());this.resetTracking(true);
 }
  targets(world,landmarks,smoothing,dt,threshold){const points=world.map(a=>v(a.x,-a.y,-a.z).applyQuaternion(this.yaw));const conf=landmarks.map(a=>T.MathUtils.clamp(Math.min(a.visibility??1,a.presence??1),0,1));
 if(!this.filtered){this.filtered=points.map(p=>p.clone());this.velocity=points.map(()=>v());this.valid=conf.map(c=>c>=threshold);}
 for(let i=0;i<points.length;i++){
   const limit=this.valid[i]?Math.max(.25,threshold-.12):threshold;
   if(conf[i]<limit){this.valid[i]=false;conf[i]=0;this.velocity[i].multiplyScalar(.5);continue;}
   const p=this.filtered[i], delta=points[i].clone().sub(p), speed=delta.length()/dt;
   // Adaptive low-pass: faster motion raises bandwidth; low confidence reduces it.
   this.velocity[i].lerp(delta.clone().multiplyScalar(1/dt),1-Math.exp(-dt*12));
   const base=1.2+Math.pow(1-smoothing,2)*16, cutoff=base+Math.min(24,this.velocity[i].length()*2.2);
   const alpha=(1-Math.exp(-2*Math.PI*cutoff*dt))*(.45+.55*conf[i]);
   // Reject isolated, implausibly large jumps, but allow recovery after occlusion.
   if(this.valid[i]&&speed>18&&conf[i]<.85){this.valid[i]=false;conf[i]=0;continue;}
   p.addScaledVector(delta,this.valid[i]?alpha:Math.min(.8,alpha+.2));this.valid[i]=true;
 }
 const p=this.filtered,hip=mid(p[23],p[24]),chest=mid(p[11],p[12]),head=mid(p[7],p[8]),up=chest.clone().sub(hip),out={},c={};function put(n,a,ids){out[n]=a;c[n]=Math.min(...ids.map(i=>conf[i]));}put('Hips',hip,[23,24]);for(const [n,t] of [['Spine',.30],['Spine1',.60],['Spine2',.90]])put(n,hip.clone().addScaledVector(up,t),core);put('Neck',chest.clone().lerp(head,.40),[11,12,7,8]);put('Head',head,[7,8]);put('HeadTop_End',head.clone().add(head.clone().sub(chest).normalize().multiplyScalar(.15)),[7,8,11,12]);const ids={Left:[11,13,15,19,23,25,27,31,29],Right:[12,14,16,20,24,26,28,32,30]};for(const [s,i] of Object.entries(ids)){const [sh,el,wr,fi,h,k,a,t,heel]=i.map(x=>p[x]);const pinky=s==='Left'?17:18;const palm=mid(fi,p[pinky]);for(const [r,x,ix] of [['Shoulder',chest.clone().lerp(sh,.45),[11,12]],['Arm',sh,[i[0]]],['ForeArm',el,[i[1]]],['Hand',wr,[i[2]]],['HandEnd',palm,[i[3],pinky]],['UpLeg',h,[i[4]]],['Leg',k,[i[5]]],['Foot',a,[i[6]]],['ToeBase',t,[i[7],i[8]]],['Toe_End',t.clone().add(t.clone().sub(heel).normalize().multiplyScalar(.08)),[i[7],i[8]]]])put(s+r,x,ix);}
 return {out,c,p,conf};}

 pose(world,landmarks,threshold=.55,smoothing=.55,dt=1/30){
   dt=T.MathUtils.clamp(dt,1/120,.20);const {out:t,c,p,conf}=this.targets(world,landmarks,smoothing,dt,threshold);
   const previous=this.last||this.bones.map(b=>this.rest.get(b).q.toArray());
   this.apply(previous);const metrics={solved:0,held:0,mapped:0};const hipRight=t.LeftUpLeg.clone().sub(t.RightUpLeg),chestRight=t.LeftArm.clone().sub(t.RightArm),bodyUp=t.Spine2.clone().sub(t.Hips);
   const hipsFrame=basis(hipRight,bodyUp),chestFrame=basis(chestRight,bodyUp);
   const leftHip=this.map.LeftUpLeg,rightHip=this.map.RightUpLeg,leftArm=this.map.LeftArm,rightArm=this.map.RightArm;
   const restRight=(a,b)=>a&&b?this.rest.get(a).wp.clone().sub(this.rest.get(b).wp):null;
   const restHipRight=restRight(leftHip,rightHip),restChestRight=restRight(leftArm,rightArm);
   const restUp=this.map.Hips&&this.map.Spine2?this.rest.get(this.map.Spine2).wp.clone().sub(this.rest.get(this.map.Hips).wp):null;
   const restHips=restHipRight&&restUp?basis(restHipRight,restUp):null,restChest=restChestRight&&restUp?basis(restChestRight,restUp):null;
   const deltaHip=hipsFrame&&restHips?hipsFrame.clone().multiply(restHips.clone().invert()):null;
   const deltaChest=chestFrame&&restChest?chestFrame.clone().multiply(restChest.clone().invert()):null;
   const earRight=p[7].clone().sub(p[8]),earMid=mid(p[7],p[8]),face=p[0].clone().sub(earMid),headUp=face.clone().cross(earRight);
   if(headUp.dot(bodyUp)<0)headUp.negate();
   const headFrame=basis(earRight,headUp),deltaHead=headFrame&&restChest?headFrame.clone().multiply(restChest.clone().invert()):null;
   for(let i=0;i<this.bones.length;i++){
     const b=this.bones[i],role=this.byBone.get(b),r=this.rest.get(b),next=primary[role],axis=this.axes.get(role);
     if(!role||!next)continue;metrics.mapped++;
     const pq=b.parent?.getWorldQuaternion(Q())||Q(),old=Q().fromArray(previous[i]);
     let desired=null,quality=Math.min(c[role]??0,c[next]??0);
     if(deltaHip&&deltaChest&&['Hips','Spine','Spine1','Spine2'].includes(role)){
       const amount={Hips:0,Spine:.30,Spine1:.65,Spine2:1}[role];
       desired=pq.clone().invert().multiply(deltaHip.clone().slerp(deltaChest,amount)).multiply(r.wq);
       quality=Math.min(...core.map(i=>conf[i]));
     }
     if(role==='Head'&&deltaHead&&Math.min(conf[0],conf[7],conf[8])>=threshold){desired=pq.clone().invert().multiply(deltaHead).multiply(r.wq);quality=Math.min(conf[0],conf[7],conf[8]);}
     if(!desired&&axis&&t[next]&&t[role]){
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
         const isLeft=role.startsWith('Left'),side=isLeft?0:1;
         let across=null,restAcross=null,rollQuality=0;
         if(/Hand$/.test(role)){
           const ii=19+side,pi=17+side;across=p[ii].clone().sub(p[pi]);rollQuality=Math.min(conf[ii],conf[pi],quality);
           // Use the rest finger spread if present, otherwise don't invent wrist roll.
           const index=b.children.find(x=>x.isBone&&/index/i.test(x.name)),pinky=b.children.find(x=>x.isBone&&/pinky|little/i.test(x.name));
           if(index&&pinky&&this.rest.has(index)&&this.rest.has(pinky))restAcross=this.rest.get(index).wp.clone().sub(this.rest.get(pinky).wp).applyQuaternion(r.wq.clone().invert());
         }else if(/Foot$/.test(role)){
           const heel=p[29+side],ankle=p[27+side];across=ankle.clone().sub(heel);rollQuality=Math.min(conf[29+side],conf[27+side],quality);
           if(restUp)restAcross=restUp.clone().applyQuaternion(r.wq.clone().invert());
         }
         if(across&&restAcross&&rollQuality>=threshold){
           const from=restAcross.applyQuaternion(aligned);from.addScaledVector(d,-from.dot(d));across.addScaledVector(d,-across.dot(d));
           if(from.lengthSq()>1e-6&&across.lengthSq()>1e-6){from.normalize();across.normalize();const angle=Math.atan2(d.dot(from.clone().cross(across)),T.MathUtils.clamp(from.dot(across),-1,1));aligned.premultiply(Q().setFromAxisAngle(d,T.MathUtils.clamp(angle,-1.2,1.2)*.65));}
         }
         desired=pq.clone().invert().multiply(aligned);
       }
     }
     if(desired&&quality>=Math.max(.25,threshold-.08)){
       const angle=old.angleTo(desired.normalize()),speed=angle/dt,cutoff=2.2+(1-smoothing)*12+Math.min(18,speed*1.1);
       const gain=(1-Math.exp(-dt*cutoff*2*Math.PI))*(.5+.5*quality);
       const maxStep=(this.reacquire>0?5:18)*dt;
       b.quaternion.copy(old.slerp(desired,Math.min(1,gain,maxStep/Math.max(angle,1e-6)))).normalize();metrics.solved++;
     }else{b.quaternion.copy(old);metrics.held++;}
     b.updateWorldMatrix(false,false);
   }
   this.root.updateMatrixWorld(true);
   this.reacquire=Math.max(0,this.reacquire-dt);this.metrics=metrics;this.last=this.snapshot();return this.last;
 }
 snapshot(){return this.bones.map(b=>b.quaternion.toArray());}
 apply(q){this.bones.forEach((b,i)=>{if(q[i])b.quaternion.fromArray(q[i]).normalize()});this.root.updateMatrixWorld(true);}
 names(){return this.bones.map(b=>b.name);}
}
export function mixFrame(a,b,t){return a.map((q,i)=>Q().fromArray(q).slerp(Q().fromArray(b[i]),t).toArray());}
export function averageFrames(frames,window){const half=Math.floor(window/2);return frames.map((f,i)=>{let q=frames[Math.max(0,i-half)].q,n=1;for(let j=Math.max(0,i-half)+1;j<=Math.min(frames.length-1,i+half);j++)q=mixFrame(q,frames[j].q,1/++n);return {...f,q};});}
