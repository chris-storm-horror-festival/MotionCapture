// Pose assignment by torso center, predicted motion and size; not biometric identification.
// Side views often have only one visible shoulder and hip. Accept partial torso evidence
// while still requiring finite, plausible body geometry.
export function torsoEvidence(l,w){
 if(l?.length!==33||w?.length!==33)return 0;
 const q=i=>Math.max(0,Math.min(l[i]?.visibility??0,l[i]?.presence??1));
 const valid=i=>[w[i]?.x,w[i]?.y,w[i]?.z,l[i]?.x,l[i]?.y].every(Number.isFinite);
 if(![11,12,23,24].every(valid))return 0;
 const pair=(a,b)=>{const d=Math.hypot(w[a].x-w[b].x,w[a].y-w[b].y,w[a].z-w[b].z);return d>.065&&d<.85?Math.min(q(a),q(b)):0;};
 const direct=Math.max(pair(11,12),pair(23,24)),oneSide=Math.max(Math.min(q(11),q(23)),Math.min(q(12),q(24)));
 return Math.max(direct,oneSide*.78);
}
export function describePose(l,w){
 if(l?.length!==33||w?.length!==33||!w.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z)))return null;
 const conf=i=>Math.min(l[i].visibility??0,l[i].presence??1),groups=[[11,12],[23,24]],quality=torsoEvidence(l,w);
 if(quality<.35)return null;
 const ids=[11,12,23,24].filter(i=>conf(i)>=.35&&Number.isFinite(l[i].x)&&Number.isFinite(l[i].y));
 if(ids.length<2)return null;
 const x=ids.reduce((sum,i)=>sum+l[i].x,0)/ids.length,y=ids.reduce((sum,i)=>sum+l[i].y,0)/ids.length;
 const size=Math.max(.04,Math.hypot(l[11].x-l[12].x,l[11].y-l[12].y),Math.hypot(l[23].x-l[24].x,l[23].y-l[24].y));
 if(!Number.isFinite(size))return null;
 return {l,w,x,y,size,quality};
}
export class PoseSlots{
 constructor(){this.reset()}
 reset(){this.slots=[null,null]}
 assign(poses,time,count=2){
  const candidates=poses.filter(Boolean).slice(0,count),out=Array(count).fill(null),old=this.slots;
  for(let i=0;i<2;i++)if(old[i]&&time-old[i].time>1.0)old[i]=null;
  if(count===1){const p=candidates[0];if(p){out[0]=p;old[0]={...p,time,vx:0,vy:0}}old[1]=null;return out;}
  if(!old[0]&&!old[1]){
    candidates.sort((a,b)=>a.x-b.x).forEach((p,i)=>out[i]=p);
  }else{
    const cost=(p,s)=>{if(!s)return .42;const dt=Math.min(.35,Math.max(0,time-s.time)),distance=Math.hypot(p.x-s.x-s.vx*dt,p.y-s.y-s.vy*dt);return distance+Math.min(.25,Math.abs(Math.log(p.size/s.size))*.12)};
    let best=Infinity;
    for(const i of [-1,0,1])for(const j of [-1,0,1]){
      if(i>=candidates.length||j>=candidates.length||(i>=0&&i===j))continue;
      const used=(i>=0?1:0)+(j>=0?1:0),score=(i>=0?cost(candidates[i],old[0]):old[0]?.time!=null?.35:0)+(j>=0?cost(candidates[j],old[1]):old[1]?.time!=null?.35:0)+(candidates.length-used)*.8;
      if(score<best){best=score;out[0]=i<0?null:candidates[i];out[1]=j<0?null:candidates[j];}
    }
  }
  for(let i=0;i<count;i++){const p=out[i],s=old[i];if(!p)continue;const dt=Math.max(.025,time-(s?.time??time)),vx=s?Math.max(-2,Math.min(2,(p.x-s.x)/dt)):0,vy=s?Math.max(-2,Math.min(2,(p.y-s.y)/dt)):0;old[i]={x:p.x,y:p.y,size:p.size,time,vx:s?s.vx*.6+vx*.4:0,vy:s?s.vy*.6+vy*.4:0};}
  return out;
 }
}
