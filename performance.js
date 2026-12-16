// Shared pacing helpers; no unbounded video-frame queues.
export function liveResolution(mode,previous,cost){
 if(mode==='high')return 960;if(mode==='low')return 480;
 const levels=[384,480,640,768],index=Math.max(0,levels.indexOf(previous));
 return cost>65?levels[Math.max(0,index-1)]:cost<24?levels[Math.min(levels.length-1,index+1)]:levels[index];
}
export function handCandidates(people,width,height,crop){
 const list=[];for(let i=0;i<people.length;i++){const p=people[i];if(!p?.l)continue;
 for(const [side,w,e] of [['L',15,13],['R',16,14]]){const wrist=p.l[w],elbow=p.l[e];if(Math.min(wrist?.visibility??0,wrist?.presence??1)<.3)continue;
 const region=crop(wrist,elbow,width,height);if(region)list.push({key:i+side,region,wrist});}}
 return list;
}
export class CropSchedule{
 constructor(){this.reset()}
 reset(){this.index=0;this.cache=new Map()}
 run(candidates,now,budget,detect,aspect=1,maxAge=250){
 const keys=new Set(candidates.map(x=>x.key));for(const key of this.cache.keys())if(!keys.has(key))this.cache.delete(key);
 if(candidates.length){const count=Math.min(candidates.length,Math.max(0,budget));for(let i=0;i<count;i++){const c=candidates[this.index++%candidates.length],r=detect(c);if(r)this.cache.set(c.key,{...r,t:now,x:c.wrist.x,y:c.wrist.y});else this.cache.delete(c.key);}}
 const out={landmarks:[],worldLandmarks:[]};for(const c of candidates){const r=this.cache.get(c.key);if(!r||now-r.t>maxAge||Math.hypot((c.wrist.x-r.x)*aspect,c.wrist.y-r.y)>.095)continue;const dx=c.wrist.x-r.x,dy=c.wrist.y-r.y;out.landmarks.push(r.landmarks.map(p=>typeof p==='object'?{...p,x:p.x+dx,y:p.y+dy}:p));out.worldLandmarks.push(r.worldLandmarks);}return out;
 }
}
export function previewWeight(elapsed,span){const t=Math.max(0,Math.min(1,elapsed/Math.max(1,span)));return t;}
